import { Mistake, settings } from './frame';

/**
 * A chart, written as a small table.
 *
 * ```chart title="How long a build takes" unit="s"
 * Month | Before | After
 * Jan 2026 | 41 | 12
 * Feb 2026 | 44 | 12
 *
 * = 30 | Our limit
 * @ Feb 2026 | Caching
 * ```
 *
 * The first line names the columns. `=` draws a line across at a value, and `@` marks a place along the
 * bottom. Dates and numbers down the side make a line chart. Names make bars.
 */

export const KINDS = ['line', 'area', 'bars', 'columns', 'stack', 'dots'] as const;
export type Kind = (typeof KINDS)[number];

export interface ChartData {
	kind: Kind;
	title: string;
	/** The first column: its name, its words, and where they stand when they're dates or numbers. */
	head: string;
	labels: string[];
	at: number[] | null;
	/** True when `at` holds dates, so only the ones that were written get a tick. */
	dates: boolean;
	/** One name and one list of values for each series. A missing value is null. */
	series: string[];
	values: (number | null)[][];
	unit: string;
	limits: { at: number; name: string }[];
	marks: { at: number; name: string }[];
	/** The one the chart is about. The others step back. */
	highlight: string;
	/** The lines end far enough apart to carry their own names. */
	named: boolean;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** 2026, 2026-03, 2026-03-14, Mar 2026 or 14 Mar 2026. */
function dateOf(text: string) {
	const [, y, m, d] = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(text) ?? [];
	if (y) {
		if (!m && (Number(y) < 1000 || Number(y) > 2200)) return;
		if (Number(m ?? 1) > 12 || Number(d ?? 1) > 31) return;
		return Date.UTC(Number(y), Number(m ?? 1) - 1, Number(d ?? 1));
	}
	const [, day, name, year] = /^(?:(\d{1,2}) )?([A-Za-z]{3,9})\.? (\d{4})$/.exec(text) ?? [];
	const month = MONTHS.indexOf((name ?? '').slice(0, 3).toLowerCase());
	return month < 0 ? undefined : Date.UTC(Number(year), month, Number(day ?? 1));
}

/** 1,200 and 12% and $5 are numbers. An empty place, or a dash, is a missing one. */
function numberOf(text: string, unit: string) {
	const bare = text.replace(unit, '').replace(/[,\s]/g, '').replace('−', '-');
	if (bare === '' || /^[-–—]$/.test(bare)) return null;
	const value = Number(bare.replace(/^([-+]?)[$€£₨]|%$/g, '$1'));
	return Number.isFinite(value) ? value : undefined;
}

export function readChart(source: string, meta: string | null | undefined): ChartData {
	const given = settings(meta);
	const { title = '', unit = '', highlight = '' } = given;
	if (!title) throw new Mistake('It has no title. Start it with ```chart title="What it shows".');
	const known = ['title', 'unit', 'type', 'highlight', 'note'];
	const odd = Object.keys(given).find((name) => !known.includes(name));
	if (odd) throw new Mistake(`“${odd}” isn’t a setting. There’s ${known.join(', ')}.`);
	const type = given.type as Kind | undefined;
	if (type && !KINDS.includes(type)) throw new Mistake(`“${type}” isn’t a type of chart. There’s ${KINDS.join(', ')}.`);

	const table: { cells: string[]; line: number }[] = [];
	const lines: { sign: string; cells: string[]; line: number }[] = [];
	for (const [i, written] of source.split('\n').entries()) {
		const text = written.trim();
		if (!text) continue;
		const [, sign, rest] = /^([=@])\s+(.*)$/.exec(text) ?? [];
		const cells = (rest ?? text).split('|').map((cell) => cell.trim());
		if (sign) lines.push({ sign, cells, line: i + 1 });
		else table.push({ cells, line: i + 1 });
	}
	const [top, ...rows] = table;
	if (!top || top.cells.length < 2) throw new Mistake('The first line has to name the columns, with a | between them: “Month | Readers”.');
	if (rows.length < 2) throw new Mistake('It needs at least two rows. For one number, a sentence is better.');
	const [head, ...series] = top.cells;
	const nameless = series.findIndex((name) => !name);
	if (nameless >= 0) throw new Mistake(`Column ${nameless + 2} has no name on line ${top.line}.`);
	for (const { cells, line } of rows) if (cells.length !== top.cells.length) throw new Mistake(`Line ${line} has ${cells.length} parts, and the first line has ${top.cells.length}.`);
	const labels = rows.map(({ cells }) => cells[0]);
	const values = series.map((name, n) =>
		rows.map(({ cells, line }) => {
			const value = numberOf(cells[n + 1], unit);
			if (value === undefined) throw new Mistake(`“${cells[n + 1]}”, under ${name} on line ${line}, isn’t a number.${unit ? '' : ' If it ends in a unit, leave that out and add unit="…" at the top.'}`);
			return value;
		}),
	);

	const dates = labels.map(dateOf);
	const plain = labels.map((label) => numberOf(label, ''));
	const isDates = dates.every((date) => date !== undefined);
	const ordered = (isDates ? dates : plain.every((value) => typeof value === 'number') ? plain : null) as number[] | null;
	const kind = type ?? (ordered ? 'line' : 'bars');
	const along = kind === 'line' || kind === 'area';
	if (kind === 'dots') {
		if (series.length !== 2) throw new Mistake('Dots need three columns: a name, how far across, and how far up.');
		if (values.flat().includes(null)) throw new Mistake('Every dot needs both its numbers.');
	} else {
		if (series.length > 4) throw new Mistake(`It has ${series.length} series, and past four they’re hard to tell apart. Split it into two charts, or leave some out.`);
		const twice = labels.find((label, i) => labels.indexOf(label) !== i);
		if (twice) throw new Mistake(`“${twice}” is there twice.`);
	}
	if (along && ordered?.some((value, i) => i > 0 && value <= ordered[i - 1])) throw new Mistake('The rows have to go forward, from the earliest or smallest to the last.');
	if (kind === 'stack' && values.flat().some((value) => (value ?? 0) < 0)) throw new Mistake('A stack can’t have numbers below zero. Try type=columns.');
	const names = kind === 'dots' || series.length === 1 ? labels : series;
	if (highlight && !names.includes(highlight)) throw new Mistake(`There’s no “${highlight}” to highlight. There’s ${names.join(', ')}.`);

	const limits: ChartData['limits'] = [];
	const marks: ChartData['marks'] = [];
	for (const { sign, cells, line } of lines) {
		const [place, name] = cells;
		if (!name) throw new Mistake(`Line ${line} needs a name after the place: “${sign} ${place} | What it is”.`);
		if (sign === '=') {
			const at = numberOf(place, unit);
			if (typeof at !== 'number') throw new Mistake(`“${place}”, on line ${line}, isn’t a number.`);
			limits.push({ at, name });
		} else {
			if (!along) throw new Mistake(`“@”, on line ${line}, only works on line and area charts.`);
			const at = ordered ? (isDates ? dateOf(place) : numberOf(place, '')) : labels.indexOf(place);
			const [from, to] = ordered ? [ordered[0], ordered.at(-1)!] : [0, labels.length - 1];
			if (typeof at !== 'number' || at < from || at > to) throw new Mistake(`“${place}”, on line ${line}, isn’t on the chart.`);
			marks.push({ at, name });
		}
	}
	if (limits.length > 0 && kind === 'dots') throw new Mistake('“=” doesn’t work with dots.');

	const all = values.flat().filter((value) => value !== null);
	const range = Math.max(...all, 0) - Math.min(...all, 0) || 1;
	const ends = values.map((list) => list.at(-1)).filter((value) => typeof value === 'number').toSorted((a, b) => a - b);
	const named = kind === 'line' && series.length > 1 && ends.length === series.length && ends.every((end, i) => i === 0 || (end - ends[i - 1]) / range > 0.09) && Math.max(...series.map(({ length }) => length)) <= 14;
	return { kind, title, head, labels, at: ordered, dates: isDates, series, values, unit, limits, marks, highlight, named };
}
