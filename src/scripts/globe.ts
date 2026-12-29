// The globe beside a photo. It's drawn here, on a canvas, from Natural Earth's public domain maps, which
// are in src/data/globe.json. No map service is asked for anything, so none learns who is looking.
import world from '../data/globe.json';
import { EARTH, type Picture, escape } from '../lib/picture';
import { icon } from '../lib/icons';

type Vector = [number, number, number];
type Place = [number, number];

const RAD = Math.PI / 180;
const CLOSEST = 16;
/** How near it starts: beside a picture, and on the large map. */
const HOME = { small: 1.2, large: 1.35 };

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toVector = ([lat, lng]: Place): Vector => [Math.cos(lat * RAD) * Math.cos(lng * RAD), Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD)];
const toPlace = (v: Vector): Place => [Math.asin(clamp(v[2], -1, 1)) / RAD, Math.atan2(v[1], v[0]) / RAD];
const between = (a: Vector, b: Vector) => Math.acos(clamp(dot(a, b), -1, 1));
const level = (v: Vector): Vector => {
	const length = Math.hypot(...v) || 1;
	return [v[0] / length, v[1] / length, v[2] / length];
};
/** Part of the way along the shortest route. */
const along = (a: Vector, b: Vector, t: number): Vector => {
	const angle = between(a, b);
	if (angle < 1e-6) return b;
	const [p, q] = [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
	return level([p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2]]);
};

/* ---------- The map ---------- */
interface Outline {
	/** Three numbers for each point. */
	points: Float32Array;
	count: number;
	/** Edges that only close a shape along the 180th meridian or the pole, and aren't a coast. */
	seams: Uint8Array;
	/** The middle, and how far the farthest point is from it, to skip what's out of sight. */
	middle: Vector;
	reach: number;
	open: boolean;
}
/** Each shape is written as steps from one point to the next. Land goes clockwise, so it's always on the right. */
const unpack = (text: string, step: number, open = false): Outline[] =>
	text.split(',').filter(Boolean).map((shape) => {
		const steps = shape.match(/-?\d+/g)!.map(Number);
		const path: Place[] = [];
		let [x, y] = [0, 0];
		for (let i = 0; i < steps.length; i += 2) path.push([(x += steps[i]) / step, (y += steps[i + 1]) / step]);
		const area = path.slice(1).reduce((sum, [x, y], i) => sum + (x - path[i][0]) * (y + path[i][1]), 0);
		if (!open && area < 0) path.reverse();
		const count = path.length - (open ? 0 : 1);
		const points = new Float32Array(count * 3);
		const seams = new Uint8Array(count);
		let sum: Vector = [0, 0, 0];
		for (let i = 0; i < count; i++) {
			const [lng, lat] = path[i];
			const next = path[(i + 1) % path.length];
			const v = toVector([lat, lng]);
			points.set(v, i * 3);
			sum = [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]];
			seams[i] = Number((Math.abs(lng) > 179.9 && Math.abs(next[0]) > 179.9) || (lat < -89 && next[1] < -89));
		}
		const middle = level(sum);
		let nearest = 1;
		for (let i = 0; i < count; i++) nearest = Math.min(nearest, dot(middle, points.subarray(i * 3, i * 3 + 3)));
		return { points, count, seams, middle, reach: Math.acos(clamp(nearest, -1, 1)), open };
	});
const map = {
	land: unpack(world.land, 50),
	water: unpack(world.water, 50),
	rivers: unpack(world.rivers, 50, true),
	/** For while it's turning. */
	rough: { land: unpack(world.coarse, 10), water: unpack(world.coarseWater, 10) },
	/** The largest first. */
	cities: world.cities.split(';').map((city) => {
		const [name, lng, lat, rank] = city.split('|');
		return { name, at: toVector([Number(lat), Number(lng)]), rank: Number(rank) };
	}),
};

