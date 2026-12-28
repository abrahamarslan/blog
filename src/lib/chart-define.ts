import { areaY } from '@tanstack/charts/area';
import { barX, barY } from '@tanstack/charts/bar';
import { crosshair } from '@tanstack/charts/crosshair';
import { dot } from '@tanstack/charts/dot';
import { group } from '@tanstack/charts/group';
import { lineY } from '@tanstack/charts/line';
import { ruleX, ruleY } from '@tanstack/charts/rule';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { defineChart } from '@tanstack/charts/scene';
import { stack } from '@tanstack/charts/stack';
import { text } from '@tanstack/charts/text';
import type { ChartMark, ChartTooltipInput } from '@tanstack/charts/types';
import type { ChartData } from './chart-read';

/** The TanStack Charts definition for a chart. The build draws it, and so does the browser, from this. */

export interface Row {
	/** Which row and which series it came from. */
	i: number;
	s: number;
	x: number | string;
	y: number | string;
	value: number;
}

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const withUnit = (number: string, unit: string) => {
	if (!unit) return number;
	if (/^[$€£₨]$/.test(unit)) return number.startsWith('-') ? `-${unit}${number.slice(1)}` : unit + number;
	return /^([%°×x]|[kKMB])$/.test(unit) ? number + unit : `${number}\u00a0${unit}`;
};
export const say = (value: number, unit: string) => withUnit(whole.format(value), unit);
const tick = (value: number, unit: string) => withUnit((Math.abs(value) >= 10_000 ? short : whole).format(value), unit);

/** A round step that splits a range into about this many parts. */
function stepFor(range: number, parts: number) {
	const rough = range / parts;
	const power = 10 ** Math.floor(Math.log10(rough));
	return ([1, 2, 2.5, 5].find((step) => step * power >= rough * 0.999) ?? 10) * power;
}

/** Round numbers from below the smallest to above the largest. */
function axis(values: number[], parts: number, zero: boolean) {
	let low = Math.min(...values);
	let high = Math.max(...values);
	// A line can leave zero out when everything is far from it. A bar can't.
	if (zero || (low >= 0 && low < high * 0.6)) low = Math.min(low, 0);
	if (zero || (high <= 0 && high > low * 0.6)) high = Math.max(high, 0);
	if (low === high) high = low + 1;
	const step = stepFor(high - low, parts);
	const from = Math.floor(low / step + 1e-9);
	const to = Math.ceil(high / step - 1e-9);
	return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)));
}
/** About this many of them, evenly picked, always with the last. */
const some = <T>(list: T[], most: number) => {
	const every = Math.ceil((list.length - 1) / Math.max(1, most - 1)) || 1;
	return list.filter((_, i) => (list.length - 1 - i) % every === 0);
};

const FONT = 13;
/** Roughly how wide some words are. Only for deciding what fits. */
const wide = (words: string, size = FONT) => words.length * size * 0.54;

export const NARROW = 460;

export function heightOf(chart: ChartData, width: number) {
	const { kind, labels, series } = chart;
	if (kind !== 'bars') return width < NARROW ? 260 : 320;
	const bars = series.length;
	return labels.length * (bars * (bars > 1 ? 18 : 20) + (above(chart, width) ? 40 : 16)) + (chart.limits.length > 0 ? 26 : 8);
}
/** On a phone, long names go above their bars. */
const above = ({ labels }: ChartData, width: number) => width < NARROW && Math.max(...labels.map((label) => wide(label))) > width * 0.3;

const color = (n: number) => `var(--chart-${n + 1})`;
const QUIET = 'var(--chart-quiet)';
const INK = 'var(--text)';
const SOFT = 'var(--muted)';
const PAPER = 'var(--surface)';

