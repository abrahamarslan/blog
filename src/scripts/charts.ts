// Charts: the drawing or its numbers, and the code that makes one answer the mouse, once it's near.
// The drawing is already on the page and reads as finished without this.
import { CHARTS } from '../consts';
import type { ChartData } from '../lib/chart-read';
import { copy, report } from './copy';
import { look, slides } from './framed';

/** With tabs between, so it lands in a spreadsheet's cells as plain numbers. */
const sheet = ({ head, labels, series, values }: ChartData) =>
	[[head, ...series], ...labels.map((label, i) => [label, ...values.map((list) => list[i] ?? '')])].map((row) => row.join('\t')).join('\n');

const charts = [...document.querySelectorAll<HTMLElement>('.bp-chart')];
for (const chart of charts) {
	look(chart, ['chart', 'table'], () => slides(chart.querySelector('.scroll')!, chart.querySelector('figcaption b')!.textContent!));
	const button = chart.querySelector<HTMLElement>('.copies')!;
	button.addEventListener('click', async () => report(button, await copy(sheet(JSON.parse(chart.dataset.chart!)))));
}

if (CHARTS.live) {
	const near = new IntersectionObserver(
		(seen) => {
			for (const { isIntersecting, target } of seen) {
				if (!isIntersecting) continue;
				near.unobserve(target);
				// If it can't load, the drawing stays.
				import('./chart-live').then(({ enliven }) => enliven(target as HTMLElement)).catch(() => {});
			}
		},
		{ rootMargin: '400px 0px' },
	);
	const watch = () => charts.forEach((chart) => near.observe(chart));
	if (document.readyState === 'complete') watch();
	else addEventListener('load', watch, { once: true });
}