interface View {
	/** East, north and toward the eye. */
	axes: [Vector, Vector, Vector];
	x: number;
	y: number;
	radius: number;
	/** The angle from the middle to the corner of the canvas. */
	reach: number;
}
/** Adds a shape to `fill`, cut at the horizon and closed along it, and the coast you can see to `line`. */
const trace = ({ points, count, seams, middle, reach, open }: Outline, { axes: [east, north, eye], x, y, radius, reach: sight }: View, fill?: Path2D, line?: Path2D) => {
	const away = between(middle, eye);
	if (reach < 1.5 && (away - reach > Math.PI / 2 || away - reach > sight)) return;
	const [X, Y, Z] = [new Float64Array(count), new Float64Array(count), new Float64Array(count)];
	let visible = 0;
	for (let i = 0, k = 0; i < count; i++) {
		const [a, b, c] = [points[k++], points[k++], points[k++]];
		X[i] = x + radius * (a * east[0] + b * east[1] + c * east[2]);
		Y[i] = y - radius * (a * north[0] + b * north[1] + c * north[2]);
		Z[i] = a * eye[0] + b * eye[1] + c * eye[2];
		if (Z[i] > 0) visible++;
	}
	if (visible === 0) return;
	if (line) {
		let down = false;
		for (let i = 0; i < (open ? count - 1 : count); i++) {
			const next = (i + 1) % count;
			if (Z[i] <= 0 || Z[next] <= 0 || seams[i]) {
				down = false;
				continue;
			}
			if (!down) line.moveTo(X[i], Y[i]);
			down = true;
			line.lineTo(X[next], Y[next]);
		}
	}
	if (!fill || open) return;
	if (visible === count) {
		fill.moveTo(X[0], Y[0]);
		for (let i = 1; i < count; i++) fill.lineTo(X[i], Y[i]);
		return fill.closePath();
	}
	// Where the shape crosses the horizon, as a direction from the middle.
	const crossing = (i: number, j: number) => {
		const t = Z[i] / (Z[i] - Z[j]);
		return Math.atan2(Y[i] + (Y[j] - Y[i]) * t - y, X[i] + (X[j] - X[i]) * t - x);
	};
	const runs: { from: number; to: number; points: number[]; done?: boolean }[] = [];
	let start = 0;
	while (!(Z[start] <= 0 && Z[(start + 1) % count] > 0)) start++;
	for (let step = 0; step < count; step++) {
		const i = (start + step) % count;
		const j = (i + 1) % count;
		if (Z[i] <= 0 && Z[j] > 0) runs.push({ from: crossing(i, j), to: 0, points: [] });
		const run = runs.at(-1)!;
		if (Z[j] > 0) run.points.push(j);
		else if (Z[i] > 0) run.to = crossing(i, j);
	}
	// From where it goes under, the land follows the horizon clockwise to where it next comes up.
	// Small islands take the short way.
	const TURN = Math.PI * 2;
	for (const first of runs) {
		if (first.done) continue;
		let run = first;
		fill.moveTo(x + radius * Math.cos(run.from), y + radius * Math.sin(run.from));
		for (let guard = 0; guard <= runs.length; guard++) {
			run.done = true;
			for (const i of run.points) fill.lineTo(X[i], Y[i]);
			let next = first;
			let gap = Infinity;
			for (const other of runs) {
				let turn = (((other.from - run.to) % TURN) + TURN) % TURN;
				if (turn > TURN - 0.05 || (reach < 0.5 && turn > Math.PI)) turn -= TURN;
				if (Math.abs(turn) < Math.abs(gap) && (!other.done || other === first)) [gap, next] = [turn, other];
			}
			fill.arc(x, y, radius, run.to, run.to + gap, gap < 0);
			if (next === first) break;
			run = next;
		}
		fill.closePath();
	}
};

