// Asks YouTube once about each video this site shows, so a reader's browser doesn't have to until they
// press play. It runs along with fetch-posts.ts. The answers are kept in src/data/videos.json and
// assets/videos/, to be committed.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { type Kept, type KeptVideo, type OnYouTube, watchUrl, youTube } from './video-key.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const FILE = join(root, 'src/data/videos.json');
const POSTERS = join(root, 'assets/videos');
const HEADERS = { 'user-agent': 'LinkPreview/1.0', 'accept-language': 'en' };
const ask = (url: string) => fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10000) });

/** The largest picture there is of it. */
async function keepPoster(id: string, ratio: number, key: string) {
	for (const size of ['maxresdefault', 'sddefault', 'hqdefault']) {
		const answer = await ask(`https://i.ytimg.com/vi/${id}/${size}.jpg`);
		if (!answer.ok) continue;
		// The smaller ones, and those of an upright video, come with black bars.
		const { data, info } = await sharp(Buffer.from(await answer.arrayBuffer()))
			.resize(ratio >= 1 ? { width: 1280, height: Math.round(1280 / ratio), fit: 'cover' } : { width: 720, height: Math.round(720 / ratio), fit: 'cover' })
			.webp({ quality: 72 })
			.toBuffer({ resolveWithObject: true });
		await mkdir(POSTERS, { recursive: true });
		await writeFile(join(POSTERS, `${key}.webp`), data);
		return { file: `${key}.webp`, w: info.width, h: info.height };
	}
}

async function look(video: OnYouTube): Promise<KeptVideo | { failed: string }> {
	const url = video.short ? `https://www.youtube.com/shorts/${video.key}` : watchUrl(video);
	const answer = await ask(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
	if (answer.status === 429 || answer.status >= 500) throw new Error(`YouTube answered ${answer.status}`);
	if (answer.status === 401 || answer.status === 403) return { failed: 'Its owner doesn’t let other sites show it' };
	if (!answer.ok) return { failed: 'YouTube has no video at that address' };
	const about = (await answer.json()) as { title: string; author_name: string; author_url?: string; width: number; height: number; thumbnail_url: string };
	const ratio = Number((about.width / about.height).toFixed(3));
	// What the page says about itself to search engines.
	const page = video.list ? '' : await ask(url).then((page) => (page.ok ? page.text() : ''), () => '');
	const [, h = 0, m = 0, s = 0] = page.match(/itemprop="duration" content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/) ?? [];
	const length = Number(h) * 3600 + Number(m) * 60 + Number(s);
	const date = page.match(/itemprop="uploadDate" content="(\d{4}-\d\d-\d\d)/)?.[1];
	const first = about.thumbnail_url.match(/\/vi\/([\w-]{11})\//)?.[1] ?? video.key;
	const poster = await keepPoster(first, Math.abs(ratio - 16 / 9) < 0.02 ? 16 / 9 : ratio, video.key).catch(() => undefined);
	return {
		title: about.title,
		by: about.author_name,
		...(about.author_url && { home: new URL(about.author_url, 'https://www.youtube.com').href }),
		...(length > 0 && { length }),
		...(date && { date }),
		ratio: Math.abs(ratio - 16 / 9) < 0.02 ? 1.7778 : ratio,
		...(poster && { poster }),
	};
}

/** Every address of a video in the content and the pages, outside of code. */
async function findVideos() {
	const found = new Map<string, OnYouTube>();
	for (const folder of ['src/content', 'src/pages']) {
		for (const file of await readdir(join(root, folder), { recursive: true })) {
			if (!/\.(mdx?|astro)$/.test(file)) continue;
			const source = (await readFile(join(root, folder, file), 'utf8')).replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '');
			for (const [address] of source.matchAll(/https?:\/\/[\w.]*youtu(?:be(?:-nocookie)?\.com|\.be)\/[^\s<>()"'\]]+/gi)) {
				const video = youTube(address);
				if (video) found.set(video.key, video);
			}
		}
	}
	return found;
}

const readKept = async (): Promise<Kept> => {
	const text = await readFile(FILE, 'utf8').catch(() => '{}');
	try {
		return JSON.parse(text);
	} catch (error) {
		throw new Error(`src/data/videos.json has a mistake in it, so no videos were looked up. ${(error as Error).message}`);
	}
};

let last = Promise.resolve();
/** Looks up new videos. `again` also asks if the others are still there, and forgets the ones no longer used. */
export function updateVideos(log: (line: string) => void, again = false) {
	const round = last.then(() => update(log, again));
	last = round.catch(() => {});
	return round;
}

async function update(log: (line: string) => void, again: boolean) {
	const kept = await readKept();
	const news: Kept = {};
	const used = await findVideos();
	for (const [key, video] of used) {
		const before = kept[key];
		if (before && !again) continue;
		try {
			const now = await look(video);
			if (before && !('failed' in before) && 'failed' in now) {
				if (!before.gone) log(`“${before.title}” can’t be shown any more. ${now.failed}.`);
				news[key] = { ...before, gone: before.gone ?? new Date().toISOString().slice(0, 10) };
				continue;
			}
			news[key] = now;
			log('failed' in now ? `Can’t show the video ${key}. ${now.failed}.` : `Video by ${now.by}: “${now.title}”`);
		} catch (error) {
			log(`Couldn’t ask YouTube about ${key}: ${(error as Error).name === 'TimeoutError' ? 'it took too long' : (error as Error).message}. It’s tried again next time.`);
		}
	}
	// Read again, because it may have been edited by hand in the meantime.
	const now = await readKept();
	const text = await readFile(FILE, 'utf8').catch(() => '');
	for (const [key, video] of Object.entries(news)) if (!(key in now) || JSON.stringify(now[key]) === JSON.stringify(kept[key])) now[key] = video;
	if (again) for (const key of Object.keys(now)) if (!used.has(key)) delete now[key];
	const after = `${JSON.stringify(now, null, '\t')}\n`;
	if (after !== text) {
		await mkdir(dirname(FILE), { recursive: true });
		await writeFile(FILE, after);
	}
	if (again) for (const file of await readdir(POSTERS).catch(() => [])) if (file.endsWith('.webp') && !(file.slice(0, -5) in now)) await rm(join(POSTERS, file));
}
