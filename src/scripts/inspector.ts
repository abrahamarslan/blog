// Someone always draws one. Two round shapes with something long standing between them get a visit from
// the site inspector, who offers to finish it as a rocket. It's a joke, not a filter: anyone can send it as it is.
import type { Stroke } from '../lib/doodle';

interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}
const REMARKS = [
	'It won’t get past the building code. It might get past the atmosphere.',
	'The foundations are round, and nobody can tell me why. Fins would help.',
	'I’ve seen this one before. It always turns out to be a rocket.',
];

const measure = ({ p }: Stroke) => {
	const xs = p.filter((_, i) => i % 3 === 0);
	const ys = p.filter((_, i) => i % 3 === 1);
	const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
	const [w, h] = [Math.max(1, right - left), Math.max(1, bottom - top)];
	const long = Math.max(w, h);
	const length = xs.slice(1).reduce((sum, x, i) => sum + Math.hypot(x - xs[i], ys[i + 1] - ys[i]), 0);
	const closed = Math.hypot(xs[0] - xs.at(-1)!, ys[0] - ys.at(-1)!) < long * 0.55 && length > long * 2.1;
	return { left, right, top, bottom, x: (left + right) / 2, y: (top + bottom) / 2, r: (w + h) / 4, long, aspect: long / Math.min(w, h), closed };
};

export const inspect = (strokes: Stroke[]): { remark: string; box: Box } | undefined => {
	const shapes = strokes.filter(({ t }) => !['start', 'eraser', 'eye'].includes(t)).map(measure);
	const rounds = shapes.filter(({ closed, aspect, long }) => closed && aspect < 1.85 && long >= 35 && long <= 260);
	const talls = shapes.filter(({ aspect, long }) => aspect >= 1.7 && long >= 90);
	for (const [i, a] of rounds.entries()) {
		for (const b of rounds.slice(i + 1)) {
			const both = a.r + b.r;
			const apart = Math.hypot(a.x - b.x, a.y - b.y);
			if (Math.max(a.r, b.r) / Math.min(a.r, b.r) > 1.75 || apart < both * 0.45 || apart > both * 2.2) continue;
			// Two eyes in a face are only a face, and two wheels under a car are only a car.
			const inside = shapes.some(
				(c) => c.closed && c.left < Math.min(a.left, b.left) - 10 && c.right > Math.max(a.right, b.right) + 10 && c.top < Math.min(a.top, b.top) - 10 && c.bottom > Math.min(a.y, b.y),
			);
			if (inside) continue;
			const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
			const base = Math.atan2(b.y - a.y, b.x - a.x);
			const between = talls.some((tall) => {
				if (tall === a || tall === b) return false;
				const far = Math.hypot(tall.x - x, tall.y - y);
				return Math.abs(Math.sin(Math.atan2(tall.y - y, tall.x - x) - base)) > 0.65 && far > both * 0.5 && far < tall.long * 1.45;
			});
			if (!between) continue;
			return {
				remark: REMARKS[Math.floor(Math.random() * REMARKS.length)],
				box: {
					left: Math.min(...shapes.map((s) => s.left)),
					right: Math.max(...shapes.map((s) => s.right)),
					top: Math.min(...shapes.map((s) => s.top)),
					bottom: Math.max(...shapes.map((s) => s.bottom)),
				},
			};
		}
	}
};

/** A nose, two fins, a flame and a window. */
export const rocket = ({ left, right, top, bottom }: Box): Stroke[] => {
	const [w, h, x] = [right - left, bottom - top, (left + right) / 2];
	const part = (t: Stroke['t'], c: Stroke['c'], ...points: [number, number][]): Stroke => ({ t, c, s: 2, p: points.flatMap(([a, b]) => [Math.round(a), Math.round(b), 80]) });
	return [
		part('brush', 'blue', [x - w * 0.18, top + h * 0.16], [x, top - h * 0.18], [x + w * 0.18, top + h * 0.16]),
		part('brush', 'red', [left + w * 0.12, bottom - h * 0.3], [left - w * 0.25, bottom + h * 0.05], [left + w * 0.18, bottom - h * 0.05]),
		part('brush', 'red', [right - w * 0.12, bottom - h * 0.3], [right + w * 0.25, bottom + h * 0.05], [right - w * 0.18, bottom - h * 0.05]),
		part('marker', 'amber', [x - w * 0.12, bottom + 6], [x, bottom + h * 0.28], [x + w * 0.12, bottom + 6]),
		part('crayon', 'red', [x - w * 0.05, bottom + 10], [x, bottom + h * 0.18], [x + w * 0.05, bottom + 10]),
		{ t: 'eye', c: 'ink', s: 2, p: [Math.round(x), Math.round(top + h * 0.38), Math.round(Math.min(48, Math.max(24, w * 0.14)))] },
	];
};
