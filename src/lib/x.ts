// Posts from X. In Markdown, paste a post's address on a line of its own and it becomes a card. A word in
// place of the address picks another look:
//
//   https://x.com/CIA/status/474971393852182528
//   [quiet](https://x.com/…)      someone's words as part of the argument
//   [big](https://x.com/…)        one short line
//   [tape](https://x.com/…)       punched into paper tape
//   [margin](https://x.com/…)     beside the next paragraph
//   [thread](https://x.com/…)     several, on lines right under each other
//   [row](https://x.com/…)        several by different people, side by side
//   [answering](https://x.com/…)  on the line above a post, what it was a reply to
//   ![What's in it](./photo.jpg)  on the line under a post, a picture that was in it
//   Translation: …                on a line under a post, the same words in English
//   Note: …                       on a line under a post, what you make of it
//
// This runs on finished HTML, so Markdown and MDX behave the same. In a sentence, it stays an ordinary link.
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { X_POSTS, X_URL } from '../consts';
import kept from '../data/x.json';
import { shotsIn } from './figures';
import { icon } from './icons';
import type { LinkCard } from './link-cards';
import { escape } from './picture';
import { alongBar, evenly, myNote } from './sheets';
import { type Kept, type KeptPost, clean, postId, postUrl } from './x-key';

export const LOOKS = ['card', 'quiet', 'big', 'thread', 'tape', 'margin', 'row'] as const;
export type Look = (typeof LOOKS)[number];
interface Post extends KeptPost {
	id: string;
	url: string;
	shots: string[];
	/** The post it was a reply to. */
	answers?: Post;
	/** What I make of it, and its words in English. Both are HTML. */
	note?: string;
	translation?: string;
}
interface Asked {
	id: string;
	address: string;
	look: Look;
	pictures: string;
	answering?: string;
	note?: string;
	translation?: string;
}

/** Longer than this isn't a headline. */
const BIG = 90;
/** X's own limit, and as long as a tape should get. */
const LONG = 280;
const mine = new URL(X_URL).pathname.slice(1).toLowerCase();
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dayOf = (date: string) => day.format(new Date(date));
const plain = (html: string) =>
	html
		.replace(/<br>/g, '\n')
		.replace(/<[^>]*>/g, '')
		.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[name as string]!);

/* ---------- The parts every look is made of ---------- */
/** X asks for its logo beside a post, so it's the one icon here that isn't Lucide. */
const LOGO =
	'<svg viewBox="0 0 24.001 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"/></svg>';

const files = import.meta.glob<{ default: ImageMetadata }>('../../assets/x/*.{jpg,jpeg,png,webp}', { eager: true });
const faces = new Map(Object.entries(files).map(([path, file]) => [path.replace(/^.*\/|\.\w+$/g, '').toLowerCase(), file.default]));
/** Their picture from assets/x/, or the first letter of their name. */
async function face({ user, name }: KeptPost) {
	const file = faces.get(user.toLowerCase());
	const made = file && (await getImage({ src: file, width: 96, height: 96, fit: 'cover', layout: 'none' }));
	const letter = [...name.replace(/^ARCHIVED\s*[-–]\s*/i, '').matchAll(/[\p{L}\p{N}]/gu)][0]?.[0] ?? user[0];
	return `<span class="face" aria-hidden="true">${made ? `<img src="${made.src}" alt="" width="48" height="48" loading="lazy" decoding="async">` : escape(letter.toUpperCase())}</span>`;
}
const who = async (post: Post) =>
	`<a class="who" href="https://x.com/${post.user}">${await face(post)}<span><bdi class="name">${escape(post.name)}</bdi><span class="at">@${post.user}</span></span></a>`;
/** View on X goes to the same place, so the keyboard only stops there once. */
const logo = ({ url }: Post, alone = false) => `<a class="logo" href="${url}"${alone ? ' aria-label="This post on X"' : ' tabindex="-1" aria-hidden="true"'}>${LOGO}</a>`;
const time = ({ date }: Post) => `<time datetime="${date}">${dayOf(date)}</time>`;
const language = ({ lang, dir }: Post) => `${lang ? ` lang="${escape(lang)}"` : ''} dir="${dir ?? 'auto'}"`;
const words = (post: Post) =>
	`<blockquote class="words" cite="${post.url}"><p${language(post)}>${clean(post.html)}</p></blockquote>${post.translation ? `<div class="means" dir="auto"><span>Translation</span><p>${post.translation}</p></div>` : ''}`;
