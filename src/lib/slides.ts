/** Draws a slide as HTML. Every size in slides.css is a share of the slide's own width, so the same words
    are the slide, its thumbnail, the full screen and the PDF. A deck is a file in src/content/slides/, and
    src/lib/deck.ts puts one on a page. */
import { z } from 'astro/zod';

/** What each layout uses besides a title. */
export const LAYOUTS = {
	cover: ['sub', 'points'],
	split: ['heads', 'points'],
	flow: ['points', 'flow'],
	code: ['points', 'code'],
	chart: ['points', 'chart', 'unit'],
	quote: ['sub'],
} as const;
export const PAGE_LAYOUTS = {
	'page-first': ['sub', 'points', 'heads'],
	'page-text': ['code', 'points', 'heads'],
	'page-figure': ['chart', 'unit', 'code', 'points'],
	'page-refs': ['points'],
} as const;
type Layout = keyof typeof LAYOUTS | keyof typeof PAGE_LAYOUTS;
const layouts = [...Object.keys(LAYOUTS), ...Object.keys(PAGE_LAYOUTS)] as [Layout, ...Layout[]];

export const slideSchema = z.object({
	layout: z.enum(layouts),
	/** Small, along the top. */
	top: z.string().default(''),
	title: z.string().default(''),
	sub: z.string().default(''),
	/** A cover shows three, as facts. Two sides puts half on each. On a page, each is a paragraph. */
	points: z.array(z.string()).default([]),
	heads: z.array(z.string()).default([]),
	/** One -> Two -> *Three. The star is the one that matters. */
	flow: z.string().default(''),
	/** On a page with a figure, it's a table, with | between the columns. */
	code: z.string().default(''),
	/** Name: 12.5 on each line. The one with a *, or else the last, stands out. */
	chart: z.string().default(''),
	/** What the numbers are. */
	unit: z.string().default(''),
	/** What you say. Readers see it under the slide. */
	note: z.string().default(''),
});
export const deckSchema = z.object({
	name: z.string(),
	/** In the corner of every slide. */
	place: z.string().default(''),
	look: z.enum(['white', 'blue']).default('white'),
	/** slides are 16:9, and A4 is a paper. */
	size: z.enum(['slides', 'A4']).default('slides'),
	slides: z.array(slideSchema).min(1),
});
export type Slide = z.infer<typeof slideSchema>;
export type DeckData = z.infer<typeof deckSchema>;

const escape = (text: unknown) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const lines = (text: string) => text.split('\n').filter((line) => line.trim());
const list = (points: string[]) => (points.length > 0 ? `<ul class="ps">${points.map((point) => `<li>${escape(point)}</li>`).join('')}</ul>` : '');
const title = ({ title }: Slide) => `<p class="t">${escape(title)}</p>`;