/* ---------- The globe ---------- */
const button = (act: string, sign: Parameters<typeof icon>[0], label: string) => `<button type="button" data-act="${act}" aria-label="${label}" title="${label}">${icon(sign, 20)}</button>`;
export const el = document.createElement('div');
el.className = 'globe';
el.innerHTML = `<canvas tabindex="0" role="img"></canvas><div class="here" aria-hidden="true"><i></i><b></b></div><div class="tip" hidden></div><div class="tools">${button('in', 'plus', 'Closer')}${button('out', 'minus', 'Farther')}${button('back', 'locate', 'Back to this place')}${button('full', 'enlarge', 'Large map')}</div><p class="source">Map: Natural Earth</p><button class="card" type="button" data-act="full"></button>`;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => el.querySelector<T>(selector)!;
const canvas = $<HTMLCanvasElement>('canvas');
const pen = canvas.getContext('2d')!;
const here = $('.here');
const tip = $('.tip');
const card = $('.card');

let picture: Picture | undefined;
let pins: Picture[] = [];
let legs: { from: Vector; to: Vector; next: boolean }[] = [];
let hits: { x: number; y: number; all: Picture[] }[] = [];
let pick: (slug: string) => void = () => {};
let onFull: (on: boolean) => void = () => {};
let full = false;

let [width, height, base] = [0, 0, 1];
let looking = toVector([20, 0]);
let zoom = 1;
let moving = false;
/** How much of the journey is drawn, from 0 to 1. */
let drawn = 1;

const axesOf = (eye: Vector): View['axes'] => {
	const flat = Math.hypot(eye[0], eye[1]) || 1e-9;
	const east: Vector = [-eye[1] / flat, eye[0] / flat, 0];
	return [east, [-eye[2] * east[1], eye[2] * east[0], eye[0] * east[1] - eye[1] * east[0]], eye];
};

/** The theme's colors, read once for each theme. A canvas can't use them by name. */
let ink: Record<'sea' | 'land' | 'coast' | 'grid' | 'rim' | 'text' | 'river' | 'amber' | 'route', string> | undefined;
const colors = () => {
	if (ink) return ink;
	const probe = el.appendChild(document.createElement('i'));
	const read = (value: string) => {
		probe.style.color = value;
		return getComputedStyle(probe).color;
	};
	ink = {
		sea: read('var(--surface)'),
		land: read('color-mix(in srgb, var(--link) 22%, var(--surface))'),
		river: read('color-mix(in srgb, var(--link) 50%, var(--surface))'),
		coast: read('var(--link)'),
		grid: read('var(--border)'),
		rim: read('var(--primary)'),
		text: read('var(--text)'),
		amber: read('var(--accent)'),
		route: read('var(--accent-ink)'),
	};
	probe.remove();
	return ink;
};
let waiting = 0;
const queue = () => {
	waiting ||= requestAnimationFrame(() => {
		waiting = 0;
		draw();
	});
};
const repaint = () => {
	ink = undefined;
	queue();
};
new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-sheet'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);

const FACE = '"Bricolage Grotesque", system-ui, sans-serif';
let face = FACE;

