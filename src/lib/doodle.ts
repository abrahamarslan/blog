/**
 * What a drawing on the wall is made of. The page and the Worker in wall/ both use this file, so they
 * can't disagree about what fits. A drawing is kept as its strokes, not as a picture: it's small, sharp at
 * any size, can be drawn again stroke by stroke, and its inks follow the theme.
 */
export const TOOLS = ['pencil', 'brush', 'marker', 'crayon', 'eye', 'eraser'] as const;
export type Tool = (typeof TOOLS)[number];
export const INKS = ['ink', 'blue', 'amber', 'red', 'green', 'violet'] as const;
export type Ink = (typeof INKS)[number];

export interface Stroke {
	/** `start` is a line that was already on the paper. */
	t: Tool | 'start';
	c: Ink;
	/** Fine, medium or thick. */
	s: 1 | 2 | 3;
	/** x, y and pressure (0 to 100), one after another. For an eye: x, y and its radius. */
	p: number[];
}
export interface Drawing {
	h: number;
	strokes: Stroke[];
}

/** The paper is always 1000 wide. One square is 25, which the rulers call a centimeter. */
export const WIDE = 1000;
export const SQUARE = 25;
/** On its side, or square on a phone. */
export const HEIGHTS = [700, 1000];
export const MOST = { strokes: 400, numbers: 36000, name: 40, words: 140, bytes: 260_000 };

const between = (value: unknown, low: number, high: number) => Math.round(Math.min(high, Math.max(low, Number(value) || 0)));

/** Rebuilds a drawing from only what's allowed, or gives nothing if it isn't one. */
export const cleanDrawing = (from: unknown): Drawing | undefined => {
	const { h, strokes } = (from ?? {}) as Partial<Record<keyof Drawing, unknown>>;
	if (!HEIGHTS.includes(h as number) || !Array.isArray(strokes) || strokes.length > MOST.strokes) return;
	let numbers = 0;
	const clean: Stroke[] = [];
	for (const one of strokes) {
		const { t, c, s, p } = (one ?? {}) as Partial<Record<keyof Stroke, unknown>>;
		if (t !== 'start' && !TOOLS.includes(t as Tool)) return;
		if (!INKS.includes(c as Ink) || ![1, 2, 3].includes(s as number)) return;
		if (!Array.isArray(p) || p.length < 3 || p.length % 3 || (t === 'eye' && p.length > 3)) return;
		if ((numbers += p.length) > MOST.numbers) return;
		clean.push({
			t: t as Stroke['t'],
			c: c as Ink,
			s: s as Stroke['s'],
			p: p.map((value, i) => (i % 3 === 0 ? between(value, -50, WIDE + 50) : i % 3 === 1 ? between(value, -50, (h as number) + 50) : t === 'eye' ? between(value, 12, 220) : between(value, 0, 100))),
		});
	}
	return { h: h as number, strokes: clean };
};
/** Something other than the lines that were there to begin with. */
export const isDrawn = (strokes: Stroke[]) => strokes.some(({ t }) => t !== 'start' && t !== 'eraser');

/** One line of plain text. Leaves out invisible characters, and the ones that turn text around. */
export const cleanText = (from: unknown, most: number) =>
	[
		...String(from ?? '')
			.normalize('NFC')
			.replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
			.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
			// A tower of accents would climb over what's above it.
			.replace(/(\p{M}{3})\p{M}+/gu, '$1')
			.trim(),
	]
		.slice(0, most)
		.join('')
		.trim();
