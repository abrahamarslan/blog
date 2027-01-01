/** What a PDF looks like before anyone opens it: the shape of each page, its contents, and a picture of the
    first page. It's read while the site is built, so a reader gets a page that's already there, and the PDF
    reader itself only comes when they use it. */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

/** Where PDFs are kept, under public/. */
export const PDF_FOLDERS = ['talks', 'papers'];
const MOST = 400;
const parts = dirname(createRequire(join(process.cwd(), 'package.json')).resolve('pdfjs-dist/package.json'));

const open = (file: string) =>
	getDocument({ data: new Uint8Array(readFileSync(`public${file}`)), verbosity: 0, standardFontDataUrl: `${parts}/standard_fonts/`, wasmUrl: `${parts}/wasm/`, cMapUrl: `${parts}/cmaps/` });

export interface PdfPages {
	/** Width over height. */
	shapes: number[];
	/** What each page is called: the heading it's under, or its number. */
	names: string[];
	title?: string;
}
const known = new Map<string, Promise<PdfPages>>();

/** `file` starts at the top of the site: /talks/offline.pdf */
export function readPdf(file: string, page: string) {
	if (!PDF_FOLDERS.some((folder) => file.startsWith(`/${folder}/`))) throw new Error(`${page} shows ${file}, but a PDF has to be in public/talks/ or public/papers/.`);
	if (!existsSync(`public${file}`)) throw new Error(`${page} shows ${file}, but there's no public${file}.`);
	// The dev server reads it again, because it changes.
	if (import.meta.env.DEV) known.delete(file);
	let pages = known.get(file);
	if (!pages) known.set(file, (pages = read(file, page)));
	return pages;
}
async function read(file: string, page: string): Promise<PdfPages> {
	const task = open(file);
	try {
		const pdf = await task.promise;
		if (pdf.numPages > MOST) throw new Error(`it has ${pdf.numPages} pages, and ${MOST} is the most`);
		const shapes: number[] = [];
		for (let n = 1; n <= pdf.numPages; n++) {
			const { width, height } = (await pdf.getPage(n)).getViewport({ scale: 1 });
			shapes.push(width / height);
		}
		const names = shapes.map((_, i) => `Page ${i + 1}`);
		const heads: { n: number; name: string }[] = [];
		for (const { title, dest } of (await pdf.getOutline()) ?? []) {
			const to = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
			if (to?.[0] && typeof to[0] === 'object') heads.push({ name: title, n: await pdf.getPageIndex(to[0]) });
		}
		for (const { n, name } of heads.sort((a, b) => a.n - b.n)) names.fill(name, n);
		const info = (await pdf.getMetadata()).info as { Title?: string };
		return { shapes, names, title: info.Title?.trim() || undefined };
	} catch (error) {
		const why = (error as Error).name === 'PasswordException' ? 'it has a password, so nobody could open it' : (error as Error).message;
		throw new Error(`${page} shows public${file}, but ${why}.`);
	} finally {
		await task.destroy();
	}
}

/** The first page, as a picture 1,240 wide. */
export async function drawCover(file: string) {
	const { createCanvas } = await import('@napi-rs/canvas');
	const task = open(file);
	try {
		const page = await (await task.promise).getPage(1);
		const viewport = page.getViewport({ scale: 1240 / page.getViewport({ scale: 1 }).width });
		const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
		await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
		return await sharp(canvas.toBuffer('image/png')).webp({ quality: 82 }).toBuffer();
	} finally {
		await task.destroy();
	}
}
export const coverPath = (file: string) => `/covers${file.replace(/\.pdf$/i, '')}.webp`;
