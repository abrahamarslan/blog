// Puts the live chart in the place of the drawn one: it follows the page's width, and shows its numbers
// to a mouse, a finger or the arrow keys. Loaded by charts.ts.
import { mountChart } from '@tanstack/charts/dom';
import { tooltip } from '@tanstack/charts/tooltip';
import { NARROW, type Row, defineFor, heightOf, say } from '../lib/chart-define';
import type { ChartData } from '../lib/chart-read';

export function enliven(figure: HTMLElement) {
	const chart: ChartData = JSON.parse(figure.dataset.chart!);
	const { kind, series, labels, values, unit, title, limits } = chart;
	const drawn = figure.querySelector<HTMLElement>('.drawn')!;
	const place = document.createElement('div');
	place.className = 'live';
	const color = (s: number) => (chart.highlight && series.length > 1 && series[s] !== chart.highlight ? 'var(--chart-quiet)' : `var(--chart-${s + 1})`);
	const definition = defineFor(chart, {
		use: tooltip,
		motion: false,
		placement: kind === 'bars' ? ['bottom', 'top'] : ['right', 'left', 'top', 'bottom'],
		anchor: 'point',
		offset: 14,
		content: (points) => {
			const { i } = points[0].datum as Row;
			// Every series at that place, whichever one the mouse is on.
			const rows = series.map((name, s) => {
				const value = values[s][i];
				return { label: name, value: value === null ? 'Not known' : say(value, kind === 'dots' ? '' : unit), color: kind === 'dots' || series.length === 1 ? undefined : color(s) };
			});
			const total = kind === 'stack' && series.length > 1 ? [{ label: 'Total', value: say(values.reduce((sum, list) => sum + (list[i] ?? 0), 0), unit) }] : [];
			return { title: labels[i], rows: [...rows, ...total, ...limits.map(({ at, name }) => ({ label: name, value: say(at, unit) }))] };
		},
	});
	const options = (width: number) => ({
		definition,
		height: heightOf(chart, width),
		initialWidth: width,
		ariaLabel: title,
		ariaDescription: drawn.querySelector('desc')?.textContent ?? undefined,
	});
	// Built out of sight, then swapped in one go. A chart that's hidden behind its table waits.
	let host: ReturnType<typeof mountChart> | undefined;
	let narrow: boolean | undefined;
	const fit = () => {
		const width = drawn.clientWidth;
		if (width < 1) return;
		if (!host) {
			drawn.append(place);
			host = mountChart(place, options(width) as never);
			figure.dataset.live = '';
		} else if (narrow !== width < NARROW) host.update(options(width) as never);
		narrow = width < NARROW;
	};
	new ResizeObserver(() => requestAnimationFrame(fit)).observe(drawn);
}