export function readChart(text: string) {
	const rows = lines(text).flatMap((line) => {
		const [, hot, name, value] = /^\s*(\*?)\s*(.+?)\s*:\s*(-?[\d.]+)\s*$/.exec(line) ?? [];
		return name ? [{ hot: Boolean(hot), name, value: Number(value) }] : [];
	});
	if (rows.length > 0 && !rows.some(({ hot }) => hot)) rows.at(-1)!.hot = true;
	return rows;
}
const bars = ({ chart, unit }: Slide) => {
	const rows = readChart(chart);
	const top = Math.max(...rows.map(({ value }) => value), 0) || 1;
	return rows.length === 0
		? ''
		: `<figure class="bars"><div>${rows.map(({ hot, name, value }) => `<p${hot ? ' class="hot"' : ''}><span>${escape(name)}</span><i style="--v:${Math.max(0, value) / top}"></i><b>${value}</b></p>`).join('')}</div>${unit ? `<figcaption>${escape(unit)}</figcaption>` : ''}</figure>`;
};
const steps = ({ flow }: Slide) => {
	const all = flow.split('->').map((step) => step.trim()).filter(Boolean);
	return all.length > 0 ? `<ol class="flow">${all.map((step) => `<li${step[0] === '*' ? ' class="hot"' : ''}>${escape(step.replace(/^\*\s*/, ''))}</li>`).join('')}</ol>` : '';
};
const table = ({ code }: Slide) => {
	const [head, ...rows] = lines(code).map((line) => line.split('|').map((cell) => escape(cell.trim())));
	return head ? `<table><thead><tr>${head.map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
};
const columns = ({ points, heads }: Slide, from = 0) =>
	`<div class="cols">${points.slice(from).map((point, i) => `${heads[i + from] ? `<p class="h">${escape(heads[i + from])}</p>` : ''}<p>${escape(point)}</p>`).join('')}</div>`;
const beside = (slide: Slide, picture: string) => `${title(slide)}<div class="side">${list(slide.points)}${picture}</div>`;

/** The same slide as ordinary text, for a small screen and for anyone who'd rather read. */
export const readSlide = (s: Slide) => {
	const rows = readChart(s.chart);
	const flow = s.flow.replaceAll('*', '').split('->').map((step) => step.trim()).filter(Boolean);
	const line = (text: string) => (text ? `<p>${escape(text)}</p>` : '');
	return [
		`<h3>${escape(s.title || s.top)}</h3>`,
		line(s.sub),
		...(s.heads.length > 0 && s.layout === 'split'
			? [0, 1].map((side) => {
					const half = Math.ceil(s.points.length / 2);
					return `<h4>${escape(s.heads[side])}</h4>${list(side ? s.points.slice(half) : s.points.slice(0, half))}`;
				})
			: s.layout.startsWith('page-')
				? s.points.map((point, i) => `${s.heads[i] ? `<h4>${escape(s.heads[i])}</h4>` : ''}${line(point)}`)
				: [list(s.points)]),
		flow.length > 0 ? `<ol>${flow.map((step) => `<li>${escape(step)}</li>`).join('')}</ol>` : '',
		rows.length > 0 ? `<ul>${rows.map(({ name, value }) => `<li>${escape(name)}: ${value}</li>`).join('')}</ul>${line(s.unit)}` : '',
		s.layout === 'page-figure' ? table(s) : s.code ? `<pre>${escape(s.code)}</pre>` : '',
		s.note ? `<p class="said">${escape(s.note)}</p>` : '',
	].join('');
};

const draw: Record<Layout, (slide: Slide) => string> = {
	cover: (s) => `<div class="mid">${title(s)}${s.sub ? `<p class="sub">${escape(s.sub)}</p>` : ''}${s.points.length > 0 ? `<ul class="facts">${s.points.slice(0, 3).map((point) => `<li>${escape(point)}</li>`).join('')}</ul>` : ''}</div>`,
	quote: (s) => `<blockquote class="mid"><p>${escape(s.title)}</p>${s.sub ? `<footer>${escape(s.sub)}</footer>` : ''}</blockquote>`,
	split(s) {
		const half = Math.ceil(s.points.length / 2);
		const side = (i: number, points: string[]) => `<div${i ? ' class="hot"' : ''}>${s.heads[i] ? `<p class="h">${escape(s.heads[i])}</p>` : ''}${list(points)}</div>`;
		return `${title(s)}<div class="two">${side(0, s.points.slice(0, half))}${side(1, s.points.slice(half))}</div>`;
	},
	flow: (s) => beside(s, steps(s)),
	code: (s) => beside(s, s.code ? `<pre>${escape(s.code)}</pre>` : ''),
	chart: (s) => beside(s, bars(s)),
	'page-first': (s) => `${title(s)}<p class="sub">${escape(s.sub)}</p><div class="abstract"><p class="h">${escape(s.heads[0] || 'Abstract')}</p><p>${escape(s.points[0])}</p></div>${columns(s, 1)}`,
	'page-text': (s) => `${title(s)}${s.code ? `<p class="eq">${escape(s.code)}</p>` : ''}${columns(s)}`,
	'page-figure': (s) => `${title(s)}${bars(s)}${table(s)}${columns(s)}`,
	'page-refs': (s) => `${title(s)}<p class="full">${escape(s.points[0])}</p><p class="h">References</p><ol class="refs">${s.points.slice(1).map((point) => `<li>${escape(point)}</li>`).join('')}</ol>`,
};

/** The site's name is in the corner, as in a drawing's title block. */
export const drawSlide = (deck: DeckData, i: number) => {
	const slide = deck.slides[i];
	return `<div class="sl${deck.size === 'A4' ? ' a4' : ''}${deck.look === 'blue' ? ' blue' : ''} l-${slide.layout}"><div class="in"><p class="top"><span>${escape(slide.top)}</span><span>${i + 1}</span></p>${draw[slide.layout](slide)}<p class="end"><span>techblueprint</span><span>${escape(deck.place)}</span></p></div></div>`;
};
export const slideWords = ({ top, title, sub, points, heads, flow, code, chart, note }: Slide) => [top, title, sub, ...points, ...heads, flow, code, chart, note].filter(Boolean).join(' ');
