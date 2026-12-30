// Draws the strokes of a drawing on /wall/, all at once or one after another, and looks after the eyes.
import { type Drawing, type Ink, SQUARE, type Stroke, WIDE } from '../lib/doodle';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
type Point = [number, number, number];

const WIDTH = { start: 8, pencil: 5, brush: 20, marker: 34, crayon: 26, eraser: 56, eye: 72 };
const SIZE = { 1: 0.55, 2: 1, 3: 1.9 };
export const widthOf = (t: Stroke['t'], s: Stroke['s']) => WIDTH[t] * SIZE[s];

/* ---------- Inks. wall.css has the colors, for light, dark and the blue sheet. ---------- */
const probe = document.createElement('i');
probe.hidden = true;
let mixed: Partial<Record<string, string>> = {};
export const mix = (name: Ink | 'paper' | 'square' | 'words'): string => {
	if (mixed[name]) return mixed[name];
	if (!probe.isConnected) document.querySelector('.bp-doodles')!.append(probe);
	probe.style.color = `var(--ink-${name})`;
	return (mixed[name] = getComputedStyle(probe).color);
};
/** On dark paper a marker makes what's under it lighter, not darker. */
const isDark = () => Number(mix('paper').match(/[\d.]+/)?.[0]) < 128;
const sheets = new Set<Sheet>();
const repaint = () => {
	mixed = {};
	for (const sheet of sheets) sheet.render();
};
for (const change of ['themechange', 'sheetchange']) document.addEventListener(change, repaint);