const note = (post: Post) => (post.note ? myNote(plain(post.note), `<p dir="auto">${post.note}</p>`, X_POSTS.notes === 'open') : '');
const pictures = ({ shots, picture, url }: Post) =>
	shots.length > 0
		? `<div class="pics" data-count="${Math.min(shots.length, 4)}">${shots.slice(0, 4).join('')}</div>`
		: picture
			? `<a class="void" href="${url}"><span>${icon('photo')}The picture is on X</span></a>`
			: '';
const small = async (post: Post, says: string) =>
	`<div class="other"><span class="sr-only">${says}</span>${await who(post)}${words(post)}${post.quotes ? `<a class="deeper" href="${postUrl('i', post.quotes)}">It quotes another post ${icon('out')}</a>` : ''}</div>`;
const quoted = async ({ quotes }: Post) => {
	if (!quotes) return '';
	const post = read(quotes);
	if (post) return small(post, 'It quotes:');
	// Without this, “this is wrong” would seem to be about nothing.
	const known = (kept as Kept)[quotes];
	return known && 'gone' in known ? '<p class="other lost">It quotes a post that was deleted.</p>' : `<p class="other lost">It quotes a post that isn’t shown here. <a class="to" href="${postUrl('i', quotes)}">See it on X</a></p>`;
};
const cell = (label: string, value: string, name = '') => `<div${name && ` class="${name}"`}><span>${label}</span>${value}</div>`;
/** Copy sits beside the last cell, as it does on code. */
const copies = ({ name, user, date, url }: Post) => `<button class="bp-action copies" type="button" data-cite="${escape(`${name} (@${user}), ${dayOf(date)}\n${url}`)}">Copy</button>`;
const cells = (post: Post, more = '') =>
	`<footer class="cells">${cell('Posted', time(post))}${more}${post.gone ? cell('Gone from X', time({ ...post, date: post.gone }), 'gone') : ''}${copies(post)}` +
	(post.gone ? `<a class="view" href="https://x.com/${post.user}">Profile ${icon('out')}</a>` : `<a class="view" href="${post.url}">View on X ${icon('out')}</a>`) +
	'</footer>';
const frame = (look: Look, post: Post, inside: string, says = 'A post on X by') =>
	`<figure class="bp-x bp-x-${look} not-prose" aria-label="${says} ${escape(post.name)}"${post.dir ? ` dir="${post.dir}"` : ''}>${inside}</figure>`;

/* ---------- The looks ---------- */
const card = async (post: Post) =>
	frame(
		'card',
		post,
		`<header>${await who(post)}${logo(post)}</header><div class="body">${post.answers ? await small(post.answers, 'In answer to:') : ''}${words(post)}${pictures(post)}${await quoted(post)}</div>${note(post)}${cells(post)}`,
	);

const quiet = async (post: Post) =>
	frame('quiet', post, `${words(post)}${pictures(post)}<figcaption>${await who(post)}<span class="when">${time(post)}${post.gone ? ', gone from X' : ''}</span>${post.gone ? '' : logo(post, true)}</figcaption>${note(post)}`);

const big = async (post: Post) => frame('big', post, `<header>${await who(post)}${logo(post)}</header>${words(post)}${note(post)}${cells(post)}`);

const margin = async (post: Post) => frame('margin', post, `<header>${await who(post)}${post.gone ? '' : logo(post, true)}</header>${words(post)}<span class="when">${time(post)}${post.gone ? ', gone from X' : ''}</span>${note(post)}`);

async function thread(posts: Post[]) {
	const [first] = posts;
	const item = async (post: Post, i: number) =>
		`<li><a class="no" href="${post.url}" aria-label="Post ${i + 1} of ${posts.length}, on X">${i + 1}</a><div>${post.user === first.user ? '' : `<a class="by" href="https://x.com/${post.user}"><bdi class="name">${escape(post.name)}</bdi> <span class="at">@${post.user}</span></a>`}${words(post)}${pictures(post)}${await quoted(post)}${post.date === posts[Math.max(0, i - 1)].date ? '' : `<span class="when">${time(post)}</span>`}${note(post)}</div></li>`;
	const items = await Promise.all(posts.map(item));
	const folds = posts.length - X_POSTS.unfolded >= 2;
	const seen = folds ? X_POSTS.unfolded : posts.length;
	// How a drawing says that part of something long is left out.
	const zig = '<svg viewBox="0 0 22 20" width="22" height="20" aria-hidden="true"><path d="M0 10h4l4-9 6 18 4-9h4"/></svg>';
	const rest = folds
		? `<details><summary><i>${zig}</i><span class="more">${posts.length - seen} more posts</span><span class="less">Fold these ${posts.length - seen}</span><i>${zig}</i></summary><ol start="${seen + 1}">${items.slice(seen).join('')}</ol></details>`
		: '';
	return frame('thread', first, `<header>${await who(first)}${logo(first)}</header><ol>${items.slice(0, seen).join('')}</ol>${rest}${cells(first, cell('Posts', String(posts.length)))}`, 'A thread on X by');
}

