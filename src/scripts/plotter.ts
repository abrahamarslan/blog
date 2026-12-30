// The plotter in the footer. plotter-door.ts opens it, and only then is this file downloaded.
// It draws one thing after another until you draw something yourself. Then it draws yours, tidied up.
import Close from 'lucide-static/icons/x.svg?raw';
import Pencil from 'lucide-static/icons/pencil.svg?raw';
import { PLOTTER } from '../consts';
import css from '../styles/plotter.css?inline';
import { layer } from './hotkeys';
import { found, machine, play } from './sound';
import { wear } from './wear';

wear(css);

type Point = [number, number];
type Pen = 0 | 1 | 2 | 3;
interface Stroke {
	pen: Pen;
	d: string;
	fine?: boolean;
}
/** One step after another. Each has a length in ms and a function that takes 0 to 1. */
interface Step {
	ms: number;
	go: (u: number) => void;
	end?: () => void;
	/** Nothing moves, so the carriage is free. */
	rest?: boolean;
}

const SQUARE = 26;
const HEIGHT = 286;
const GROUND = 234; // The line every drawing stands on.
const HALF = 132;
const LONGEST = 9000; // No drawing takes longer than this, in ms.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const footer = document.querySelector<HTMLElement>('body > footer')!;
const plan = footer.querySelector<HTMLElement>('.station-plan')!;
/** The folded footer's row, whichever one FOOTER chose. */
const strip = plan.querySelector<HTMLElement>('.strip, .row, .dot, .index');

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number | undefined> = {}, ...children: Element[]) => {
	const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
	for (const [name, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(name, String(value));
	node.append(...children);
	return node;
};
const n = (value: number) => Math.round(value * 10) / 10;
const line = (...points: Point[]) => 'M' + points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2);

/* ---------- Lettering: each letter on a grid 4 wide and 6 high ---------- */
const LETTERS: Record<string, string> = {
	A: '06 02 20 42 46|04 44', D: '00 06 26 44 42 20 00', E: '40 00 06 46|03 33', F: '40 00 06|03 33', H: '00 06|40 46|03 43',
	I: '00 06', L: '00 06 46', M: '06 00 23 40 46', P: '06 00 30 41 42 33 03', R: '06 00 30 41 42 33 03|23 46', S: '41 30 10 01 02 13 33 44 45 36 16 05',
	T: '00 40|20 26', 1: '01 10 16', 2: '01 10 30 41 42 06 46', 4: '36 30 04 44', 5: '40 00 02 32 43 45 36 06', 6: '30 11 03 05 16 36 45 44 33 03',
	8: '13 02 01 10 30 41 42 33 13 04 05 16 36 45 44 33',
};
const wide = (letter: string) => ({ I: 0, 1: 1, ' ': 1.5 })[letter] ?? 4;
const letter = (text: string, x: number, y: number, size: number, pen: Pen, middle = false) => {
	const unit = size / 6;
	const gap = 1.9;
	const whole = [...text].reduce((sum, c) => sum + wide(c) + gap, -gap) * unit;
	let at = middle ? x - whole / 2 : x;
	const strokes: Stroke[] = [];
	for (const c of text) {
		for (const part of LETTERS[c]?.split('|') ?? []) {
			strokes.push({ pen, d: line(...part.split(' ').map(([a, b]): Point => [at + Number(a) * unit, y + Number(b) * unit])) });
		}
		at += (wide(c) + gap) * unit;
	}
	return strokes;
};
/** One zigzag that shades a rectangle, so the pen never has to lift. */
const shade = (left: number, top: number, right: number, bottom: number, gap: number): Stroke => {
	const points: Point[] = [];
	const [w, h] = [right - left, bottom - top];
	for (let k = gap, i = 0; k < w + h; k += gap, i++) {
		const ends: Point[] = [
			[left + Math.min(k, w), top + Math.max(0, k - w)],
			[left + Math.max(0, k - h), top + Math.min(k, h)],
		];
		points.push(...(i % 2 ? ends.reverse() : ends));
	}
	return { pen: 2, fine: true, d: line(...points) };
};
const guide = (...points: Point[]): Stroke => ({ pen: 1, d: line(...points) });
const ink = (d: string): Stroke => ({ pen: 2, d });
const amber = (...points: Point[]): Stroke => ({ pen: 3, d: line(...points) });
/** A measurement beside a drawing: a line, a slash at each end, and the number. */
const upright = (x: number, top: number, bottom: number, text: string) => [
	amber([x, top], [x, bottom]),
	amber([x - 4, top + 4], [x + 4, top - 4]),
	amber([x - 4, bottom + 4], [x + 4, bottom - 4]),
	...letter(text, x + 9, (top + bottom) / 2 - 5, 10, 3),
];

/* ---------- The drawings. x is 0 in the middle. ---------- */
const theMark = (): Stroke[] => {
	const x = (a: number) => n(-72 + a * 1.5);
	const y = (b: number) => n(GROUND - 174 + b * 1.5);
	const circle = (r: number): Stroke => ({ pen: 1, d: `M${x(70 + r)} ${y(90)}a${r * 1.5} ${r * 1.5} 0 1 1 ${-r * 3} 0a${r * 1.5} ${r * 1.5} 0 1 1 ${r * 3} 0` });
	return [
		...[30, 42, 84, 96].map((a, i) => (i % 2 ? guide([x(a), 252], [x(a), 44]) : guide([x(a), 44], [x(a), 252]))),
		...[24, 36, 52, 64, 104].map((b, i) => (i % 2 ? guide([92, y(b)], [-92, y(b)]) : guide([-92, y(b)], [92, y(b)]))),
		circle(26),
		circle(14),
		ink(`M${x(30)} ${y(0)}H${x(42)}V${y(116)}H${x(30)}V${y(36)}H${x(0)}V${y(24)}H${x(30)}Z`),
		ink(`M${x(42)} ${y(52)}H${x(96)}V${y(90)}A39 39 0 0 1 ${x(70)} ${y(116)}H${x(42)}`),
		ink(`M${x(42)} ${y(104)}H${x(70)}A21 21 0 0 0 ${x(84)} ${y(90)}V${y(64)}H${x(42)}`),
		shade(x(0), y(24), x(30), y(36), 7),
		shade(x(30), y(0), x(42), y(116), 7),
		...upright(100, y(0), y(116), '116'),
	];
};
const theArch = (): Stroke[] => {
	const curve = (half: number, peak: number) => (u: number): Point => [(2 * u - 1) * half, GROUND - (GROUND - peak) * (1 - (2 * u - 1) ** 2)];
	const [outer, inner] = [curve(124, 78), curve(100, 106)];
	// A parabola is exactly one quadratic curve.
	const bow = (half: number, peak: number) => `M${-half} ${GROUND}Q0 ${2 * peak - GROUND} ${half} ${GROUND}`;
	const stones = Array.from({ length: 12 }, (_, i) => (i + 1) / 13);
	return [
		guide([0, 40], [0, 252]),
		...[-104, -78, -52, -26, 26, 52, 78, 104].map((x, i) => {
			const ends: Point[] = [[x, 60], [x, GROUND - (GROUND - 78) * (1 - (x / 124) ** 2)]];
			return guide(...(i % 2 ? ends.reverse() : ends));
		}),
		ink(line([-HALF, 60], [HALF, 60])),
		ink(line([HALF, 52], [-HALF, 52])),
		ink(bow(124, 78)),
		ink(bow(100, 106)),
		...stones.map((u, i): Stroke => ({ pen: 2, fine: true, d: line(...(i % 2 ? [outer(u), inner(u)] : [inner(u), outer(u)])) })),
		amber([-128, GROUND + 4], [-120, GROUND - 4]),
		amber([120, GROUND + 4], [128, GROUND - 4]),
		...letter('248', 0, GROUND + 12, 10, 3, true),
	];
};
const theBlock = (): Stroke[] => {
	const at = (x: number, y: number, z: number): Point => [(x - y) * 0.866, GROUND - 100 + (x + y) / 2 - z];
	const top = 84;
	return [
		guide(at(0, 100, 0), at(0, 0, 0)),
		guide(at(0, 0, 0), at(100, 0, 0)),
		guide(at(0, 0, 0), at(0, 0, top)),
		guide([0, 36], [0, 252]),
		ink(line(at(0, 0, top), at(100, 0, top), at(100, 100, top), at(0, 100, top)) + 'Z'),
		ink(line(at(0, 100, top), at(0, 100, 0), at(100, 100, 0), at(100, 0, 0), at(100, 0, top))),
		ink(line(at(100, 100, top), at(100, 100, 0))),
		...[56, 28].map((z, i) => {
			const floor = [at(0, 100, z), at(100, 100, z), at(100, 0, z)];
			return ink(line(...(i ? floor.reverse() : floor)));
		}),
		...[20, 40, 60, 80].map((y, i): Stroke => {
			const ends = [at(100, y, 0), at(100, y, top)];
			return { pen: 2, fine: true, d: line(...(i % 2 ? ends.reverse() : ends)) };
		}),
		...upright(104, at(100, 0, top)[1], at(100, 0, 0)[1], '84'),
	];
};
const theMotto = (): Stroke[] => {
	const rows = ['SIMPLE IS', 'THE LAST', 'DRAFT'];
	const tops = [66, 118, 170];
	return [
		...tops.flatMap((y) => [guide([-HALF, y], [HALF, y]), guide([HALF, y + 34], [-HALF, y + 34])]),
		...rows.flatMap((row, i) => letter(row, 0, tops[i], 34, 2, true)),
		{ pen: 3, d: 'M78 198h6v6h-6z' },
	];
};
const DRAWINGS: [string, () => Stroke[]][] = [
	['The mark', theMark],
	['An arch', theArch],
	['Three floors', theBlock],
	['The motto', theMotto],
];

/* ---------- The panel ---------- */
const panel = document.createElement('section');
panel.className = 'plot';
panel.tabIndex = -1;
panel.setAttribute('aria-label', 'Plotter');
panel.id = 'plotter';
panel.innerHTML = `<div>
	<div class="plot-head"><p></p><div>
		<button type="button" data-close aria-label="Close the plotter">${Close.replace('width="24"', 'width="20"')}</button>
	</div></div>
	<div class="plot-acts">
		<button type="button" data-draw>${Pencil}Draw your own</button>
		<button type="button" data-pen="1" aria-pressed="false" hidden><span>Thin</span></button>
		<button type="button" data-pen="2" aria-pressed="true" hidden><span>Ink</span></button>
		<button type="button" data-pen="3" aria-pressed="false" hidden><span>Amber</span></button>
		<button type="button" data-clear hidden>Clear</button>
		<button type="button" data-redraw hidden>Redraw it</button>
		<a href="/wall/" data-wall hidden>To the wall</a>
		<button type="button" data-done hidden>Done</button>
	</div>
</div>`;
for (const icon of panel.querySelectorAll('svg')) icon.ariaHidden = 'true';
// The same speaker as in the footer: one switch for the whole site.
const speaker = footer.querySelector('sound-toggle')?.cloneNode(true);
if (speaker) panel.querySelector('[data-close]')!.before(speaker);
const part = (name: string) => panel.querySelector<HTMLElement>(`[data-${name}]`)!;
const penButtons = [...panel.querySelectorAll<HTMLElement>('button[data-pen]')];
const says = panel.querySelector('.plot-head p')!;
const say = (what: string, more = '') => {
	// Read out only when it answers you, not each time the machine starts another drawing.
	says.ariaLive = panel.hasAttribute('data-drawing') ? 'polite' : 'off';
	says.textContent = what;
	if (more) says.insertAdjacentHTML('beforeend', `<span>${more}</span>`);
};

const beam = svg('g');
const rail = svg('path');
const nib = svg('circle', { r: 3 });
const carriage = svg('g', {}, svg('rect', { x: -8, y: -8, width: 16, height: 16 }), nib);
const gantry = svg('g', { class: 'gantry rest' }, beam, rail, carriage);
const grid = svg('path', { class: 'grid' });
const rack = svg('g', { class: 'rack' });
const draft = svg('g', { class: 'ink draft' });
const wiper = svg('rect', { y: 0, height: HEIGHT });
const sheet = svg('g', { class: 'ink', 'clip-path': 'url(#plot-wipe)' });
const bed = svg('svg', { class: 'plot-bed', role: 'img' }, svg('defs', {}, svg('clipPath', { id: 'plot-wipe' }, wiper)), grid, rack, draft, sheet, gantry);
panel.querySelector('.plot-head')!.after(bed);
if (strip) strip.after(panel);
else plan.append(panel);

/* ---------- The machine ---------- */
const RACK: Record<number, number> = { 1: 78, 2: 143, 3: 208 };
const head = { x: 0, y: 26, pen: 0 as Pen, down: false };
let width = 0;
const dock = (pen: Pen): Point => [-width / 2 + 16, RACK[pen]];
const place = (x: number, y: number) => {
	head.x = x;
	head.y = y;
	beam.setAttribute('transform', `translate(${n(x)})`);
	rail.setAttribute('d', `M${n(-width / 2)} ${n(y)}H${n(width / 2)}`);
	carriage.setAttribute('transform', `translate(${n(x)} ${n(y)})`);
};
const press = (down: boolean) => {
	if (down !== head.down) machine.nib(down);
	head.down = down;
	nib.setAttribute('r', down ? '4.5' : '3');
};
const take = (pen: Pen) => {
	head.pen = pen;
	carriage.dataset.pen = String(pen);
	for (const slot of rack.querySelectorAll('rect')) slot.classList.toggle('out', Number(slot.dataset.pen) === pen);
};
/** How much of the sheet has been wiped, from the left. */
const uncover = (u: number) => {
	const x = -width / 2 + width * u;
	wiper.setAttribute('x', String(x));
	wiper.setAttribute('width', String(Math.max(0, width / 2 - x)));
	return x;
};
const measure = () => {
	// On the narrowest phones the drawing shrinks a little instead of being cut off.
	const now = Math.max(332, Math.round(bed.getBoundingClientRect().width));
	if (now === width) return;
	width = now;
	bed.setAttribute('viewBox', `${-width / 2} 0 ${width} ${HEIGHT}`);
	uncover(0);
	let d = '';
	for (let x = SQUARE / 2; x < width / 2; x += SQUARE) d += `M${x} -78V${HEIGHT + 78}M${-x} -78V${HEIGHT + 78}`;
	// Past the top and bottom, for when a narrow phone shrinks it.
	for (let y = -52; y < HEIGHT + 78; y += SQUARE) d += `M${-width / 2} ${y}H${width / 2}`;
	grid.setAttribute('d', d);
	rack.replaceChildren(
		...[1, 2, 3].map((pen) => svg('rect', { x: -width / 2 + 5, y: RACK[pen] - 4, width: 8, height: 8, 'data-pen': pen })),
		svg('line', { x1: -width / 2 + 20, x2: -width / 2 + 20, y1: 64, y2: 222 }),
	);
	beam.replaceChildren(svg('path', { d: `M-3 -78V${HEIGHT + 78}M3 -78V${HEIGHT + 78}` }));
	take(head.pen);
	place(Math.max(-width / 2, Math.min(width / 2, head.x)), head.y);
};

let steps: Step[] = [];
let waiting = 0;
let begun = 0;
let last = 0;
let frame = 0;
let seen = true;
const tick = (time: number) => {
	frame = 0;
	if (!steps.length || !seen) return machine.hum(0);
	// A tab that was away carries on where it stopped.
	begun += Math.min(50, last ? time - last : 16);
	last = time;
	const [x, y] = [head.x, head.y];
	while (steps.length && begun >= steps[0].ms) {
		const step = steps.shift()!;
		begun -= step.ms;
		step.go(1);
		step.end?.();
	}
	steps[0]?.go(begun / steps[0].ms);
	machine.hum(Math.hypot(head.x - x, head.y - y));
	if (steps.length) frame = requestAnimationFrame(tick);
	else machine.hum(0);
};
const run = (list: Step[]) => {
	clearTimeout(waiting);
	steps = list;
	begun = last = 0;
	if (calm.matches) {
		// Without motion, each drawing is simply there, and stays for a while.
		steps = [];
		for (const step of list) {
			if (step.rest) waiting = window.setTimeout(() => step.end?.(), step.ms * 2);
			else {
				step.go(1);
				step.end?.();
			}
		}
		return;
	}
	gantry.classList.remove('rest');
	if (!frame) frame = requestAnimationFrame(tick);
};
const stop = () => {
	clearTimeout(waiting);
	steps = [];
	press(false);
	machine.hum(0);
};
const idle = () => !steps.length || Boolean(steps[0].rest);
new IntersectionObserver(([{ isIntersecting }]) => {
	seen = isIntersecting;
	last = 0;
	if (seen && steps.length && !frame) frame = requestAnimationFrame(tick);
}).observe(bed);

const travel = (ms: number, to: () => Point, end?: () => void): Step => {
	let from: Point | undefined;
	return {
		ms,
		end,
		go(u) {
			from ??= [head.x, head.y];
			const [x, y] = to();
			const by = ease(u);
			place(from[0] + (x - from[0]) * by, from[1] + (y - from[1]) * by);
		},
	};
};
const pause = (ms: number, end: () => void, rest = false): Step => ({ ms, go() {}, end, rest });
const park = () => [travel(500, () => [width / 2 - 26, 26], () => gantry.classList.add('rest'))];
/** Turns strokes into steps: fetch the pen, go to the start, put it down, draw, lift. */
const plot = (strokes: Stroke[]) => {
	const list: Step[] = [];
	let pen: Pen = 0;
	let [x, y] = [head.x, head.y];
	const goTo = (to: () => Point) => {
		const [toX, toY] = to();
		list.push(travel(50 + Math.hypot(toX - x, toY - y) * 0.9, to));
		[x, y] = [toX, toY];
	};
	for (const stroke of strokes) {
		const path = svg('path', { d: stroke.d, 'data-pen': stroke.pen, visibility: 'hidden', ...(stroke.fine && { class: 'fine' }) });
		sheet.append(path);
		const length = path.getTotalLength();
		const [from, to] = [path.getPointAtLength(0), path.getPointAtLength(length)];
		if (stroke.pen !== pen) {
			pen = stroke.pen;
			goTo(() => dock(stroke.pen));
			list.push(pause(170, () => { take(stroke.pen); machine.nib(true); }));
		}
		if (Math.hypot(from.x - x, from.y - y) > 1) goTo(() => [from.x, from.y]);
		list.push({
			ms: length / (stroke.pen === 1 ? 0.75 : 0.4),
			go(u) {
				if (!head.down) {
					press(true);
					path.removeAttribute('visibility');
					path.style.strokeDasharray = String(length);
				}
				path.style.strokeDashoffset = String(length * (1 - u));
				const point = path.getPointAtLength(length * u);
				place(point.x, point.y);
			},
			end() {
				path.style.strokeDasharray = path.style.strokeDashoffset = '';
				press(false);
			},
		});
		[x, y] = [to.x, to.y];
	}
	const total = list.reduce((sum, { ms }) => sum + ms, 0);
	if (total > LONGEST) for (const step of list) step.ms *= LONGEST / total;
	return [...list, ...park()];
};
const wipe = (): Step[] => {
	if (!sheet.childElementCount && !draft.childElementCount) return [];
	return [
		travel(220, () => [-width / 2, 26]),
		{
			ms: 520,
			go(u) {
				draft.style.opacity = String(0.22 * (1 - u));
				place(uncover(u), 26);
			},
			end: blank,
		},
	];
};
const blank = () => {
	sheet.replaceChildren();
	draft.replaceChildren();
	draft.style.opacity = '';
	uncover(0);
};

/* ---------- What it draws ---------- */
let index = 0;
const ground = () => amber([-HALF, GROUND], [HALF, GROUND]);
const show = (which: number) => {
	index = which % DRAWINGS.length;
	const [name, make] = DRAWINGS[index];
	drawing(false);
	sketch = [];
	say(name);
	bed.setAttribute('aria-label', `${name}, drawn by a pen plotter`);
	stop();
	// Pressed again while it was still clearing.
	if (Number(wiper.getAttribute('width')) < width) blank();
	const begin = () =>
		run([...plot([ground(), ...make()]), pause(PLOTTER.rest * 1000, () => queueMicrotask(() => open && show(index + 1)), true)]);
	const clearing = wipe();
	if (clearing.length) run([...clearing, pause(80, () => queueMicrotask(() => open && begin()))]);
	else begin();
};

/* ---------- Your own drawing ---------- */
interface Sketched {
	id: number;
	pen: Pen;
	points: Point[];
	path: SVGPathElement;
}
let sketch: Sketched[] = [];
let pen: Pen = 2;
const drawing = (on: boolean) => {
	panel.toggleAttribute('data-drawing', on);
	part('draw').hidden = on;
	part('done').hidden = !on;
	for (const button of penButtons) button.hidden = !on;
	refresh();
};
const refresh = () => {
	const any = panel.hasAttribute('data-drawing') && sketch.length > 0;
	part('redraw').hidden = part('clear').hidden = !any;
	part('wall').hidden = true;
};
const choose = (which: Pen) => {
	pen = which;
	for (const button of penButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.pen) === which));
	take(which);
};
const yours = () => {
	drawing(true);
	say('Your drawing');
	bed.setAttribute('aria-label', 'Your drawing');
	choose(pen);
};
const smooth = (points: Point[]) => {
	if (points.length < 2) return `M${n(points[0][0])} ${n(points[0][1])}h.01`;
	let d = `M${n(points[0][0])} ${n(points[0][1])}`;
	for (let i = 1; i < points.length - 1; i++) {
		const [x, y] = points[i];
		d += `Q${n(x)} ${n(y)} ${n((x + points[i + 1][0]) / 2)} ${n((y + points[i + 1][1]) / 2)}`;
	}
	const end = points.at(-1)!;
	return `${d}L${n(end[0])} ${n(end[1])}`;
};
const onBed = (e: PointerEvent): Point => {
	const box = bed.getBoundingClientRect();
	const scale = width / box.width;
	// The bed keeps its height when a narrow phone shrinks the drawing.
	const drop = (box.height - HEIGHT / scale) / 2;
	const clamp = (value: number, most: number) => Math.max(0, Math.min(most, value));
	return [clamp((e.clientX - box.left) * scale, width) - width / 2, clamp((e.clientY - box.top - drop) * scale, HEIGHT)];
};
let stroke: Sketched | undefined;
bed.addEventListener('pointerdown', (e) => {
	if (stroke || e.button !== 0 || (e.pointerType === 'touch' && !panel.hasAttribute('data-drawing'))) return;
	e.preventDefault();
	if (!panel.hasAttribute('data-drawing')) yours();
	if (steps.length) {
		stop();
		// It was halfway through clearing the sheet, or through its own drawing.
		if (Number(wiper.getAttribute('width')) < width) blank();
		for (const path of sheet.querySelectorAll('[visibility]')) path.remove();
	}
	gantry.classList.remove('rest');
	bed.setPointerCapture(e.pointerId);
	const start = onBed(e);
	const path = svg('path', { 'data-pen': pen, d: smooth([start]) });
	sheet.append(path);
	stroke = { id: e.pointerId, pen, points: [start], path };
	place(...start);
	press(true);
});
bed.addEventListener('pointermove', (e) => {
	const point = onBed(e);
	if (stroke?.id === e.pointerId) {
		for (const each of e.getCoalescedEvents?.() ?? [e]) {
			const next = onBed(each);
			const before = stroke.points.at(-1)!;
			if (Math.hypot(next[0] - before[0], next[1] - before[1]) > 2) stroke.points.push(next);
		}
		stroke.path.setAttribute('d', smooth(stroke.points));
	} else if (stroke || !idle() || e.pointerType !== 'mouse' || calm.matches) return;
	// The carriage follows a mouse when it has nothing to do.
	gantry.classList.remove('rest');
	place(...point);
});
const lift = (e: PointerEvent) => {
	if (!stroke || stroke.id !== e.pointerId) return;
	sketch.push(stroke);
	stroke = undefined;
	press(false);
	refresh();
};
bed.addEventListener('pointerup', lift);
bed.addEventListener('pointercancel', lift);
bed.addEventListener('pointerleave', () => !stroke && idle() && gantry.classList.add('rest'));