/* ---------- One stroke ---------- */
const smooth = (p: number[]): Point[] => {
	const count = p.length / 3;
	const at = (i: number): Point => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
	if (count < 3) return Array.from({ length: count }, (_, i) => at(i));
	const points = [at(0)];
	let from = at(0);
	for (let i = 1; i < count - 1; i++) {
		const [bend, next] = [at(i), at(i + 1)];
		const to = bend.map((value, j) => (value + next[j]) / 2) as Point;
		const steps = Math.max(2, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 6));
		for (let s = 1; s <= steps; s++) {
			const [t, u] = [s / steps, 1 - s / steps];
			points.push(from.map((value, j) => u * u * value + 2 * u * t * bend[j] + t * t * to[j]) as Point);
		}
		from = to;
	}
	points.push(at(count - 1));
	return points;
};
const line = (g: CanvasRenderingContext2D, points: Point[], width: number) => {
	g.lineCap = g.lineJoin = 'round';
	g.lineWidth = width;
	g.beginPath();
	g.moveTo(points[0][0], points[0][1]);
	if (points.length === 1) g.lineTo(points[0][0] + 0.01, points[0][1]);
	for (const [x, y] of points.slice(1)) g.lineTo(x, y);
	g.stroke();
};
/** What the paper's roughness leaves out of a pencil or a crayon. The same specks every time. */
const grains: Partial<Record<'pencil' | 'crayon', HTMLCanvasElement>> = {};
const grain = (kind: 'pencil' | 'crayon') => {
	if (grains[kind]) return grains[kind];
	const tile = Object.assign(document.createElement('canvas'), { width: 200, height: 200 });
	const g = tile.getContext('2d')!;
	let seed = 7;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const [count, size, alpha] = kind === 'crayon' ? [2600, 3.4, 0.78] : [3200, 1.8, 0.45];
	for (let i = 0; i < count; i++) {
		g.globalAlpha = random() * alpha;
		g.fillRect(random() * 200, random() * 200, 1 + random() * size, 1 + random() * size);
	}
	return (grains[kind] = tile);
};
/** `scratch` is a canvas of the same size, where a stroke is made before it goes on the paper. */
const paint = (g: CanvasRenderingContext2D, scratch: HTMLCanvasElement, stroke: Stroke, k: number, h: number) => {
	if (stroke.t === 'eye') return;
	const points = smooth(stroke.p);
	const width = widthOf(stroke.t, stroke.s);
	if (stroke.t === 'eraser') {
		g.save();
		g.setTransform(k, 0, 0, k, 0, 0);
		g.globalCompositeOperation = 'destination-out';
		line(g, points, width);
		g.restore();
		return;
	}
	const s = scratch.getContext('2d')!;
	s.setTransform(1, 0, 0, 1, 0, 0);
	s.clearRect(0, 0, scratch.width, scratch.height);
	s.setTransform(k, 0, 0, k, 0, 0);
	s.strokeStyle = s.fillStyle = mix(stroke.c);
	if (stroke.t === 'brush') {
		const last = points.length - 1;
		const thick = (i: number) => {
			const taper = last < 4 ? 1 : Math.min(1, 0.25 + i / 14, 0.12 + (last - i) / 14);
			return Math.max(1.5, width * (0.2 + (0.8 * points[i][2]) / 100) * taper);
		};
		if (!last) line(s, points, width * 0.8);
		for (let i = 1; i <= last; i++) line(s, [points[i - 1], points[i]], (thick(i - 1) + thick(i)) / 2);
	} else if (stroke.t === 'marker') {
		// A slanted tip, dragged from each point to the next.
		const n = width * 0.36;
		s.lineWidth = width * 0.22;
		s.lineJoin = 'round';
		points.forEach(([x, y], i) => {
			const [a, b] = points[Math.max(0, i - 1)];
			s.beginPath();
			s.moveTo(a - n, b + n);
			s.lineTo(a + n, b - n);
			s.lineTo(x + n, y - n);
			s.lineTo(x - n, y + n);
			s.closePath();
			s.fill();
			s.stroke();
		});
	} else line(s, points, width);
	if (stroke.t === 'pencil' || stroke.t === 'crayon') {
		s.globalCompositeOperation = 'destination-out';
		s.fillStyle = s.createPattern(grain(stroke.t), 'repeat')!;
		s.fillRect(0, 0, WIDE, h);
		s.globalCompositeOperation = 'source-over';
	}
	g.save();
	g.setTransform(1, 0, 0, 1, 0, 0);
	if (stroke.t === 'marker') {
		g.globalAlpha = 0.82;
		g.globalCompositeOperation = isDark() ? 'screen' : 'multiply';
	}
	g.drawImage(scratch, 0, 0);
	g.restore();
};
/** An eraser that passes over an eye takes it off. */
const passes = (p: number[], x: number, y: number, near: number) => {
	for (let i = 0; i < p.length; i += 3) {
		// From each point to the one before. A straight stroke has only its two ends.
		const j = Math.max(0, i - 3);
		const [dx, dy] = [p[i] - p[j], p[i + 1] - p[j + 1]];
		const square = dx * dx + dy * dy;
		const along = square ? Math.max(0, Math.min(1, ((x - p[j]) * dx + (y - p[j + 1]) * dy) / square)) : 0;
		if (Math.hypot(p[j] + along * dx - x, p[j + 1] + along * dy - y) < near) return true;
	}
	return false;
};
const eyesOf = (strokes: Stroke[]) =>
	strokes.filter(({ t, p: [x, y, r] }, i) => t === 'eye' && !strokes.slice(i + 1).some((one) => one.t === 'eraser' && passes(one.p, x, y, r + 10)));

/** After the frame, because redrawing changes sizes too, and Safari takes that for a loop. */
export const onResize = (el: Element, run: () => void) => {
	new ResizeObserver(() => requestAnimationFrame(run)).observe(el);
};

/* ---------- A sheet of paper ---------- */
const canvas = () => document.createElement('canvas');
export class Sheet {
	el: HTMLElement;
	h: number;
	strokes: Stroke[];
	playing = false;
	eyes = document.createElement('div');
	#view = canvas();
	#base = canvas();
	#scratch = canvas();
	#k = 0;
	#frame = 0;