async function row(posts: Post[]) {
	const cards = await Promise.all(posts.map(card));
	return `<section class="bp-x-row not-prose" aria-label="${posts.length} posts on X"><ol>${cards.map((one) => `<li>${one}</li>`).join('')}</ol>${alongBar('post', evenly(posts.length))}</section>`;
}

/** Letters in these scripts change with their neighbors, so a word stays in one piece. */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Mongolian}]/u;
/** Paper tape: one row across for each byte of the words, a hole for each 1 in it. */
async function tape(post: Post) {
	const PITCH = 10;
	const START = 4;
	const ROWS = [7, 16, 25, 34, 49, 58, 67, 76];
	const text = plain(post.html).replace(/\n+/g, ' ');
	const split = new Intl.Segmenter(post.lang ?? 'en', { granularity: JOINED.test(text) ? 'word' : 'grapheme' });
	// Each letter in the words knows its columns. A word never breaks across lines, and a link is still one.
	const units: string[] = [];
	const letters = clean(post.html)
		.replace(/<br>/g, '\n')
		.split(/(<[^>]*>)/)
		.map((part, at) => {
			if (at % 2) return part;
			let open = false;
			const html = [...split.segment(plain(part).replace(/\n+/g, ' '))].map(({ segment }) => {
				const gap = /^\s+$/.test(segment);
				const before = gap === !open ? '' : gap ? '</span>' : '<span class="w">';
				open = !gap;
				return `${before}<span data-i="${units.push(segment) - 1}">${escape(segment)}</span>`;
			});
			return html.join('') + (open ? '</span>' : '');
		})
		.join('');
	const encoder = new TextEncoder();
	const punched = units.flatMap((unit) => [...encoder.encode(unit)]);
	const width = (punched.length + 2 * START) * PITCH;
	const holes = punched
		.map((byte, column) => ROWS.filter((_, row) => (byte >> (7 - row)) & 1).map((y) => `M${(column + START) * PITCH + PITCH / 2} ${y}h0`).join(''))
		.join('');
	const columns = units.map((unit) => encoder.encode(unit).length).join(' ');
	return frame(
		'tape',
		post,
		`<div class="strip" aria-hidden="true" dir="ltr" data-columns="${columns}" data-pitch="${PITCH}" data-start="${START}"><div style="width:${width}px"><i></i><svg width="${width}" height="83" viewBox="0 0 ${width} 83"><path class="feed" d="M${PITCH / 2} 41.5H${width}"/><path class="holes" d="${holes}"/></svg></div></div>` +
			`<header>${await who(post)}${logo(post)}</header><blockquote class="words" cite="${post.url}"><p${language(post)}>${letters}</p></blockquote>${note(post)}${cells(post, `<div class="says" aria-hidden="true"><span>On the tape</span><b>${punched.length} ${punched.length === units.length ? 'letters' : 'columns'}</b></div>`)}`,
	);
}

/* ---------- Finding them on a page ---------- */
function read(id: string, shots: string[] = []): Post | undefined {
	const post = (kept as Kept)[id];
	if (!post || 'failed' in post) return;
	const own = post.user.toLowerCase() === mine;
	if (post.gone && X_POSTS.keepGone !== 'all' && !(own && X_POSTS.keepGone === 'mine')) return;
	return { ...post, id, url: postUrl(post.user, id), shots };
}

/** Why there's nothing to show. The writer sees the reason, and a reader gets an ordinary link. */
function missing(id: string, address: string) {
	const post = (kept as Kept)[id];
	const [reason, by] = !post ? ['X hasn’t been asked yet. It will be in a moment'] : 'failed' in post ? [post.failed] : [`Deleted on X, ${post.gone && dayOf(post.gone)}`, post.user];
	const link = by && post && 'gone' in post ? `A post by @${by} that was deleted on X.` : `<a class="bp-link" href="${escape(address.replaceAll('&amp;', '&'))}">A post on X</a>`;
	return `<p class="bp-x-missing">${link}${import.meta.env.DEV ? ` <small>${escape(reason)}.</small>` : ''}</p>`;
}

