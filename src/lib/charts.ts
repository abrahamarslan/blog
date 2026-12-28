import { createChartRuntime } from '@tanstack/charts/runtime';
import { renderChartSvg } from '@tanstack/charts/svg';
import { defineMdastPlugin } from 'satteri';
import { asIs } from './as-is';
import { defineFor, heightOf, say } from './chart-define';
import { type ChartData, readChart } from './chart-read';
import { buttons, escape, idFor, mistake, number, settings, titleOf, words } from './frame';

/** Charts in posts. chart-read.ts has how to write one. They're drawn here, at the two sizes the page can start with. */

/** As wide as a chart is in a post, and on a phone. */
const SIZES = { wide: 590, phone: 330 };

/** What someone who can't see it hears first. The table has the rest. */
function sentence({ kind, head, labels, series, values, unit }: ChartData) {
	if (kind === 'dots') return `Dots for ${labels.length} of ${head}, by ${series.join(' and ')}.`;
	const what = { line: 'Line chart', area: 'Area chart', bars: 'Bar chart', columns: 'Column chart', stack: 'Stacked columns' }[kind];
	const parts = series.slice(0, 4).map((name, s) => {
		const known = values[s].flatMap((value, i) => (value === null ? [] : [{ value, label: labels[i] }]));
		if (known.length === 0) return `${name} has no numbers`;
		const [low, high] = [known.reduce((a, b) => (b.value < a.value ? b : a)), known.reduce((a, b) => (b.value > a.value ? b : a))];
		if (kind === 'line' || kind === 'area') return `${name} goes from ${say(known[0].value, unit)} in ${known[0].label} to ${say(known.at(-1)!.value, unit)} in ${known.at(-1)!.label}, and is highest in ${high.label}, at ${say(high.value, unit)}`;
		return `${name} is highest for ${high.label}, at ${say(high.value, unit)}, and lowest for ${low.label}, at ${say(low.value, unit)}`;
	});
	return `${what}. ${parts.join('. ')}.`;
}

function draw(chart: ChartData, note: string, id: string) {
	const { title, head, labels, series, values, unit, kind, highlight } = chart;
	const about = sentence(chart);
	const svg = (look: keyof typeof SIZES) => {
		const runtime = createChartRuntime();
		const width = SIZES[look];
		const scene = runtime.render(defineFor(chart) as never, { width, height: heightOf(chart, width) });
		const drawn = renderChartSvg(scene, { ariaLabel: title, ariaDescription: about, tabIndex: -1, idPrefix: `${id}-${look}` });
		runtime.destroy();
		return `<div class="${look}"${look === 'phone' ? ' data-again' : ''}>${drawn}</div>`;
	};
	const legend =
		series.length > 1 && kind !== 'dots' && !chart.named
			? `<ul class="legend" aria-hidden="true">${series.map((name, s) => `<li${highlight && name !== highlight ? ' class="quiet"' : ''} style="--c:var(--chart-${s + 1})"><i class="${kind === 'line' || kind === 'area' ? 'stroke' : 'block'}"></i>${escape(name)}</li>`).join('')}</ul>`
			: '';
	const cell = (value: number | null, s: number) => `<td>${value === null ? '<span aria-label="Not known">–</span>' : escape(say(value, kind === 'dots' ? '' : unit))}</td>`;
	const table =
		`<table><thead><tr><th scope="col">${words(head)}</th>${series.map((name) => `<th scope="col">${words(name)}</th>`).join('')}</tr></thead>` +
		`<tbody>${labels.map((label, i) => `<tr><th scope="row" dir="auto">${words(label)}</th>${values.map((list, s) => cell(list[i], s)).join('')}</tr>`).join('')}</tbody></table>`;
	const also = [...chart.limits.map(({ at, name }) => `${name}: ${say(at, unit)}`), ...chart.marks.map(({ at, name }) => `${name}: ${labels[(chart.at ?? labels.map((_, i) => i)).indexOf(at)] ?? ''}`)].map((one) => one.replace(/: $/, ''));
	return (
		`<figure class="bp-frame bp-chart" id="${id}" data-chart="${escape(JSON.stringify(chart))}"><figcaption>${number(id)}<b dir="auto">${words(title)}</b><span class="acts">${buttons({ chart: 'Chart', table: 'Table' })}<button class="bp-action copies" type="button">Copy</button></span></figcaption>` +
		`<div class="picture">${legend}<div class="drawn">${svg('wide')}${svg('phone')}</div></div>` +
		`<div class="numbers" data-again><div class="scroll">${table}${also.length > 0 ? `<p class="also">${also.map(escape).join('. ')}.</p>` : ''}</div></div>` +
		(note ? `<p class="note" dir="auto">${words(note)}</p>` : '') +
		'</figure>'
	);
}

export const chartPlugin = defineMdastPlugin({
	name: 'charts',
	code(node, ctx) {
		if (node.lang !== 'chart') return;
		const title = titleOf(node.meta);
		try {
			return asIs(draw(readChart(node.value, node.meta), settings(node.meta).note ?? '', idFor(ctx.data, 'chart', title)));
		} catch (error) {
			return asIs(mistake(error, 'chart', title));
		}
	},
});