	constructor(el: HTMLElement, { h, strokes }: Drawing) {
		this.el = el;
		this.h = h;
		this.strokes = strokes;
		this.eyes.className = 'eyes';
		el.append(this.#view, this.eyes);
		sheets.add(this);
		watch(this.eyes);
	}
	drop() {
		this.stop();
		sheets.delete(this);
		unwatch(this.eyes);
	}
	resize() {
		this.stop();
		this.el.style.aspectRatio = `${WIDE} / ${this.h}`;
		const width = Math.round(this.el.clientWidth * Math.min(2, devicePixelRatio || 1));
		if (!width) return;
		this.#k = width / WIDE;
		for (const one of [this.#view, this.#base, this.#scratch]) {
			one.width = width;
			one.height = Math.round((width * this.h) / WIDE);
		}
		this.render();
	}
	set(strokes: Stroke[]) {
		// The next stroke only has to be added, which keeps a long drawing quick.
		const more = !this.playing && strokes.length > this.strokes.length && this.strokes.every((one, i) => one === strokes[i]);
		const from = this.strokes.length;
		this.strokes = strokes;
		if (!more) return this.render();
		for (const stroke of strokes.slice(from)) this.#add(stroke);
		this.show();
		this.showEyes(strokes);
	}
	#add(stroke: Stroke) {
		if (this.#k) paint(this.#base.getContext('2d')!, this.#scratch, stroke, this.#k, this.h);
	}
	#clear() {
		this.#base.getContext('2d')!.clearRect(0, 0, this.#base.width, this.#base.height);
	}
	render() {
		this.stop();
		if (!this.#k) return;
		this.#clear();
		for (const stroke of this.strokes) this.#add(stroke);
		this.show();
		this.showEyes(this.strokes);
	}
	/** What's done, and the strokes still under the hand. */
	show(...live: (Stroke | undefined)[]) {
		if (!this.#k) return;
		const g = this.#view.getContext('2d')!;
		g.clearRect(0, 0, this.#view.width, this.#view.height);
		g.drawImage(this.#base, 0, 0);
		for (const stroke of live) if (stroke) paint(g, this.#scratch, stroke, this.#k, this.h);
	}
	showEyes(strokes: Stroke[], fresh?: Stroke) {
		this.eyes.replaceChildren(
			...eyesOf(strokes).map((stroke) => {
				const eye = document.createElement('i');
				const [x, y, r] = stroke.p;
				eye.className = stroke === fresh ? 'eye new' : 'eye';
				eye.style.cssText = `left:${x / 10}%;top:${(y / this.h) * 100}%;width:${r / 5}%`;
				return eye;
			}),
		);
	}
	stop() {
		cancelAnimationFrame(this.#frame);
		this.playing = false;
	}
	/** Draws it again, the way it was drawn. `at` hears how far along it is, from 0 to 1. */
	play(at: (part: number) => void = () => {}) {
		if (this.playing || !this.#k) return;
		if (calm.matches) return this.render();
		this.playing = true;
		const cost = ({ t, p }: Stroke) => (t === 'eye' ? 14 : p.length / 3 + 4);
		const all = this.strokes.reduce((sum, stroke) => sum + cost(stroke), 0) || 1;
		const time = Math.min(3200, Math.max(950, all * 8.5));
		this.#clear();
		this.show();
		this.eyes.replaceChildren();
		let [done, spent, start] = [0, 0, 0];
		const tick = (now: number) => {
			start ||= now;
			const part = Math.min(1, (now - start) / time);
			const budget = all * part;
			at(part);
			while (done < this.strokes.length && spent + cost(this.strokes[done]) <= budget + 0.001) {
				const stroke = this.strokes[done++];
				spent += cost(stroke);
				this.#add(stroke);
				if (stroke.t === 'eye' || stroke.t === 'eraser') this.showEyes(this.strokes.slice(0, done), stroke);
			}
			if (done >= this.strokes.length) {
				this.playing = false;
				return this.show();
			}
			const next = this.strokes[done];
			const points = Math.floor(budget - spent);
			this.show(next.t !== 'eye' && points > 0 ? { ...next, p: next.p.slice(0, points * 3) } : undefined);
			this.#frame = requestAnimationFrame(tick);
		};
		this.#frame = requestAnimationFrame(tick);
	}
}

/** The drawing as a picture, on its squared paper. With a line of words, that goes in the corner. */
export const toPicture = ({ h, strokes }: Drawing, width: number, words = '') => {
	const height = Math.round((width * h) / WIDE);
	const make = () => Object.assign(canvas(), { width, height });
	const [out, ink, scratch] = [make(), make(), make()];
	const k = width / WIDE;
	for (const stroke of strokes) paint(ink.getContext('2d')!, scratch, stroke, k, h);
	const g = out.getContext('2d')!;
	g.fillStyle = mix('paper');
	g.fillRect(0, 0, width, height);
	g.strokeStyle = mix('square');
	g.lineWidth = Math.max(1, k);
	g.beginPath();
	for (let x = SQUARE * 2; x < WIDE; x += SQUARE * 2) {
		g.moveTo(x * k, 0);
		g.lineTo(x * k, height);
	}
	for (let y = SQUARE * 2; y < h; y += SQUARE * 2) {
		g.moveTo(0, y * k);
		g.lineTo(width, y * k);
	}
	g.stroke();
	g.drawImage(ink, 0, 0);
	const disc = (x: number, y: number, r: number, color: string) => {
		g.beginPath();
		g.arc(x * k, y * k, r * k, 0, Math.PI * 2);
		g.fillStyle = color;
		g.fill();
	};
	for (const { p: [x, y, r] } of eyesOf(strokes)) {
		disc(x, y, r, '#0b1536');
		disc(x, y, r * 0.88, '#fff');
		disc(x, y + r * 0.36, r * 0.5, '#0b1536');
	}
	if (words) {
		g.font = `400 ${Math.round(15 * k)}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-code')}`;
		g.fillStyle = mix('words');
		g.fillText(words, 20 * k, height - 20 * k, width - 40 * k);
	}
	return out;
};

/* ---------- Eyes that follow the pointer, and blink ---------- */
const watched = new Set<Element>();
let looking = 0;
const look = ({ clientX, clientY }: PointerEvent) => {
	if (looking || calm.matches) return;
	looking = requestAnimationFrame(() => {
		looking = 0;
		const eyes = [...watched].flatMap((root) => [...root.querySelectorAll<HTMLElement>('.eye')]);
		// All of them are measured first, so the page is laid out once.
		const boxes = eyes.map((eye) => eye.getBoundingClientRect());
		eyes.forEach((eye, i) => {
			const { x, y, width, bottom, top } = boxes[i];
			if (bottom < 0 || top > innerHeight) return;
			const [dx, dy] = [clientX - x - width / 2, clientY - y - width / 2];
			const far = Math.hypot(dx, dy) || 1;
			const reach = Math.min(1, far / width) * 38;
			eye.style.setProperty('--x', `${(dx / far) * reach}%`);
			eye.style.setProperty('--y', `${(dy / far) * reach}%`);
		});
	});
};
addEventListener('pointermove', look, { passive: true });
export const watch = (root: Element) => watched.add(root);
export const unwatch = (root: Element) => watched.delete(root);
const blink = () => {
	setTimeout(blink, 4000 + Math.random() * 4000);
	if (calm.matches || document.hidden) return;
	const eyes = [...watched].flatMap((root) => [...root.querySelectorAll('.eye')]);
	const one = eyes[Math.floor(Math.random() * eyes.length)];
	one?.classList.add('blink');
	setTimeout(() => one?.classList.remove('blink'), 170);
};
blink();