const draw = () => {
	if (!width || !picture?.at) return;
	const paint = colors();
	const ratio = Math.min(2, devicePixelRatio || 1);
	const [x, y, radius] = [width / 2, height / 2, base * zoom];
	const axes = axesOf(looking);
	const [east, north, eye] = axes;
	const view: View = { axes, x, y, radius, reach: Math.asin(Math.min(1, Math.hypot(width, height) / 2 / radius)) };
	const put = (v: Vector) => [x + radius * dot(v, east), y - radius * dot(v, north), dot(v, eye)];
	const shows = ([px, py, pz]: number[]) => pz > 0 && px > -20 && px < width + 20 && py > -20 && py < height + 20;

	pen.setTransform(ratio, 0, 0, ratio, 0, 0);
	pen.clearRect(0, 0, width, height);
	pen.save();
	pen.beginPath();
	pen.arc(x, y, radius, 0, 7);
	pen.fillStyle = paint.sea;
	pen.fill();
	pen.clip();
	pen.lineJoin = 'round';

	/* Meridians and parallels, closer together as you come closer. */
	const step = zoom < 2 ? 30 : zoom < 6 ? 10 : 5;
	const grid = new Path2D();
	const [lat, lng] = toPlace(eye);
	const tall = view.reach / RAD;
	const wide = Math.min(180, (tall * 2.2) / Math.max(0.15, Math.cos(lat * RAD)));
	const line = (at: (n: number) => Vector, from: number, to: number) => {
		let down = false;
		for (let n = from; n <= to + 0.01; n += 2) {
			const [px, py, pz] = put(at(n));
			if (pz > 0) {
				if (down) grid.lineTo(px, py);
				else grid.moveTo(px, py);
			}
			down = pz > 0;
		}
	};
	for (let g = Math.floor((lng - wide) / step) * step; g <= lng + wide; g += step) line((n) => toVector([n, g]), Math.max(-80, lat - tall - 4), Math.min(80, lat + tall + 4));
	for (let g = Math.max(-80, Math.floor((lat - 90) / step) * step); g <= Math.min(80, lat + 90); g += step) if (Math.abs(g - lat) < tall + step) line((n) => toVector([g, n]), lng - wide, lng + wide);
	pen.strokeStyle = paint.grid;
	pen.lineWidth = 1;
	pen.stroke(grid);

	/* Land, and the water on it. */
	const [land, coast, lakes, rivers] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
	const rough = moving && zoom < 1.9;
	const { land: lands, water } = rough ? map.rough : map;
	for (const shape of lands) trace(shape, view, land, coast);
	for (const shape of water) if (rough || zoom > 1.5 || shape.reach > 0.02) trace(shape, view, lakes, coast);
	if (!rough && zoom > 2.2) for (const river of map.rivers) trace(river, view, undefined, rivers);
	pen.fillStyle = paint.land;
	pen.fill(land, 'nonzero');
	pen.strokeStyle = paint.river;
	pen.lineWidth = 0.8;
	pen.stroke(rivers);
	pen.fillStyle = paint.sea;
	pen.fill(lakes);
	pen.strokeStyle = paint.coast;
	pen.lineWidth = zoom < 1.7 ? 0.7 : 1;
	pen.stroke(coast);

	/* The way here from the photo before, and on to the next. */
	const me = toVector(picture.at);
	const mine = put(me);
	for (const { from, to, next } of legs) {
		const count = Math.max(12, Math.ceil(between(from, to) * 40));
		const path = new Path2D();
		let down = false;
		for (let i = 0; i <= count * drawn; i++) {
			const [px, py, pz] = put(along(from, to, i / count));
			if (pz > 0) {
				if (down) path.lineTo(px, py);
				else path.moveTo(px, py);
			}
			down = pz > 0;
		}
		pen.strokeStyle = paint.sea;
		pen.lineWidth = 5;
		pen.stroke(path);
		pen.strokeStyle = paint.route;
		pen.lineWidth = 2;
		pen.setLineDash(next ? [2, 5] : [8, 5]);
		pen.stroke(path);
		pen.setLineDash([]);
	}
	/* What the camera saw. */
	if (picture.facing !== undefined && zoom > 2.5 && mine[2] > 0) {
		const half = picture.focal ? Math.atan(18 / picture.focal) : 27 * RAD;
		const up = put(along(me, [0, 0, 1], 0.002));
		const way = picture.facing * RAD - Math.PI / 2 + Math.atan2(up[0] - mine[0], mine[1] - up[1]);
		pen.beginPath();
		pen.moveTo(mine[0], mine[1]);
		pen.arc(mine[0], mine[1], 46, way - half, way + half);
		pen.closePath();
		pen.fillStyle = paint.amber;
		pen.globalAlpha = 0.34;
		pen.fill();
		pen.globalAlpha = 1;
	}

	/* The other photos. Ones that would overlap share a pin with a number on it. */
	const taken = [
		[mine[0] - 24, mine[1] - 24, mine[0] + 24, mine[1] + 24],
		full ? [width - 62, 0, width, 200] : [width - 52, height - 185, width, height],
		[0, height - 40, 130, height],
		...(full ? [[0, 0, 150, 24], [width / 2 - 150, height - 90, width / 2 + 150, height]] : []),
	];
	hits = [];
	for (const pin of pins) {
		const at = put(toVector(pin.at!));
		if (!shows(at) || at[2] < 0.05) continue;
		const near = hits.find((hit) => Math.hypot(hit.x - at[0], hit.y - at[1]) < 17);
		if (near) near.all.push(pin);
		else if (Math.hypot(at[0] - mine[0], at[1] - mine[1]) > 13 || mine[2] <= 0) hits.push({ x: at[0], y: at[1], all: [pin] });
	}
	for (const hit of hits) taken.push([hit.x - 11, hit.y - 11, hit.x + 11, hit.y + 11]);

	/* City names, the largest first, and never on top of each other. */
	if (!moving || zoom > 2) {
		pen.font = `600 11.5px ${face}`;
		pen.textBaseline = 'middle';
		const least = Math.log2(zoom) * 2.1 + (full ? 0.3 : -0.3);
		let count = 0;
		for (const city of map.cities) {
			if (city.rank > least || count > (full ? 60 : 16)) break;
			if (dot(city.at, eye) < 0.25) continue;
			const at = put(city.at);
			if (!shows(at)) continue;
			const box = [at[0] - 4, at[1] - 8, at[0] + pen.measureText(city.name).width + 9, at[1] + 8];
			if (box[2] > width - 4 || box[0] < 2 || taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) continue;
			taken.push(box);
			count++;
			pen.fillStyle = paint.rim;
			pen.fillRect(at[0] - 1.8, at[1] - 1.8, 3.6, 3.6);
			pen.lineWidth = 3;
			pen.strokeStyle = paint.sea;
			pen.globalAlpha = 0.85;
			pen.strokeText(city.name, at[0] + 6, at[1]);
			pen.globalAlpha = 1;
			pen.fillStyle = paint.text;
			pen.fillText(city.name, at[0] + 6, at[1]);
		}
	}
	for (const { x: px, y: py, all } of hits) {
		const several = all.length > 1;
		pen.beginPath();
		pen.arc(px, py, several ? 9 : 5.5, 0, 7);
		pen.fillStyle = several ? paint.rim : paint.sea;
		pen.fill();
		pen.strokeStyle = several ? paint.sea : paint.rim;
		pen.lineWidth = 2;
		pen.stroke();
		if (!several) continue;
		pen.fillStyle = paint.sea;
		pen.font = `700 10.5px ${face}`;
		pen.textAlign = 'center';
		pen.textBaseline = 'middle';
		pen.fillText(String(all.length), px, py + 0.5);
		pen.textAlign = 'start';
	}
	pen.restore();
	pen.beginPath();
	pen.arc(x, y, radius, 0, 7);
	pen.strokeStyle = paint.rim;
	pen.lineWidth = 1.4;
	pen.stroke();

	/* A scale bar, true in the middle of the map. */
	if (zoom > 1.5 || full) {
		const each = EARTH / radius;
		const room = each * 90;
		const power = 10 ** Math.floor(Math.log10(room));
		const distance = power * (room >= power * 5 ? 5 : room >= power * 2 ? 2 : 1);
		const long = distance / each;
		const [left, bottom, text] = [10, height - 12, `${distance.toLocaleString('en')} km`];
		pen.font = `600 11.5px ${face}`;
		pen.textBaseline = 'alphabetic';
		pen.fillStyle = paint.sea;
		pen.globalAlpha = 0.82;
		pen.fillRect(left - 6, bottom - 21, Math.max(long, pen.measureText(text).width) + 12, 28);
		pen.globalAlpha = 1;
		pen.beginPath();
		pen.moveTo(left, bottom - 5);
		pen.lineTo(left, bottom);
		pen.lineTo(left + long, bottom);
		pen.lineTo(left + long, bottom - 5);
		pen.strokeStyle = paint.text;
		pen.stroke();
		pen.fillStyle = paint.text;
		pen.fillText(text, left, bottom - 8);
	}
	here.style.transform = `translate(${mine[0].toFixed(1)}px, ${mine[1].toFixed(1)}px)`;
	here.style.opacity = mine[2] > 0 && mine[0] > 0 && mine[0] < width && mine[1] > 0 && mine[1] < height ? '1' : '0';
};