/** If it was meant as a circle or an oval, a real one. */
const round = (points: Point[]) => {
	const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
	const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
	let [rx, ry] = [(right - left) / 2, (bottom - top) / 2];
	const gap = Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]);
	if (Math.min(rx, ry) < 6 || gap > Math.min(rx, ry) * 0.8) return;
	const [x, y] = [(left + right) / 2, (top + bottom) / 2];
	// A square's corners are 1.41 away from the middle on this scale, and a circle is 1 all the way round.
	if (points.some((point) => Math.abs(Math.hypot((point[0] - x) / rx, (point[1] - y) / ry) - 1) > 0.2)) return;
	if (Math.abs(rx - ry) < Math.max(rx, ry) * 0.18) rx = ry = (rx + ry) / 2;
	return `M${n(x + rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 1 ${n(-2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 1 ${n(2 * rx)} 0`;
};
/** The last draft: only the points that matter, straight where you meant straight. */
const clean = (points: Point[]) => {
	const far = ([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) => {
		const length = Math.hypot(bx - ax, by - ay);
		return length ? Math.abs((by - ay) * x - (bx - ax) * y + bx * ay - by * ax) / length : Math.hypot(x - ax, y - ay);
	};
	const thin = (list: Point[]): Point[] => {
		let [most, where] = [0, 0];
		for (let i = 1; i < list.length - 1; i++) {
			const away = far(list[i], list[0], list.at(-1)!);
			if (away > most) [most, where] = [away, i];
		}
		return most > 5 ? [...thin(list.slice(0, where + 1)).slice(0, -1), ...thin(list.slice(where))] : [list[0], list.at(-1)!];
	};
	if (points.length < 3) return smooth(points);
	const circle = round(points);
	if (circle) return circle;
	const kept = thin(points).map(([x, y]): Point => [x, y]);
	const [first, end] = [kept[0], kept.at(-1)!];
	// A shape that nearly closes is closed.
	const closed = kept.length > 3 && Math.hypot(first[0] - end[0], first[1] - end[1]) < 18;
	if (closed) kept.pop();
	const count = kept.length;
	const at = (i: number): Point => (closed ? kept[(i + count) % count] : kept[i]);
	const turn = (i: number) => {
		const [a, b, c] = [at(i - 1), at(i), at(i + 1)];
		if (!a || !c) return Math.PI;
		const by = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
		return Math.min(by, 2 * Math.PI - by);
	};
	const corners = kept.map((_, i) => turn(i) > 0.96);
	const isCorner = (i: number) => corners[(i + count) % count];
	// Between two corners, a side that's nearly level or upright becomes so.
	const sides = closed ? count : count - 1;
	for (let i = 0; i < sides; i++) {
		if (!isCorner(i) || !isCorner(i + 1)) continue;
		const [a, b] = [at(i), at(i + 1)];
		const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
		if (dy < dx * 0.16) a[1] = b[1] = (a[1] + b[1]) / 2;
		else if (dx < dy * 0.16) a[0] = b[0] = (a[0] + b[0]) / 2;
	}
	let d = `M${n(kept[0][0])} ${n(kept[0][1])}`;
	for (let i = 0; i < sides; i++) {
		const [a, b] = [at(i), at(i + 1)];
		const pull = (j: number) => (isCorner(j) ? [0, 0] : [(at(j + 1)[0] - at(j - 1)[0]) / 6, (at(j + 1)[1] - at(j - 1)[1]) / 6]);
		const [out, into] = [pull(i), pull(i + 1)];
		d += `C${n(a[0] + out[0])} ${n(a[1] + out[1])} ${n(b[0] - into[0])} ${n(b[1] - into[1])} ${n(b[0])} ${n(b[1])}`;
	}
	return d;
};
const redraw = () => {
	stop();
	blank();
	for (const { points, pen } of sketch) draft.append(svg('path', { d: smooth(points), 'data-pen': pen }));
	say('Your drawing', 'last draft');
	play('redrawn');
	// One pen at a time, as a real plotter would.
	const strokes = [...sketch].sort((a, b) => a.pen - b.pen).map(({ points, pen }) => ({ pen, d: clean(points) }));
	run([
		...plot(strokes),
		pause(0, () => {
			take(pen);
			play('drawingDone');
			// One easter egg leads to the next, and this works without a keyboard.
			// It takes the place of Redraw it, which has nothing left to do.
			const focused = document.activeElement === part('redraw');
			part('wall').hidden = false;
			part('redraw').hidden = true;
			if (focused) part('wall').focus({ preventScroll: true });
		}),
	]);
};

/* ---------- Opening and closing ---------- */
let open = false;
let back: { y: number; focus: Element | null } | undefined;
/** Keeps the row where it is while the paper comes up above it, unless you scroll. */
const hold = (ms: number) => {
	const row = strip ?? plan;
	const headerEnds = Math.max(0, document.querySelector('body > header')?.getBoundingClientRect().bottom ?? 0);
	const edge = () => (strip ? row.getBoundingClientRect().top : row.getBoundingClientRect().bottom);
	const { height } = row.getBoundingClientRect();
	const place = open ? Math.min(edge(), innerHeight - (strip ? height : 0) - 8) : edge();
	const yours = new AbortController();
	for (const type of ['wheel', 'touchmove']) addEventListener(type, () => yours.abort(), { signal: yours.signal, passive: true });
	const start = performance.now();
	return new Promise<void>((done) => {
		const step = () => {
			if (!yours.signal.aborted) {
				let by = edge() - place;
				// On a short screen, the top of the paper matters more than the row.
				if (open) by = Math.max(0, Math.min(by, panel.getBoundingClientRect().top - headerEnds - 12));
				// Some footers keep their row above the paper, so show what came up below it.
				if (open && by === 0) by = Math.max(0, Math.min(panel.getBoundingClientRect().bottom + 8 - innerHeight, panel.getBoundingClientRect().top - headerEnds - 12));
				if (Math.abs(by) > 0.5) scrollBy({ top: by, behavior: 'instant' });
			}
			if (performance.now() - start < ms) return requestAnimationFrame(step);
			yours.abort();
			done();
		};
		step();
	});
};
const start = async (byKey: boolean) => {
	open = true;
	// The first sheet comes up with the same sound as the footer.
	play('footerOpened');
	found('plotter');
	machine.wake();
	back = byKey ? { y: scrollY, focus: document.activeElement } : undefined;
	if (byKey && (strip ?? plan).getBoundingClientRect().bottom > innerHeight) {
		scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
	}
	measure();
	blank();
	say(DRAWINGS[0][0]);
	drawing(false);
	take(0);
	place(width / 2 - 26, 26);
	// Just made, it has to be on the page closed before it can open.
	panel.getBoundingClientRect();
	panel.toggleAttribute('data-open', true);
	if (byKey) panel.focus({ preventScroll: true });
	await hold(calm.matches ? 1 : 520);
	if (open) show(0);
};
const close = () => {
	open = false;
	stop();
	stroke = undefined;
	machine.hum();
	play('footerClosed');
	if (panel.contains(document.activeElement)) {
		const to = back?.focus && back.focus !== document.body ? back.focus : footer.querySelector('[data-footer-toggle], a');
		(to as HTMLElement | null)?.focus({ preventScroll: true });
	}
	panel.removeAttribute('data-open');
	if (back) scrollTo({ top: back.y, behavior: 'instant' });
	else hold(calm.matches ? 1 : 230);
};
export const toggle = (byKey: boolean) => (open ? close() : start(byKey));

part('close').addEventListener('click', close);
part('clear').addEventListener('click', () => {
	stop();
	sketch = [];
	say('Your drawing');
	run([...wipe(), ...park()]);
	refresh();
	penButtons[pen - 1].focus({ preventScroll: true });
});
part('redraw').addEventListener('click', redraw);
part('draw').addEventListener('click', () => {
	stop();
	sketch = [];
	yours();
	run([...wipe(), ...park()]);
	penButtons[pen - 1].focus({ preventScroll: true });
});
part('done').addEventListener('click', () => {
	show(index + 1);
	part('draw').focus({ preventScroll: true });
});
for (const button of penButtons) button.addEventListener('click', () => choose(Number(button.dataset.pen) as Pen));
new ResizeObserver(() => open && measure()).observe(bed);
calm.addEventListener('change', () => calm.matches && steps.length && run(steps));
layer({ order: 40, isOpen: () => open, close });

