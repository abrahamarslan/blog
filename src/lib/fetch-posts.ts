// Asks X once for the words of each post this site shows or links to, so a reader's browser never has to.
// It runs along with fetch-links.ts. The answers are kept in src/data/x.json, to be committed.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Kept, type KeptPost, clean, everyPost, postId, postUrl } from './x-key.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const FILE = join(root, 'src/data/x.json');
const HEADERS = { 'user-agent': 'LinkPreview/1.0' };
const ask = (url: string, options = {}) => fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000), ...options });

/** Where one of X's short links goes. Only X is asked, never the page itself. */
async function longer(url: string) {
	if (!/^https?:\/\/t\.co\/\w+$/.test(url)) return url;
	const to = await ask(url.replace('http:', 'https:'), { redirect: 'manual' }).then((answer) => answer.headers.get('location'), () => undefined);
	return to && /^https?:\/\/[^\s"<>]+$/.test(to) ? to : url;
}
/** As X itself shows an address: no https, and not all of a long one. */
const shown = (url: string) => {
	const text = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
	return text.length > 34 ? `${text.slice(0, 33)}…` : text;
};
const safe = (url: string) => url.replace(/&(?!amp;)/g, '&amp;').replace(/"/g, '%22');

async function look(id: string): Promise<KeptPost | { failed: string }> {
	const answer = await ask(`https://publish.x.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(postUrl('i', id))}`);
	if (answer.status === 429 || answer.status >= 500) throw new Error(`X answered ${answer.status}`);
	if (answer.status === 404) return { failed: 'X has no post with that number' };
	if (!answer.ok) return { failed: `X answered ${answer.status}. The account may be private` };
	const { html = '', author_name: name = '' } = (await answer.json()) as { html?: string; author_name?: string };
	const [, about, body, user, said] = html.match(/<p([^>]*)>([\s\S]*?)<\/p>&mdash;[\s\S]*?\(@(\w+)\)\s*<a [^>]*>([^<]+)<\/a>\s*<\/blockquote>/) ?? [];
	const day = new Date(`${said} UTC`);
	if (!user || Number.isNaN(day.valueOf())) return { failed: 'X’s answer has changed, and src/lib/fetch-posts.ts can’t read it' };

	let words = body.trim();
	let picture: true | undefined;
	words = words.replace(/\s*<a [^>]*>pic\.(?:twitter|x)\.com\/\w+<\/a>/g, () => {
		picture = true;
		return '';
	});
	for (const [whole, address, label] of [...words.matchAll(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/g)]) {
		const to = await longer(address.replaceAll('&amp;', '&').replace(/([?&])(src|ref_src)=[^&]*/g, '').replace(/[?&]$/, ''));
		words = words.replace(whole, `<a href="${safe(to)}">${/^https?:/.test(label) ? shown(to).replace(/&/g, '&amp;') : label}</a>`);
	}
	// Quoting a post leaves its address at the end.
	const last = words.match(/\s*<a href="([^"]+)">[^<]*<\/a>$/);
	const quotes = last && postId(last[1]);
	if (last && quotes) words = words.slice(0, last.index);
	const lang = about.match(/lang="([\w-]+)"/)?.[1];
	return {
		name,
		user,
		date: day.toISOString().slice(0, 10),
		html: clean(words.trim()).replaceAll(' class="to"', ''),
		// X's own codes for "no words" and "can't tell".
		...(lang && !/^(und|zxx|q\w\w|art)$/.test(lang) && { lang }),
		...(/dir="rtl"/.test(about) && { dir: 'rtl' as const }),
		...(picture && { picture }),
		...(quotes && { quotes }),
	};
}

/** Every post in the content and the pages, outside of code. */
async function findPosts() {
	const found = new Set<string>();
	for (const folder of ['src/content', 'src/pages']) {
		for (const file of await readdir(join(root, folder), { recursive: true })) {
			if (!/\.(mdx?|astro)$/.test(file)) continue;
			const source = await readFile(join(root, folder, file), 'utf8');
			for (const id of everyPost(source.replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, ''))) found.add(id);
		}
	}
	return [...found];
}

const readKept = async (): Promise<Kept> => {
	const text = await readFile(FILE, 'utf8').catch(() => '{}');
	try {
		return JSON.parse(text);
	} catch (error) {
		throw new Error(`src/data/x.json has a mistake in it, so no posts were looked up. ${(error as Error).message}`);
	}
};

let last = Promise.resolve();
/** Looks up new posts. `again` also asks if the others are still there, and forgets the ones no longer used. */
export function updatePosts(log: (line: string) => void, again = false) {
	const round = last.then(() => update(log, again));
	last = round.catch(() => {});
	return round;
}

async function update(log: (line: string) => void, again: boolean) {
	const kept = await readKept();
	const news: Kept = {};
	const used = new Set(await findPosts());
	for (const id of used) {
		const known = kept[id];
		if (known && 'quotes' in known && known.quotes) used.add(known.quotes);
	}
	const queue = [...used].filter((id) => again || !(id in kept));
	await Promise.all(
		Array.from({ length: 4 }, async () => {
			for (let id = queue.shift(); id; id = queue.shift()) {
				const before = kept[id];
				try {
					const now = await look(id);
					if (before && !('failed' in before)) {
						// The words stay as they were kept. Only whether it's still there can change.
						const { gone, ...rest } = before;
						const missing = 'failed' in now && now.failed.startsWith('X has no post');
						if (missing && !gone) log(`The post by @${before.user} (${id}) is gone from X.`);
						news[id] = missing ? { ...rest, gone: gone ?? new Date().toISOString().slice(0, 10) } : 'failed' in now ? before : rest;
						continue;
					}
					news[id] = now;
					log('failed' in now ? `Can’t show the post ${id}. ${now.failed}.` : `Post by @${now.user}, ${now.date}`);
					// The one it quotes, but not the one that one quotes.
					if (!('failed' in now) && now.quotes && used.has(id) && !(now.quotes in kept) && !(now.quotes in news)) queue.push(now.quotes);
				} catch (error) {
					log(`Couldn’t ask X about ${id}: ${(error as Error).name === 'TimeoutError' ? 'it took too long' : (error as Error).message}. It’s tried again next time.`);
				}
			}
		}),
	);
	// Read again, because it may have been edited by hand in the meantime.
	const now = await readKept();
	const text = await readFile(FILE, 'utf8').catch(() => '');
	for (const [id, post] of Object.entries(news)) if (!(id in now) || JSON.stringify(now[id]) === JSON.stringify(kept[id])) now[id] = post;
	if (again) for (const id of Object.keys(now)) if (!used.has(id) && !Object.values(now).some((post) => 'quotes' in post && post.quotes === id)) delete now[id];
	const after = `${JSON.stringify(now, null, '\t')}\n`;
	if (after === text) return;
	await mkdir(dirname(FILE), { recursive: true });
	await writeFile(FILE, after);
}