/* ---------- Moving ---------- */
let trip = 0;
const halt = () => {
	trip++;
	moving = false;
};
const animate = (duration: number, step: (t: number) => void) => {
	const mine = ++trip;
	const start = performance.now();
	moving = true;
	const frame = (now: number) => {
		if (mine !== trip) return;
		const t = clamp((now - start) / duration, 0, 1);
		step(t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
		if (t === 1) moving = false;
		draw();
		if (t < 1) requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
};
/** The shortest way round, rising for a long trip as a flight does. */
const fly = (to: Place, closer = zoom) => {
	const [from, goal, before] = [looking, toVector(to), zoom];
	const far = between(from, goal);
	if (calm.matches) {
		halt();
		[looking, zoom] = [goal, closer];
		return draw();
	}
	const rise = clamp(far / 1.1, 0, 1) * 0.55;
	animate(clamp(650 + far * 700, 650, 2100), (t) => {
		looking = along(from, goal, t);
		zoom = Math.max(1, before * (closer / before) ** t * (1 - rise * Math.sin(Math.PI * t)));
	});
};
const turn = (dx: number, dy: number) => {
	const [lat, lng] = toPlace(looking);
	const degrees = 1 / (base * zoom) / RAD;
	looking = toVector([clamp(lat + dy * degrees, -88, 88), lng - (dx * degrees) / Math.max(0.25, Math.cos(lat * RAD))]);
};
/** Once for this place, again for a closer look, and again for the whole globe. */
const back = () => {
	const at = picture!.at!;
	const there = zoom < 3 && between(looking, toVector(at)) < 0.02;
	fly(at, there ? 5.5 : full ? HOME.large : HOME.small);
};

const resize = () => {
	if (!canvas.clientWidth || !canvas.clientHeight) return;
	[width, height] = [canvas.clientWidth, canvas.clientHeight];
	base = Math.min(width, height) / 2 - 5;
	const ratio = Math.min(2, devicePixelRatio || 1);
	canvas.width = Math.round(width * ratio);
	canvas.height = Math.round(height * ratio);
	face = getComputedStyle(el).fontFamily || FACE;
	draw();
};
new ResizeObserver(resize).observe(canvas);

export const isFull = () => full;
/** `quiet` when something else is about to happen, so nothing flies or takes the focus. */
export const expand = (on: boolean, quiet = false) => {
	if (on === full) return;
	full = on;
	el.toggleAttribute('data-full', on);
	label();
	const toggle = $('.tools [data-act="full"]');
	toggle.innerHTML = icon(on ? 'close' : 'enlarge', 20);
	toggle.ariaLabel = toggle.title = on ? 'Close the map' : 'Large map';
	onFull(on);
	resize();
	if (quiet) return halt();
	(on ? canvas : toggle).focus({ preventScroll: true });
	fly(picture!.at!, on ? HOME.large : HOME.small);
};

const label = (hit?: (typeof hits)[number]) => {
	tip.hidden = !hit;
	if (!hit) return;
	const [first] = hit.all;
	tip.innerHTML = `<img src="${escape(first.thumb)}" alt=""><b dir="auto">${hit.all.length > 1 ? `${hit.all.length} pictures` : escape(first.title)}</b><span dir="auto">${escape(first.place ?? '')}</span>`;
	const { offsetWidth, offsetHeight } = tip;
	tip.style.left = `${clamp(hit.x - offsetWidth / 2, 4, Math.max(4, width - offsetWidth - 4))}px`;
	tip.style.top = `${hit.y - offsetHeight - 14 > 0 ? hit.y - offsetHeight - 14 : hit.y + 16}px`;
};

/* ---------- Hands and keys ---------- */
const spotOf = (e: PointerEvent): [number, number] => {
	const box = canvas.getBoundingClientRect();
	return [e.clientX - box.left, e.clientY - box.top];
};
const under = ([x, y]: [number, number]) => hits.find((hit) => Math.hypot(hit.x - x, hit.y - y) < 15);
const fingers = new Map<number, [number, number]>();
const gap = () => {
	const [a, b] = [...fingers.values()];
	return Math.hypot(a[0] - b[0], a[1] - b[1]);
};
let pinch: { gap: number; zoom: number } | undefined;
let drag: { start: [number, number]; last: [number, number]; time: number; speed: [number, number]; far: number } | undefined;
let tapped = 0;
let turns = 0;

canvas.addEventListener('pointerdown', (e) => {
	if (e.button !== 0) return;
	halt();
	canvas.setPointerCapture(e.pointerId);
	const at = spotOf(e);
	fingers.set(e.pointerId, at);
	pinch = fingers.size === 2 ? { gap: gap(), zoom } : undefined;
	drag = pinch ? undefined : { start: at, last: at, time: e.timeStamp, speed: [0, 0], far: 0 };
});
canvas.addEventListener('pointermove', (e) => {
	const at = spotOf(e);
	if (!fingers.has(e.pointerId)) {
		const hit = under(at);
		canvas.style.cursor = hit ? 'pointer' : '';
		return label(hit);
	}
	fingers.set(e.pointerId, at);
	if (pinch && fingers.size > 1) {
		zoom = clamp((pinch.zoom * gap()) / pinch.gap, 1, CLOSEST);
		return queue();
	}
	if (!drag) return;
	const by = [at[0] - drag.last[0], at[1] - drag.last[1]];
	const time = Math.max(1, e.timeStamp - drag.time);
	drag.far += Math.hypot(by[0], by[1]);
	drag.speed = [(0.6 * by[0]) / time + 0.4 * drag.speed[0], (0.6 * by[1]) / time + 0.4 * drag.speed[1]];
	Object.assign(drag, { last: at, time: e.timeStamp });
	if (drag.far <= 5) return;
	label();
	moving = true;
	turn(by[0], by[1]);
	queue();
});
const lift = (e: PointerEvent) => {
	if (!fingers.delete(e.pointerId)) return;
	const was = drag;
	drag = pinch = undefined;
	moving = false;
	if (!was) return queue();
	if (was.far <= 5) {
		if (e.type === 'pointerup') tap(was.start, e.timeStamp);
		return queue();
	}
	// Let go while it's turning, and it turns on for a while.
	let [vx, vy] = e.timeStamp - was.time < 70 && !calm.matches ? was.speed : [0, 0];
	const mine = ++trip;
	let last = performance.now();
	moving = true;
	const coast = (now: number) => {
		if (mine !== trip) return;
		const time = Math.min(32, now - last);
		last = now;
		moving = Math.hypot(vx, vy) >= 0.02;
		if (moving) {
			turn(vx * time, vy * time);
			vx *= 0.94 ** (time / 16);
			vy *= 0.94 ** (time / 16);
			requestAnimationFrame(coast);
		}
		draw();
	};
	requestAnimationFrame(coast);
};
const tap = (at: [number, number], time: number) => {
	const hit = under(at);
	if (hit) {
		label();
		// Several in one spot: come closer until they part, or take turns if they never do.
		if (hit.all.length === 1 || zoom > 13) return pick(hit.all[turns++ % hit.all.length].slug);
		const sum = hit.all.map(({ at }) => toVector(at!)).reduce((a, b): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
		return fly(toPlace(level(sum)), clamp(zoom * 2.6, 1, CLOSEST));
	}
	if (time - tapped > 320) return void (tapped = time);
	tapped = 0;
	const [x, y] = [(at[0] - width / 2) / (base * zoom), (height / 2 - at[1]) / (base * zoom)];
	const depth = Math.sqrt(1 - x * x - y * y);
	if (Number.isNaN(depth)) return;
	const [east, north, eye] = axesOf(looking);
	fly(toPlace([0, 1, 2].map((n) => east[n] * x + north[n] * y + eye[n] * depth) as Vector), clamp(zoom * 2.2, 1, CLOSEST));
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => label());
canvas.addEventListener(
	'wheel',
	(e) => {
		// Beside a picture the wheel scrolls the page, unless you pinch.
		if (!full && !e.ctrlKey) return;
		e.preventDefault();
		halt();
		zoom = clamp(zoom * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 18 : 1), -60, 60) * (e.ctrlKey ? 0.012 : 0.005)), 1, CLOSEST);
		queue();
	},
	{ passive: false },
);
canvas.addEventListener('keydown', (e) => {
	if (e.metaKey || e.ctrlKey || e.altKey) return;
	const way = { ArrowLeft: [34, 0], ArrowRight: [-34, 0], ArrowUp: [0, 34], ArrowDown: [0, -34] }[e.key];
	if (way) {
		halt();
		turn(way[0], way[1]);
		draw();
	} else if (e.key === '+' || e.key === '=') fly(toPlace(looking), clamp(zoom * 1.7, 1, CLOSEST));
	else if (e.key === '-') fly(toPlace(looking), clamp(zoom / 1.7, 1, CLOSEST));
	else if (e.key === 'Home') back();
	else return;
	e.preventDefault();
	e.stopPropagation();
});
el.addEventListener('click', (e) => {
	const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
	if (act === 'in' || act === 'out') fly(toPlace(looking), clamp(act === 'in' ? zoom * 1.8 : zoom / 1.8, 1, CLOSEST));
	else if (act === 'back') back();
	else if (act === 'full') expand(!full);
});