/** `tooltip` is only there in the browser. */
export function defineFor(chart: ChartData, tooltip?: ChartTooltipInput<any, any, any>) {
	const { kind, labels, at, series, values, unit, limits, highlight } = chart;
	const lone = series.length === 1;
	const colorOf = ({ s, i }: { s: number; i: number }) => (!highlight || (lone || kind === 'dots' ? labels[i] : series[s]) === highlight ? color(kind === 'dots' ? 0 : s) : QUIET);
	const grid = { stroke: 'var(--border)', strokeOpacity: 1, strokeWidth: 1 };
	const line = { stroke: 'var(--line)', strokeOpacity: 1, strokeWidth: 1 };
	const theme = { foreground: INK, muted: SOFT, grid: 'var(--border)', background: PAPER, palette: [0, 1, 2, 3].map(color) };
	const labelsLook = { fontSize: FONT - 1, opacity: 1 };
	const limitLook = { stroke: SOFT, strokeOpacity: 1, strokeWidth: 1.5, strokeDasharray: '6 4' };
	const rows: Row[] = series.flatMap((_, s) => labels.flatMap((label, i) => (values[s][i] === null ? [] : [{ i, s, x: at?.[i] ?? label, y: label, value: values[s][i] }])));
	const key = ({ i, s }: Row) => `${s}-${i}`;

	const drawing = defineChart(({ width, height }) => {
		const narrow = width < NARROW;
		const upright = axis([...rows.map(({ value }) => value), ...limits.map(({ at }) => at)], narrow ? 4 : 5, kind === 'area' || kind === 'columns');
		const up = (ticks: number[]) => ({
			scale: scaleLinear().domain([ticks[0], ticks.at(-1)!]),
			grid,
			axis: { line: false as const, ticks: { values: ticks, size: 0, padding: 8, format: (value: number) => tick(value, unit) }, tickLabels: labelsLook },
		});
		const marks: ChartMark<any, any, any, any, any>[] = [];

		/* ---------- Dots: two numbers for each name ---------- */
		if (kind === 'dots') {
			const across = axis(values[0] as number[], narrow ? 4 : 6, false);
			const ticks = axis(values[1] as number[], narrow ? 4 : 5, false);
			const dots = labels.map((label, i) => ({ i, s: 0, name: label, x: values[0][i]!, y: values[1][i]!, value: values[1][i]! }));
			const place = (value: number, all: number[]) => (value - all[0]) / (all.at(-1)! - all[0]);
			const inner = width - 70;
			// The names that fit without touching another name or dot, the highlighted one first.
			const taken: number[][] = dots.map((one) => [place(one.x, across) * inner - 6, (1 - place(one.y, ticks)) * (height - 60) - 6, 12, 12]);
			const hits = (a: number[], b: number[]) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
			const shown = dots
				.toSorted((a, b) => Number(b.name === highlight) - Number(a.name === highlight))
				.flatMap((one) => {
					const [x, y] = taken[one.i];
					const across = wide(one.name, FONT - 1);
					const left = x + 22 + across > inner;
					const box = [left ? x - 5 - across : x + 17, y - 1, across, 14];
					if (box[0] < 0 || taken.some((other, n) => n !== one.i && hits(box, other))) return [];
					taken.push(box);
					return [{ ...one, left }];
				});
			return {
				marks: [
					dot(dots.filter((one) => colorOf(one) === QUIET), { x: 'x', y: 'y', key: 'name', r: 5, fill: QUIET, stroke: PAPER, strokeWidth: 2 }),
					dot(dots.filter((one) => colorOf(one) !== QUIET), { x: 'x', y: 'y', key: 'name', r: 5, fill: color(0), stroke: PAPER, strokeWidth: 2 }),
					text(shown, { x: 'x', y: 'y', text: 'name', key: 'name', fontSize: FONT - 1, fill: ({ name }) => (name === highlight ? INK : SOFT), anchor: ({ left }) => (left ? 'end' : 'start'), dx: ({ left }) => (left ? -11 : 11) }),
				],
				scales: {
					x: { scale: scaleLinear().domain([across[0], across.at(-1)!]), grid, axis: { line, ticks: { values: across, size: 0, padding: 8, format: (value: number) => tick(value, '') }, tickLabels: labelsLook, label: { text: series[0], fontSize: FONT - 1, fontWeight: 400, fill: SOFT, opacity: 1 } } },
					y: { ...up(ticks), axis: { ...up(ticks).axis, label: { text: series[1], fontSize: FONT - 1, fontWeight: 400, fill: SOFT, opacity: 1 } } },
				},
				theme,
			};
		}

		/* ---------- Bars: names down the side, and the number at the end of each ---------- */
		if (kind === 'bars') {
			const over = above(chart, width);
			const reach = Math.max(...rows.map(({ value }) => value), ...limits.map(({ at }) => at), 0);
			const least = Math.min(...rows.map(({ value }) => value), 0);
			const room = Math.max(...rows.map(({ value }) => wide(say(value, unit)))) + 12;
			const inner = width - (over ? 8 : Math.max(...labels.map((label) => wide(label))) + 20);
			// Room for the numbers past the ends of the bars.
			const spread = (reach - least) / Math.max(0.3, 1 - (room * (least < 0 ? 2 : 1)) / inner);
			const extra = spread - (reach - least);
			const padding = over ? 0.5 : 0.22;
			const thick = lone ? 20 : 16;
			const each = height / labels.length;
			const middle = (n: number) => (over ? 9 : 0) + (n - (series.length - 1) / 2) * (thick + 2);
			for (const [s] of series.entries()) {
				const own = rows.filter((row) => row.s === s);
				marks.push(
					barX(own, { id: `bars-${s}`, x: 'value', y: 'y', key, z: 's', fill: colorOf, radius: { end: 3 }, maxThickness: thick, ...(lone ? {} : { layout: group({ scale: scaleBand<number>().domain(series.map((_, n) => n)).padding(0.06) }) }) }),
					text(own, { id: `ends-${s}`, x: 'value', y: 'y', key, text: ({ value }) => say(value, unit), fill: INK, fontSize: FONT, dx: ({ value }) => (value < 0 ? -7 : 7), dy: (lone ? 0 : middle(s) - (over ? 9 : 0)), anchor: ({ value }) => (value < 0 ? 'end' : 'start') }),
				);
			}
			if (over) marks.push(text(labels.map((label, i) => ({ i, y: label })), { id: 'names', x: () => least - (least < 0 ? extra / 2 : 0), y: 'y', text: 'y', key: 'y', anchor: 'start', dx: 5, fill: INK, fontSize: FONT, dy: -(series.length * (lone ? 20 : 18)) / 2 - 9 }));
			if (limits.length > 0) {
				marks.unshift(ruleX(limits, { x: 'at', ...limitLook }));
				marks.push(text(limits, { id: 'limits', x: 'at', y: () => labels.at(-1)!, text: ({ at, name }) => `${name}, ${say(at, unit)}`, fill: SOFT, fontSize: FONT - 1, dy: each / 2 + 12, anchor: ({ at }) => (at > reach * 0.6 ? 'end' : 'start'), dx: ({ at }) => (at > reach * 0.6 ? -4 : 4) }));
			}
			return {
				marks: [ruleX([0], { ...line }), ...marks],
				scales: {
					x: { scale: scaleLinear().domain([least - (least < 0 ? extra / 2 : 0), reach + (least < 0 ? extra / 2 : extra)]), axis: false as const },
					y: { scale: () => scaleBand<string>().domain(labels).padding(padding), axis: over ? (false as const) : { line: false as const, ticks: { size: 0, padding: 10 }, tickLabels: { fontSize: FONT, opacity: 1, thin: false } } },
				},
				margin: { top: over ? 14 : 2, bottom: limits.length > 0 ? 24 : 2, ...(over ? { left: 2 } : {}), right: 4 },
				theme,
			};
		}

		/* ---------- Columns, side by side or stacked ---------- */
		const ends = { tickLabels: { fontSize: FONT - 1, opacity: 1, thin: { minGap: 10, priority: 'ends' as const } } };
		if (kind === 'columns' || kind === 'stack') {
			const totals = labels.map((_, i) => values.reduce((sum, list) => sum + (list[i] ?? 0), 0));
			const ticks = kind === 'stack' ? axis([...totals, ...limits.map(({ at }) => at)], narrow ? 4 : 5, true) : upright;
			const few = lone && labels.length <= (narrow ? 6 : 10);
			const columns = rows.map((row) => ({ ...row, x: labels[row.i] }));
			marks.push(
				ruleY([0], { ...line }),
				barY(columns, {
					x: 'x', y: 'value', key, z: 's', fill: colorOf, radius: { end: 3 }, maxThickness: lone || kind === 'stack' ? 24 : 18,
					...(kind === 'stack' ? { layout: stack({ order: 'input' }), stroke: PAPER, strokeWidth: 2 } : lone ? {} : { layout: group({ scale: scaleBand<number>().domain(series.map((_, n) => n)).padding(0.08) }) }),
				}),
			);
			if (few) marks.push(text(columns, { id: 'caps', x: 'x', y: 'value', key, text: ({ value }) => say(value, unit), fill: INK, fontSize: FONT, dy: ({ value }) => (value < 0 ? 16 : -7), anchor: 'middle' }));
			limitsUp();
			return {
				marks,
				scales: { x: { scale: () => scaleBand<string>().domain(labels).padding(0.24), axis: { line: ticks[0] < 0 ? (false as const) : line, ticks: { size: 0, padding: 8 }, ...ends } }, y: few && limits.length === 0 ? { ...up(ticks), grid: false as const, axis: false as const } : up(ticks) },
				margin: { top: 20 },
				theme,
			};
		}

		/* ---------- Lines and areas ---------- */
		const across = at ?? labels.map((_, i) => i);
		const nameAt = (value: number) => labels[across.indexOf(value)] ?? tick(value, '');
		const longest = Math.max(...labels.map((label) => wide(label, FONT - 1))) + 18;
		const bottom = at && !chart.dates ? axis(at, narrow ? 4 : 7, false).filter((value) => value >= at[0] && value <= at.at(-1)!) : some(across, Math.floor((width - 60) / longest));
		// With a missing value the line stops, and starts again after it.
		const pieces = series.flatMap((_, s) => {
			const runs: (Row & { x: number })[][] = [[]];
			for (const [i, value] of values[s].entries()) {
				if (value === null) runs.push([]);
				else runs.at(-1)!.push({ i, s, x: across[i], y: labels[i], value });
			}
			return runs.filter((run) => run.length > 0).map((run, n) => ({ s, n, run }));
		});
		const drawn = highlight && !lone ? pieces.toSorted((a, b) => Number(series[a.s] === highlight) - Number(series[b.s] === highlight)) : pieces;
		const paint = (s: number) => (lone ? color(0) : colorOf({ s, i: 0 }));
		limitsUp();
		if (chart.marks.length > 0) marks.push(ruleX(chart.marks, { x: 'at', stroke: 'var(--accent-ink)', strokeOpacity: 1, strokeWidth: 1, strokeDasharray: '2 3' }));
		if (tooltip) marks.push(crosshair({ x: { stroke: 'var(--link)', strokeOpacity: 0.7, strokeWidth: 1 }, y: false }));
		if (kind === 'area') for (const { s, n, run } of drawn) marks.push(areaY(run, { id: `area-${s}-${n}`, x: 'x', y: 'value', key, fill: paint(s), fillOpacity: lone ? 0.13 : 0.09 }));
		for (const { s, n, run } of drawn) {
			marks.push(lineY(run, { id: `line-${s}-${n}`, x: 'x', y: 'value', key, z: 's', stroke: paint(s), strokeWidth: 2, lineCap: 'round', lineJoin: 'round' }));
			// A value on its own has no line to stand on.
			if (run.length === 1) marks.push(dot(run, { id: `alone-${s}-${n}`, x: 'x', y: 'value', key, r: 3.5, fill: paint(s) }));
		}
		const last = drawn.filter(({ s, n }) => !pieces.some((other) => other.s === s && other.n > n)).map(({ run }) => run.at(-1)!);
		for (const end of last) marks.push(dot([end], { id: `end-${end.s}`, x: 'x', y: 'value', key, r: 4.5, fill: paint(end.s), stroke: PAPER, strokeWidth: 2 }));
		if (chart.named) marks.push(text(last, { id: 'names', x: 'x', y: 'value', key, anchor: 'start', text: ({ s }) => series[s], fill: ({ s }) => (highlight && series[s] !== highlight ? SOFT : INK), fontSize: FONT, dx: 10 }));
		else if (lone) marks.push(text(last, { id: 'names', x: 'x', y: 'value', key, anchor: 'start', text: ({ value }) => say(value, unit), fill: INK, fontSize: FONT, dx: 10 }));
		if (chart.marks.length > 0) {
			const middle = (across[0] + across.at(-1)!) / 2;
			marks.push(text(chart.marks, { id: 'marks', x: 'at', y: () => upright.at(-1)!, text: 'name', fill: 'var(--accent-ink)', fontSize: FONT - 1, dy: -8, dx: 0, anchor: ({ at }) => (at > middle ? 'end' : 'start') }));
		}
		return {
			marks,
			scales: {
				x: { scale: scaleLinear().domain([across[0], across.at(-1)!]), axis: { line, ticks: { values: bottom, size: 5, line, padding: 6, format: nameAt }, ...ends } },
				y: up(upright),
			},
			margin: { top: chart.marks.length > 0 ? 26 : 12 },
			theme,
		};

		/** The lines across, each with its name and number. */
		function limitsUp() {
			if (limits.length === 0) return;
			const along = kind === 'line' || kind === 'area';
			const end = labels.length - 1;
			// The name goes at the end where the drawing leaves more room.
			const free = (from: number, to: number, limit: number) => Math.min(...rows.filter(({ i }) => i >= from && i <= to).map(({ value }) => (along ? Math.abs(value - limit) : limit - value)));
			const names = limits.map((limit) => {
				const right = along && free(Math.floor(end * 0.6), end, limit.at) > free(0, Math.ceil(end * 0.4), limit.at);
				return { ...limit, right, x: along ? (at ?? labels.map((_, i) => i))[right ? end : 0] : labels[0] };
			});
			const half = along ? 4 : -((width - 60) / labels.length) * 0.45;
			marks.push(ruleY(limits, { y: 'at', ...limitLook }), text(names, { id: 'limits', x: 'x', y: 'at', text: ({ at, name }) => `${name}, ${say(at, unit)}`, fill: SOFT, fontSize: FONT - 1, dy: -10, dx: ({ right }) => (right ? -4 : half), anchor: ({ right }) => (right ? 'end' : 'start') }));
		}
	});
	if (!tooltip) return drawing;
	const along = kind === 'line' || kind === 'area';
	return defineChart(drawing as never, {
		focus: kind === 'dots' ? 'nearest' : kind === 'bars' ? 'group-y' : 'group-x',
		// Anywhere on a line chart is near something. Beside a dot, you have to be close.
		maxFocusDistance: along ? Number.POSITIVE_INFINITY : kind === 'dots' ? 48 : 400,
		focusRing: along || kind === 'dots',
		tooltip,
	});
}
