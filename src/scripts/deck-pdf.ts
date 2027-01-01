// Draws the pages of a PDF, with pdf.js. It's big, so it only comes when someone uses a PDF.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = worker;
/** For scans, and for documents that didn't bring their own fonts. Each is only fetched when one needs it. */
const files = import.meta.glob<string>(['/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms}*.{wasm,js}', '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}'], { eager: true, query: '?url&no-inline', import: 'default' });
class Files {
	async fetch({ filename }: { filename: string }) {
		const url = Object.entries(files).find(([path]) => path.endsWith(`/${filename}`))?.[1];
		if (!url) throw new Error(`No ${filename}`);
		const answer = await fetch(url);
		if (!answer.ok) throw new Error(`No ${filename}`);
		return new Uint8Array(await answer.arrayBuffer());
	}
}

export async function openPdf(url: string, boxes: HTMLElement[]) {
	const pdf = await pdfjs.getDocument({ url, BinaryDataFactory: Files, useWorkerFetch: false, verbosity: 0 }).promise;
	let turned = 0;
	const shown = new Map<HTMLElement, { width: number; turned: number }>();

	const paint = async (box: HTMLElement) => {
		const n = boxes.indexOf(box) + 1;
		const width = box.clientWidth;
		const was = shown.get(box);
		// Smaller than it was is fine as it is.
		if (width === 0 || n < 1 || (was && was.turned === turned && was.width >= width * 0.95)) return;
		shown.set(box, { width, turned });
		try {
			const page = await pdf.getPage(n);
			const rotation = (page.rotate + turned) % 360;
			const scale = width / page.getViewport({ scale: 1, rotation }).width;
			const viewport = page.getViewport({ scale, rotation });
			// A phone runs out of room for a canvas above this.
			const sharp = Math.min(devicePixelRatio || 1, 2.5, 4096 / Math.max(viewport.width, viewport.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(viewport.width * sharp);
			canvas.height = Math.round(viewport.height * sharp);
			canvas.setAttribute('role', 'img');
			canvas.setAttribute('aria-label', `Page ${n}`);
			await page.render({ canvas, viewport: page.getViewport({ scale: scale * sharp, rotation }) }).promise;
			if (shown.get(box)?.width !== width || shown.get(box)?.turned !== turned) return;
			box.querySelector(':scope > :is(canvas, img, .problem)')?.remove();
			box.querySelector('.words')?.remove();
			box.prepend(canvas);
			// The words, laid over the picture, so they can be selected and found.
			const words = document.createElement('div');
			words.className = 'words';
			words.style.setProperty('--total-scale-factor', String(scale));
			await new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: words, viewport }).render();
			canvas.after(words);
			box.dispatchEvent(new Event('drawnpage', { bubbles: true }));
		} catch {
			shown.delete(box);
			if (box.querySelector('canvas, img, .problem')) return;
			const problem = document.createElement('p');
			problem.className = 'problem';
			problem.textContent = 'This page couldn’t be drawn.';
			box.prepend(problem);
		}
	};
	// The pages in view, and the ones beside them.
	const visible = new Set<HTMLElement>();
	const watch = new IntersectionObserver(
		(entries) => {
			for (const { target, isIntersecting } of entries) {
				if (!isIntersecting) visible.delete(target as HTMLElement);
				else {
					visible.add(target as HTMLElement);
					void paint(target as HTMLElement);
				}
			}
		},
		{ root: boxes[0].closest('.stage'), rootMargin: '100%' },
	);
	for (const box of boxes) watch.observe(box);
	let soon = 0;
	const again = () => {
		clearTimeout(soon);
		soon = window.setTimeout(() => visible.forEach((box) => void paint(box)), 120);
	};
	new ResizeObserver(again).observe(boxes[0].closest('.stage')!);

	let texts: Promise<string[]> | undefined;
	return {
		again,
		turn() {
			turned = (turned + 90) % 360;
			for (const box of boxes) {
				const page = box.closest('li')!;
				page.style.setProperty('--r', String(1 / Number(page.style.getPropertyValue('--r'))));
				box.querySelector('.words')?.remove();
				box.querySelector('.ink')!.toggleAttribute('data-turned', turned > 0);
			}
			again();
		},
		texts: () =>
			(texts ??= Promise.all(
				boxes.map(async (_, i) => {
					const { items } = await (await pdf.getPage(i + 1)).getTextContent();
					return items.map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : '')).join('').toLowerCase();
				}),
			)),
	};
}
