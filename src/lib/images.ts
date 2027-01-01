import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { type CollectionEntry, getCollection } from 'astro:content';
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import exifr from 'exifr';
import sharp from 'sharp';
import { bookPath, getBooks, hasPage, inline } from './books';
import { getPapers, paperPath } from './papers';
import { getTalks, talkPath } from './talks';
import type { Kind, Mark, Picture } from './picture';
import { getPosts } from './posts';

type Entry = CollectionEntry<'images'>;

/** The widest file anyone downloads. Zoomed in, that's plenty, and it's a fraction of the camera's own. */
const WIDEST = 2560;
const TALLEST_THUMB = 640;

/** The colors of a picture: the average, and up to five that are far apart. */
async function colorsOf(file: string) {
	const { data, info } = await sharp(file).rotate().resize(160, 160, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().toColorspace('srgb').raw().toBuffer({ resolveWithObject: true });
	const bins = new Map<number, number[]>();
	for (let i = 0; i < data.length; i += info.channels) {
		if (data[i + 3] < 128) continue;
		const key = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5);
		const bin = bins.get(key) ?? [0, 0, 0, 0];
		for (const c of [0, 1, 2]) bin[c] += data[i + c];
		bin[3]++;
		bins.set(key, bin);
	}
	const all = [...bins.values()].map(([r, g, b, n]) => ({ color: [r / n, g / n, b / n], n }));
	const hex = (color: number[]) => `#${color.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
	const count = all.reduce((sum, { n }) => sum + n, 0) || 1;
	const average = [0, 1, 2].map((c) => all.reduce((sum, { color, n }) => sum + color[c] * n, 0) / count);
	const chosen: number[][] = [];
	while (chosen.length < 5) {
		let best: number[] | undefined;
		let top = 0;
		for (const { color, n } of all) {
			const far = chosen.length > 0 ? Math.min(...chosen.map((other) => Math.hypot(...other.map((c, i) => c - color[i])))) : 100;
			const score = Math.sqrt(n) * Math.max(0, far - 34);
			if (score > top) [top, best] = [score, color];
		}
		if (!best) break;
		chosen.push(best);
	}
	return { color: hex(average), palette: chosen.map(hex) };
}

const initials = (name: string) =>
	name
		.split(/\s+/)
		.map((word) => [...word][0])
		.slice(0, 2)
		.join('')
		.toUpperCase();

const done = new Map<string, Promise<unknown>>();
/** The same work isn't done twice, for as long as the picture stays the same. */
const once = <T>(key: string, work: () => Promise<T>) => {
	if (!done.has(key)) done.set(key, work());
	return done.get(key) as Promise<T>;
};

const resize = async (image: ImageMetadata, width: number) => (image.format === 'svg' ? image.src : (await getImage({ src: image, width, format: 'webp', quality: 82, layout: 'none' })).src);

/** Which pages show a picture, from every ![[name]] in their text. */
export async function getUses() {
	const uses = new Map<string, Picture['used']>();
	const pages = [
		...(await getPosts()).map(({ id, data, body }) => ({ href: `/blog/${id}/`, title: data.title, kind: 'Post', body })),
		...(await getPapers()).map((paper) => ({ href: paperPath(paper), title: paper.data.title, kind: 'Paper', body: paper.body })),
		...(await getTalks()).map((talk) => ({ href: talkPath(talk), title: talk.data.title, kind: 'Talk', body: talk.body })),
		...(await getBooks()).filter(hasPage).map((book) => ({ href: bookPath(book), title: book.data.title, kind: 'Book', body: book.body })),
	];
	for (const { body = '', ...page } of pages) {
		const words = body.replace(/(`{3,}|~{3,})[\s\S]*?\1|`[^`\n]*`/g, '');
		for (const name of new Set([...words.matchAll(/!\[\[\s*([^\]|]+?)\s*(?:\|[^\]]*)?\]\]/g)].map(([, name]) => name))) {
			uses.set(name, [...(uses.get(name) ?? []), page]);
		}
	}
	return uses;
}

/** A picture's hashtags: the ones in its settings, then the ones in its words. */
function tagsOf({ data }: Entry) {
	const typed: string[] = [];
	for (const text of [data.caption, ...data.marks.map(({ text }) => text)]) if (text) inline(text, (slug) => typed.push(slug));
	return [...new Set([...data.tags, ...typed])];
}

async function toPicture(entry: Entry, used: Picture['used']): Promise<Picture> {
	const { data, id } = entry;
	const { image, taken, at, exact, camera } = data;
	const w = image.format === 'svg' ? Math.max(image.width, 1200) : Math.min(image.width, WIDEST);
	const h = Math.round((w * image.height) / image.width);
	const thumb = Math.min(image.width, 1600, Math.round((TALLEST_THUMB * image.width) / image.height));
	if (data.before && Math.abs(data.before.width / data.before.height - image.width / image.height) > 0.02) {
		throw new Error(`${id}: the picture under \`before\` has a different shape, so the two can't be compared.`);
	}

	// YAML takes a space and a # for the start of a comment, and drops the rest without a word.
	const [, settings = ''] = (await readFile(entry.filePath!, 'utf8')).split(/^---\s*$/m);
	const lost = settings.match(/^[\s-]*(caption|title|alt|text|place):\s+(?!['"|>#])[^\n]*?\s#\p{L}[^\n]*/mu);
	if (lost) throw new Error(`${id}: put quotes around the ${lost[1]}. Without them, everything after the # is lost.`);

	const [date, time] = (taken ?? '').split('T');
	const [, hours, minutes, zone] = time?.match(/^(\d\d):(\d\d)(?::\d\d)?(.*)$/) ?? [];
	const place = at && ((exact ? at : at.map((n) => Math.round(n * 100) / 100)) as [number, number]);
	const midnight = zone ? Date.parse(`${date}T00:00:00${zone}`) : NaN;

	let number = 0;
	const marks = data.marks.map(({ who, title, text, x, y, w, h, url }): Mark => {
		const sign = who ? initials(who) : String(++number);
		return { x, y, w, h, url, who: Boolean(who), name: who ?? title ?? `Note ${sign}`, sign, text: text && inline(text) };
	});
	const file = resolve(dirname(entry.filePath!), data.file);
	const { color, palette } = await once(`${file} ${(await stat(file)).mtimeMs}`, async () => {
		// Resized pictures lose this, but the file itself is in a public repository.
		if (/\.(jpe?g|png|webp|avif|tiff?)$/i.test(file) && (await exifr.gps(file).catch(() => undefined))) {
			throw new Error(`${id}: this photo has the exact place it was taken stored inside it. Add it with \`npm run picture\`, which takes that out.`);
		}
		return colorsOf(file);
	});

	return {
		slug: id,
		title: data.title,
		alt: data.alt,
		kind: data.kind as Kind,
		set: data.set,
		tags: tagsOf(entry),
		date: date || undefined,
		time: hours && `${hours}:${minutes}`,
		moment: place && !Number.isNaN(midnight) ? { at: place, midnight, minute: Number(hours) * 60 + Number(minutes), facing: data.facing, focal: camera?.focal } : undefined,
		place: data.place,
		at: place,
		exact,
		facing: data.facing,
		focal: camera?.focal,
		camera: camera
			? ([camera.name, camera.lens, camera.focal && `${camera.focal} mm`, camera.aperture && `f/${camera.aperture}`, camera.shutter && `${camera.shutter} s`, camera.iso && `ISO ${camera.iso}`].filter(Boolean) as string[])
			: [],
		credit: data.credit,
		caption: data.caption && inline(data.caption),
		details: entry.rendered?.html.trim() || undefined,
		marks,
		before: data.before && (await resize(data.before, Math.min(data.before.width, WIDEST))),
		scale: data.scale && { perPixel: (data.scale.perPixel * image.width) / w, unit: data.scale.unit },
		mat: data.mat ?? (data.kind === 'diagram' ? '#ffffff' : undefined),
		color,
		palette,
		src: await resize(image, w),
		thumb: await resize(image, thumb),
		w,
		h,
		used,
		draft: data.draft,
	};
}

let built: Promise<Picture[]> | undefined;
/** Every picture in the gallery, the newest first. Drafts are only visible in dev. */
export function getPictures(): Promise<Picture[]> {
	const read = async () => {
		const entries = await getCollection('images', ({ data }) => import.meta.env.DEV || !data.draft);
		if (entries.length === 0) return [];
		const uses = await getUses();
		const pictures = await Promise.all(entries.map((entry) => toPicture(entry, uses.get(entry.id) ?? [])));
		return pictures.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.time ?? '').localeCompare(a.time ?? '') || a.title.localeCompare(b.title));
	};
	// A build reads them once. In dev they can change.
	return import.meta.env.DEV ? read() : (built ??= read());
}

/** What the page and the viewer need for a shared link: the picture itself, on a card's proportions. */
export async function cardOf(slug: string) {
	const entry = (await getCollection('images')).find(({ id }) => id === slug)!;
	const { image } = entry.data;
	if (image.format === 'svg') return undefined;
	const { src, attributes } = await getImage({ src: image, width: Math.min(1200, image.width), format: 'jpg', quality: 80, layout: 'none' });
	return { src, width: Number(attributes.width), height: Number(attributes.height) };
}