let seen = false;
interface Showing {
	all: Picture[];
	earlier?: Picture;
	later?: Picture;
	pick: (slug: string) => void;
	full: (on: boolean) => void;
}
/** Turns to a picture's place and draws the way there. The element has to be on the page already. */
export const show = (next: Picture, showing: Showing) => {
	const at = next.at!;
	picture = next;
	pins = showing.all.filter((other) => other.at && other.slug !== next.slug);
	[pick, onFull] = [showing.pick, showing.full];
	const me = toVector(at);
	legs = [
		...(showing.earlier ? [{ from: toVector(showing.earlier.at!), to: me, next: false }] : []),
		...(showing.later ? [{ from: me, to: toVector(showing.later.at!), next: true }] : []),
	];
	label();
	canvas.ariaLabel = `Globe, turned to ${next.place ?? next.title}. The arrow keys turn it, plus and minus zoom.`;
	card.innerHTML = `<img src="${escape(next.thumb)}" alt=""><span><b dir="auto">${escape(next.title)}</b><small>See the picture</small></span>`;
	if (!seen) {
		// It arrives from a little way off.
		looking = toVector([at[0] * 0.4, at[1] - 55]);
		seen = true;
	}
	resize();
	fly(at, full ? Math.max(HOME.large, Math.min(zoom, 4)) : HOME.small);
	drawn = calm.matches ? 1 : 0;
	const start = performance.now();
	const grow = (now: number) => {
		if (picture !== next) return;
		drawn = clamp((now - start - 500) / 1100, 0, 1);
		if (!moving) draw();
		if (drawn < 1) requestAnimationFrame(grow);
	};
	if (drawn < 1) requestAnimationFrame(grow);
};