/** One post, or one thread, drawn. */
export async function drawPosts(asked: Asked[], page: string) {
	const ready = await Promise.all(
		asked.map(async ({ id, answering, note, translation, pictures: inside }) => {
			const post = read(id, await shotsIn(inside, page));
			return post && Object.assign(post, { note, translation, answers: answering && read(answering) });
		}),
	);
	const posts = ready.filter((post) => post !== undefined);
	const gaps = asked.filter((_, i) => !ready[i]).map(({ id, address }) => missing(id, address)).join('');
	if (posts.length === 0) return gaps;
	const [post] = posts;
	const length = plain(post.html).length;
	const full = post.shots.length > 0 || post.picture || post.quotes || post.answers || post.translation;
	let look = asked[0].look;
	if ((look === 'thread' || look === 'row') && posts.length === 1) look = 'card';
	if ((look === 'big' && (length > BIG || full)) || (look === 'tape' && (length > LONG || full || length === 0))) look = 'card';
	return (look === 'thread' ? await thread(posts) : look === 'row' ? await row(posts) : await { card, quiet, big, tape, margin }[look](post)) + gaps;
}

/** A line that starts like this is about the post above it. It can go on over more lines. */
const ABOUT = /\n(Note|Translation):\s+((?:(?!\n(?:Note|Translation):\s|\n<a\b[^>]*\/status|\n<img\b|\n!\[\[)[\s\S])+)/;
const PIECE = /<a\b[^>]*\bhref="([^"]+)"[^>]*>([^<]*)<\/a>|<img\b[^>]*>|!\[\[(?:(?!\]\])[\s\S])*\]\]|<br data-about="(\d+)">/g;
/** Puts the posts into a page. `page` is what an error calls it. */
export async function placePosts(html: string, page: string) {
	if (!/(?:x|twitter)\.com\/[\w/]+\/status/i.test(html)) return html;
	const parts = html.split(/(<p>(?:(?!<\/p>)[\s\S])*<\/p>)/);
	return (
		await Promise.all(
			parts.map(async (part, i) => {
				if (i % 2 === 0 || !part.includes('/status')) return part;
				// Each is kept beside its post, as a mark that can't be typed.
				const about: { what: 'note' | 'translation'; html: string }[] = [];
				const inside = part
					.slice(3, -4)
					.replace(new RegExp(ABOUT, 'g'), (_, what: string, html: string) => `<br data-about="${about.push({ what: what.toLowerCase() as 'note', html: html.replace(/<br\s*\/?>\s*$/, '').trim() }) - 1}">`);
				// Any other words make it a sentence.
				if (inside.replace(PIECE, '').replace(/<br\s*\/?>|\s/g, '') !== '') return part;
				const asked: Asked[] = [];
				let answering: string | undefined;
				for (const [whole, address, label, n] of inside.matchAll(PIECE)) {
					if (!address) {
						if (asked.length === 0) return part;
						if (n) {
							const { what, html } = about[Number(n)];
							asked[asked.length - 1][what] = html;
							continue;
						}
						asked[asked.length - 1].pictures += whole;
						continue;
					}
					const id = postId(address);
					const word = label.trim().toLowerCase();
					const look = /^(https?:\/\/)?(www\.|mobile\.|m\.)?(x|twitter)\.com\//.test(word) ? 'card' : LOOKS.find((name) => name === word);
					if (!id || (!look && word !== 'answering')) return part;
					if (look) asked.push({ id, address, look, pictures: '', answering });
					answering = look ? undefined : id;
				}
				if (asked.length === 0) return part;
				const together = (['thread', 'row'] as const).find((name) => asked.some(({ look }) => look === name));
				if (together) return drawPosts(asked.map((one) => ({ ...one, look: together })), page);
				return (await Promise.all(asked.map((one) => drawPosts([one], page)))).join('');
			}),
		)
	).join('');
}

/** The card about a link to a post, in a sentence. */
export function xCard(address: string): LinkCard | undefined {
	const id = postId(address);
	const post = id && read(id);
	if (!post) return;
	const text = plain(post.html).replace(/\s+/g, ' ');
	return { title: post.name, text: text.length > 200 ? `${text.slice(0, text.lastIndexOf(' ', 200))}…` : text, facts: [`@${post.user}`, dayOf(post.date)], out: true };
}
