// Collects what's known about the pages this site links to, so a reader's browser never has to ask them.
// It runs with the dev server, and before and after a build, but only for links it hasn't seen. The results are kept
// in src/data/links.json and assets/links/, to be committed with the post. `npm run links` tries the
// failed ones again and forgets the ones no longer used.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { youTube } from './video-key.ts';
import { type KeptLink, linkKey, linksIn, unknownLinks } from './link-key.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const FILE = join(root, 'src/data/links.json');
const PICTURES = join(root, 'assets/links');
/** These carry no title a reader could use, only a page that asks who you are. */
const WALL = /^(just a moment|access denied|attention required|are you a robot|robot check|verif|security check|forbidden|log ?in|sign ?in|redirecting|error|404|page not found)/i;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', middot: '·' };
const plain = (text = '') =>
	text
		// A tag inside a sentence isn't a space.
		.replace(/<\/?(?:a|abbr|b|bdi|code|em|i|small|span|strong|u|wbr)\b[^>]*>/gi, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, number, name) => {
			const code = hex ? Number.parseInt(hex, 16) : Number(number);
			return name ? (ENTITIES[name] ?? whole) : code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
		})
		.replace(/[\s\u200b\u00ad]+/g, ' ')
		.trim();
const cut = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, text.lastIndexOf(' ', most)).replace(/[\s,;:.–—-]+$/, '')}…`);
const attribute = (tag: string, name: string) => {
	const found = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
	return found && (found[1] ?? found[2] ?? found[3]);
};
const decoded = (name: string) => {
	try {
		return decodeURIComponent(name);
	} catch {
		return name;
	}
};
const sizeOf = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

/** Up to `most` bytes of an answer. The top of a page is enough. */
async function download(url: string, most: number, accept: string) {
	const answer = await fetch(url, {
		headers: { accept, 'accept-language': 'en', 'user-agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)' },
		signal: AbortSignal.timeout(8000),
	});
	const chunks: Uint8Array[] = [];
	let size = 0;
	if (answer.ok && answer.body) {
		for await (const chunk of answer.body) {
			chunks.push(chunk);
			size += chunk.length;
			if (size >= most) break;
		}
	}
	return { answer, body: Buffer.concat(chunks), whole: size < most };
}

function readPage(html: string, url: URL): KeptLink & { image?: string } {
	const meta = new Map<string, string>();
	for (const [tag] of html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
		const name = (attribute(tag, 'property') ?? attribute(tag, 'name'))?.toLowerCase();
		const content = plain(attribute(tag, 'content') ?? '');
		if (name && content && !meta.has(name)) meta.set(name, content);
	}
	const first = (...names: string[]) => names.map((name) => meta.get(name)).find(Boolean);
	const site = first('og:site_name') ?? (/\bwikipedia\.org$/.test(url.hostname) ? 'Wikipedia' : url.hostname.replace(/^www\./, ''));
	let title = first('citation_title', 'og:title', 'twitter:title') ?? plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
	// "An Essay | The Site" says the site twice.
	const [, short, end] = title.match(/^(.+?)\s+[|–—·:-]\s+([^|–—·]+)$/) ?? [];
	if (short && [site, url.hostname].some((name) => name.toLowerCase().includes(end.toLowerCase()) || end.toLowerCase().includes(name.toLowerCase()))) title = short;
	if (title.startsWith(`${site} - `)) title = title.slice(site.length + 3);
	const about = first('og:description', 'twitter:description', 'description');
	const body = html.replace(/<(script|style|nav|header|footer|aside|table|figure)\b[\s\S]*?<\/\1>/gi, '');
	const text = about ?? [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(([, words]) => plain(words.replace(/<sup\b[\s\S]*?<\/sup>/gi, ''))).find((words) => words.length > 80 && !/cookie|privacy policy|javascript/i.test(words));
	return { title: cut(title, 120), text: text && text !== title ? cut(text, 200) : undefined, site: cut(site, 40), image: first('og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src') };
}

async function keepPicture(address: string, page: URL, key: string) {
	const url = new URL(address, page);
	if (!/^https?:$/.test(url.protocol)) return;
	const { answer, body, whole } = await download(url.href, 8e6, 'image/*');
	if (!answer.ok || !whole) return;
	const { width = 0, height = 0 } = await sharp(body).metadata();
	const wide = width / height > 1.15;
	// A favicon or a tracking dot isn't a picture of anything.
	if (width < 200 || height < 120) return;
	const made = sharp(body).rotate().flatten({ background: '#ffffff' });
	const { data, info } = await (wide ? made.resize(672, 352, { fit: 'cover', withoutEnlargement: true }) : made.resize({ width: 176, height: 264, fit: 'inside' })).webp({ quality: 70 }).toBuffer({ resolveWithObject: true });
	const file = `${createHash('sha1').update(key).digest('hex').slice(0, 12)}.webp`;
	await mkdir(PICTURES, { recursive: true });
	await writeFile(join(PICTURES, file), data);
	return { file, w: info.width, h: info.height };
}

async function look(key: string): Promise<KeptLink> {
	const { answer, body, whole } = await download(key, 1.5e6, 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8');
	// Busy, or down for the moment. That's worth another try, so it isn't written down.
	if (answer.status === 429 || answer.status >= 500) throw new Error(`it answered ${answer.status}`);
	if (!answer.ok) return { failed: `It answered ${answer.status}` };
	const url = new URL(answer.url);
	const site = url.hostname.replace(/^www\./, '');
	const type = answer.headers.get('content-type') ?? '';
	if (!/html|xml/.test(type)) {
		const kind = /pdf/.test(type) || body.subarray(0, 5).toString() === '%PDF-' ? 'PDF' : url.pathname.match(/\.(\w{2,5})$/)?.[1].toUpperCase();
		if (!kind) return { failed: `It’s ${type || 'an unknown kind of file'}` };
		const inside = kind === 'PDF' ? plain(body.toString('latin1').match(/\/Title\s*\(((?:\\.|[^()\\])+)\)/)?.[1]?.replace(/\\(.)/g, '$1')) : '';
		const named = decoded(url.pathname.split('/').at(-1)!).replace(/\.[a-z]+$/i, '').replace(/[_-]+/g, ' ');
		// Many PDFs still carry the name of the file they were exported from.
		const title = /^[\x20-\x7e]{8,}$/.test(inside) && !/\.(docx?|indd|tex|dvi|qxd)\b|^(microsoft word|untitled)/i.test(inside) ? inside : named;
		const bytes = Number(answer.headers.get('content-length')) || (whole ? body.length : 0);
		return { title: cut(title, 120), site, kind: bytes ? `${kind}, ${sizeOf(bytes)}` : kind };
	}
	const charset = (type.match(/charset=["']?([\w-]+)/i) ?? body.subarray(0, 2048).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i))?.[1] ?? 'utf-8';
	let html: string;
	try {
		html = new TextDecoder(charset).decode(body);
	} catch {
		html = body.toString('utf8');
	}
	const { image, ...page } = readPage(html, url);
	// "X" and "Facebook" say nothing about the page.
	if (!page.title || WALL.test(page.title) || page.title.toLowerCase() === page.site?.toLowerCase().replace(/\.\w+$/, '')) return { failed: page.title ? `It says “${page.title}”` : 'It has no title' };
	const picture = image && (await keepPicture(image, url, key).catch(() => undefined));
	return { ...page, ...(picture && { picture }) };
}

/** The links on the finished pages. Some are only written there, such as a book's or the ones in src/consts.ts. */
async function findBuilt() {
	const dist = join(root, 'dist');
	const found = new Set<string>();
	for (const file of await readdir(dist, { recursive: true }).catch(() => [])) {
		if (!file.endsWith('.html')) continue;
		const html = await readFile(join(dist, file), 'utf8');
		const start = html.indexOf('<main');
		for (const address of linksIn(html.slice(start, html.indexOf('</main>', start)))) found.add(address);
	}
	return found;
}

/** Every address in the posts, papers, talks, reviews and pictures, outside of code. */
async function findLinks() {
	const found = new Set([...unknownLinks, ...(await findBuilt())]);
	unknownLinks.clear();
	for (const [folder, kinds] of [['src/content', /\.mdx?$/], ['src/pages', /\.(astro|mdx?)$/]] as const) {
		for (const file of await readdir(join(root, folder), { recursive: true })) {
			if (!kinds.test(file)) continue;
			const source = (await readFile(join(root, folder, file), 'utf8')).replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '').replace(/^\[(?:video|series|slides)\]\(.*$/gm, '');
			const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---/, '');
			for (const [, url] of source.matchAll(/\]\(<?(https?:\/\/(?:\([^\s()]*\)|[^\s()<>])+)/g)) found.add(url);
			for (const [, url] of source.matchAll(/\bhref="(https?:\/\/[^"{}]+)"/g)) found.add(url);
			// Addresses typed as they are, and "[name]: https://…"
			if (/\.mdx?$/.test(file)) for (const [url] of body.matchAll(/(?<![("'=/\w])https?:\/\/[^\s<>()"'\]]+/g)) if (!youTube(url)) found.add(url.replace(/[.,;:!?*_]+$/, ''));
		}
	}
	return [...new Set([...found].map(linkKey).filter((key) => key !== undefined))];
}

let last = Promise.resolve();
/** Looks up new links, one round at a time. `again` also retries the failed ones, and forgets the ones that are gone. */
export function updateLinks(log: (line: string) => void, again = false) {
	const round = last.then(() => update(log, again));
	last = round.catch(() => {});
	return round;
}

type Kept = Record<string, KeptLink | false>;
const readKept = async (): Promise<Kept> => {
	const text = await readFile(FILE, 'utf8').catch(() => '{}');
	try {
		return JSON.parse(text);
	} catch (error) {
		throw new Error(`src/data/links.json has a mistake in it, so no links were looked up. ${(error as Error).message}`);
	}
};

async function update(log: (line: string) => void, again: boolean) {
	const kept = await readKept();
	const news: Record<string, KeptLink> = {};
	const used = await findLinks();
	const todo = used.filter((key) => !(key in kept) || (again && kept[key] && 'failed' in kept[key]));
	const queue = [...todo];
	await Promise.all(
		Array.from({ length: 6 }, async () => {
			for (let key = queue.shift(); key; key = queue.shift()) {
				try {
					news[key] = await look(key);
				} catch (error) {
					// No connection, or a slow one. It isn't written down, so it's tried next time.
					log(`No preview yet for ${key}: ${(error as Error).name === 'TimeoutError' ? 'it took too long' : (error as Error).message.startsWith('it answered') ? (error as Error).message : 'it couldn’t be reached'}.`);
					continue;
				}
				const { failed, title } = news[key];
				log(failed ? `No preview for ${key}. ${failed}. You can write one in src/data/links.json.` : `Preview for ${key}: “${title}”`);
			}
		}),
	);
	// Read again, because it may have been edited by hand in the meantime. What's written there wins.
	const now = await readKept();
	const before = await readFile(FILE, 'utf8').catch(() => '');
	for (const [key, link] of Object.entries(news)) if (!(key in now) || JSON.stringify(now[key]) === JSON.stringify(kept[key])) now[key] = link;
	if (again) for (const key of Object.keys(now)) if (!used.includes(key)) delete now[key];
	const after = `${JSON.stringify(Object.fromEntries(Object.entries(now).sort(([a], [b]) => (a < b ? -1 : 1))), null, '\t')}\n`;
	if (after !== before) await writeFile(FILE, after);
	if (again) {
		const pictures = new Set(Object.values(now).map((link) => link && link.picture?.file));
		for (const file of await readdir(PICTURES).catch(() => [])) if (file.endsWith('.webp') && !pictures.has(file)) await rm(join(PICTURES, file));
	}
}
