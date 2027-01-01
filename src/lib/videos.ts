// Videos. In Markdown, paste a YouTube address on a line of its own and it becomes a player. A word in
// place of the address does the same for a file in public/videos/, or picks something else:
//
//   https://www.youtube.com/watch?v=aqz-KE-bpKQ
//   [video](/videos/page-split.mp4 "How a page splits")     your own file, with its title
//   [loop](/videos/page-split.mp4 "A page splits")          a few seconds, silent, over and over
//   [sound](/videos/interview.mp3 "Talking to Mina")        only sound
//   [series](https://youtu.be/…)                            several, on lines right under each other
//
// On the lines under one:
//
//   0:00 The meadow            where a chapter starts
//   Note 1:05: Watch this.     what you make of that moment. Without a time, it's about all of it
//   Title: …                   in place of its own title
//
// [Watch the split](#1:05) in a sentence plays that moment, in the video above it.
//
// This runs on finished HTML, so Markdown and MDX behave the same. In a sentence, an address stays an ordinary link.
import type { ImageMetadata } from 'astro';
import { VIDEOS } from '../consts';
import kept from '../data/videos.json';
import { icon } from './icons';
import { escape } from './picture';
import { myNote } from './sheets';
import { type Line, beside, captionsFor } from './video-file';
import { type Kept, clock, seconds, watchUrl, youTube } from './video-key';

const WORDS = ['video', 'loop', 'sound', 'series'] as const;
type Word = (typeof WORDS)[number];
interface Moment {
	at: number;
	/** HTML. */
	text: string;
}
interface Asked {
	address: string;
	word: Word;
	title?: string;
	chapters: Moment[];
	notes: (Omit<Moment, 'at'> & { at?: number })[];
}
interface Video {
	id: string;
	kind: 'youtube' | 'file' | 'stream' | 'sound';
	/** What it plays. */
	src: string;
	/** Where it lives, for a reader without scripts. */
	home: string;
	title?: string;
	by?: string;
	channel?: string;
	date?: string;
	length?: number;
	ratio: number;
	start: number;
	list?: boolean;
	poster?: string;
	previews?: string;
	captions: { lang: string; src: string }[];
	lines: Line[];
	chapters: Moment[];
	notes: Asked['notes'];
}

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const languages = new Intl.DisplayNames('en', { type: 'language' });
const plain = (html: string) => html.replace(/<[^>]*>/g, '');
const files = import.meta.glob<{ default: ImageMetadata }>('../../assets/videos/*.webp', { eager: true });
const posters = new Map(Object.entries(files).map(([path, file]) => [path.replace(/^.*\/|\.\w+$/g, ''), file.default.src]));

/* ---------- Its parts ---------- */
/** Marks at round times, so the ruler is to scale: never more than fifteen. */
const STEPS = [1, 5, 10, 30, 60, 120, 300, 600, 1800, 3600];
const stepOf = (length: number) => STEPS.find((step) => length / step <= 15) ?? 7200;
const ruler = ({ length, chapters, notes }: Video) => {
	const step = length ? stepOf(length) : 0;
	const small = length ? Array.from({ length: Math.ceil(length / step) - 1 }, (_, i) => `<i style="--t:${(i + 1) * step}"></i>`).join('') : '';
	const marks = chapters.filter(({ at }) => at > 0).map(({ at }) => `<b style="--t:${at}"></b>`);
	const mine = notes.filter(({ at }) => at !== undefined).map(({ at }) => `<u style="--t:${at}"></u>`);
	return `<span class="marks" aria-hidden="true">${small}${marks.join('')}${mine.join('')}</span>`;
};
const press = (tag: string, name: string, label: string, inside: string, more = '') => `<${tag} class="press ${name}"${more} aria-label="${label}">${inside}</${tag}>`;

function bar(video: Video) {
	const { length, previews } = video;
	return (
		`<div class="bar"><div class="line"><span class="now" data-now>${clock(video.start)}</span>` +
		`<media-time-slider class="ruler">${ruler(video)}<media-slider-track><media-slider-buffer></media-slider-buffer><media-slider-fill></media-slider-fill></media-slider-track><span class="again" aria-hidden="true"><small></small></span><media-slider-thumb></media-slider-thumb>` +
		`<media-slider-preview class="peek">${previews ? '<media-thumbnail></media-thumbnail>' : ''}<span><span data-chapter></span> <media-slider-value type="pointer"></media-slider-value></span></media-slider-preview></media-time-slider>` +
		`<span class="long" data-long>${length ? clock(length) : ''}</span></div>` +
		`<div class="row" role="group" aria-label="Controls">` +
		press('media-play-button', 'play', 'Play', `${icon('play', 20)}${icon('pause', 20)}${icon('rewind', 20)}`, ' role="button" tabindex="0"') +
		`<div class="rest" inert>` +
		press('media-seek-button', 'ten', 'Back 10 seconds', `${icon('rewind', 20)}<small>10</small>`, ' seconds="-10"') +
		press('media-mute-button', 'mute', 'Mute', `${icon('loud', 20)}${icon('silent', 20)}`) +
		`<media-volume-slider class="volume"><media-slider-track><media-slider-fill></media-slider-fill></media-slider-track><media-slider-thumb></media-slider-thumb></media-volume-slider>` +
		`<span class="said" data-said aria-hidden="true"></span>` +
		press('button', 'repeat', 'Repeat a part', icon('repeat', 20), ' type="button"') +
		press('media-playback-rate-button', 'speed', 'Speed', '') +
		press('media-captions-button', 'cc', 'Captions', icon('captions', 20), ' hidden') +
		press('media-pip-button', 'float', 'Float it over other windows', icon('float', 20), ' hidden') +
		press('media-fullscreen-button', 'full', 'Full screen', `${icon('whole', 20)}${icon('part', 20)}`, ' hidden') +
		`</div><div class="next" hidden></div></div></div>`
	);
}

const KEYS: [keys: string, action: string, value?: string][] = [
	['Space', 'togglePaused'],
	['k', 'togglePaused'],
	['ArrowLeft', 'seekStep', '-5'],
	['ArrowRight', 'seekStep', '5'],
	['j', 'seekStep', '-10'],
	['l', 'seekStep', '10'],
	['0-9', 'seekToPercent'],
	['m', 'toggleMuted'],
	['c', 'toggleSubtitles'],
	['f', 'toggleFullscreen'],
];
const keys = KEYS.map(([key, action, value]) => `<media-hotkey keys="${key}" action="${action}"${value ? ` value="${value}"` : ''}></media-hotkey>`).join('');

/** Upright ones get narrower, so all of it fits on a screen. */
const shape = ({ ratio }: Video) => `--ratio:${ratio.toFixed(4)}${ratio < 1 ? `;--w:${(34 * ratio).toFixed(2)}rem` : ''}`;

function screen(video: Video) {
	const { kind, src, home, title, poster, captions, previews, start, length } = video;
	const name = escape(title ?? 'this video');
	const tracks = captions.map(({ lang, src }) => `<track kind="captions" srclang="${lang}" label="${escape(languages.of(lang) ?? lang)}" src="${escape(src)}">`).join('') + (previews ? `<track kind="metadata" label="thumbnails" src="${escape(previews)}" default>` : '');
	const media =
		kind === 'youtube'
			? // Nothing is asked of YouTube until someone presses play.
				`<youtube-video src="${escape(src)}" preload="none" playsinline></youtube-video>`
			: kind === 'stream'
				? `<hls-video src="${escape(src)}" preload="none" playsinline>${tracks}</hls-video>`
				: `<video src="${escape(src)}" preload="${poster && length ? 'none' : 'metadata'}" playsinline controls${poster ? ` poster="${escape(poster)}"` : ''}>${tracks}</video>`;
	if (kind === 'sound') return `<div class="screen">${media}</div>`;
	const cover =
		`<a class="cover" href="${escape(home)}" aria-label="Play ${name}">${poster ? `<img src="${escape(poster)}" alt="" width="1280" height="${Math.round(1280 / video.ratio)}" loading="lazy" decoding="async">` : ''}` +
		`<span class="go"><i>${icon('play', 20)}</i><span data-go>${start ? `Play from ${clock(start)}` : 'Play'}</span></span></a><button class="over" type="button" hidden>Start over</button>`;
	return (
		`<div class="stage"><div class="screen">${media}${cover}<p class="trouble" role="status" hidden></p>` +
		`<div class="aside" hidden><button type="button" data-back>${icon('up')}<span>${name}</span></button><button type="button" data-away aria-label="Leave it up there">${icon('close', 20)}</button></div></div></div>`
	);
}

/** One line of buttons that slides, as everywhere on the site. */
const slider = (name: string, label: string, inside: string) =>
	`<div class="bp-slider ${name}" role="group" aria-label="${label}"><div class="track">${inside}</div><button class="back" type="button" tabindex="-1" aria-hidden="true">${icon('left', 20)}</button><button class="on" type="button" tabindex="-1" aria-hidden="true">${icon('right', 20)}</button></div>`;
const at = ({ id }: Video, time: number) => `#${id}@${time}`;

const chapters = (video: Video) =>
	video.chapters.length > 0
		? slider('chapters', 'Chapters', video.chapters.map(({ at: time, text }) => `<a href="${at(video, time)}" data-t="${time}"><time>${clock(time)}</time><span>${text}</span></a>`).join(''))
		: '';

function notes(video: Video) {
	if (video.notes.length === 0) return '';
	const items = video.notes.map(({ at: time, text }) => (time === undefined ? `<p>${text}</p>` : `<p data-t="${time}"><a href="${at(video, time)}">${clock(time)}</a> <span>${text}</span></p>`));
	return myNote(plain(video.notes[0].text), items.join(''), false);
}

/** What's said, in paragraphs that end with a sentence. Each line knows its time, and each paragraph shows its own. */
function said(video: Video) {
	const { lines } = video;
	if (lines.length === 0) return '';
	const starts = video.chapters.map(({ at }) => at);
	const paragraphs: Line[][] = [];
	for (const [i, line] of lines.entries()) {
		const before = lines[i - 1];
		const last = paragraphs.at(-1);
		const chapter = before && starts.some((start) => before.from < start && line.from >= start);
		const full = last && before && last.length >= 4 && (/[.!?”"]$/.test(before.text) || last.length >= 10);
		if (!last || chapter || full || (before && line.from - before.to > 4)) paragraphs.push([line]);
		else last.push(line);
	}
	const html = paragraphs.map((some) => `<li><a href="${at(video, some[0].from)}">${clock(some[0].from)}</a><p>${some.map(({ from, text }) => `<span data-t="${from}">${escape(text)}</span>`).join(' ')}</p></li>`).join('');
	return `<details class="said-all"${VIDEOS.transcript === 'open' ? ' open' : ''}><summary>${icon('spoken')}<b>What’s said</b>${icon('down')}</summary><ol data-again>${html}</ol></details>`;
}

const cell = (label: string, value: string) => `<div><span>${label}</span>${value}</div>`;
const cells = ({ kind, date, length, home, list, src }: Video) =>
	`<footer class="cells">${date ? cell('Published', `<time datetime="${date}">${day.format(new Date(date))}</time>`) : list ? cell('A list', '<b>Plays in order</b>') : cell('Length', `<b data-long>${length ? clock(length) : 'Not known yet'}</b>`)}` +
	`<button class="bp-action copies" type="button">Copy link</button>${kind === 'youtube' ? `<a class="view" href="${escape(home)}">YouTube ${icon('out')}</a>` : /^\//.test(src) ? '' : `<a class="view" href="${escape(home)}">The file ${icon('out')}</a>`}</footer>`;

/** For search engines, which want to know when it was published. */
const schema = ({ title, by, date, length, poster, src, home, kind }: Video) => {
	if (!title || !date || !poster) return '';
	const site = import.meta.env.SITE;
	const about = {
		'@context': 'https://schema.org',
		'@type': 'VideoObject',
		name: title,
		description: by ? `${title}, by ${by}` : title,
		thumbnailUrl: new URL(poster, site).href,
		uploadDate: date,
		duration: length ? `PT${length}S` : undefined,
		...(kind === 'youtube' ? { embedUrl: home.replace('/watch?v=', '/embed/').replace(/&t=\w+$/, '') } : { contentUrl: new URL(src, site).href }),
	};
	return `<script type="application/ld+json">${JSON.stringify(about).replace(/</g, '\\u003c')}</script>`;
};

function player(video: Video, more = '') {
	const { id, kind, title, by, channel, length, start } = video;
	const head = title ? `<header><b>${escape(title)}</b>${by ? (channel ? `<a class="by" href="${escape(channel)}">${escape(by)}</a>` : `<span class="by">${escape(by)}</span>`) : ''}</header>` : '';
	return (
		`<figure class="bp-video not-prose" id="${id}" data-kind="${kind}"${start ? ` data-start="${start}"` : ''}${length ? ` data-length="${Math.round(length)}"` : ''}${video.list ? ' data-list' : ''} style="${shape(video)};--length:${Math.round(length ?? 0) || 1}" aria-label="${kind === 'sound' ? 'Sound' : 'Video'}${title ? `: ${escape(title)}` : ''}"${more}>` +
		`${head}<video-player><media-container>${screen(video)}${bar(video)}${keys}<media-status-announcer></media-status-announcer></media-container></video-player>` +
		`${chapters(video)}${notes(video)}${said(video)}${cells(video)}${schema(video)}</figure>`
	);
}

/** Like a moving picture in a book: no controls but one, and no sound. */
function loop({ src, poster, ratio, title, home }: Video) {
	const size = ratio < 0.9 ? `;--w:${Math.max(ratio * 34, 16).toFixed(2)}rem` : '';
	return (
		`<figure class="bp-plate bp-loop not-prose" style="--ratio:${ratio.toFixed(4)}${size}"><div class="screen"><video src="${escape(src)}" muted loop playsinline preload="${poster ? 'none' : 'metadata'}"${poster ? ` poster="${escape(poster)}"` : ''} aria-label="${escape(title ?? 'A short silent video')}"></video>` +
		`<button type="button" aria-label="Pause" hidden>${icon('pause', 20)}${icon('play', 20)}</button><noscript><a href="${escape(home)}">Watch it</a></noscript></div>${title ? `<figcaption><span>${escape(title)}</span></figcaption>` : ''}</figure>`
	);
}

function series(videos: Video[]) {
	const reel = videos.map(
		({ id, title, length, poster }, i) =>
			`<button type="button" data-for="${id}"${i === 0 ? ' aria-current="true"' : ''}><span class="shot">${poster ? `<img src="${escape(poster)}" alt="" width="160" height="90" loading="lazy" decoding="async">` : icon('play', 20)}<i></i></span><span class="name"><b>${i + 1}</b> ${escape(title ?? `Part ${i + 1}`)}</span>${length ? `<time>${clock(length)}</time>` : ''}</button>`,
	);
	return `<section class="bp-series not-prose" aria-label="${videos.length} videos">${slider('reel', 'The videos', reel.join(''))}${videos.map((video, i) => player(video, i ? ' data-later' : '')).join('')}</section>`;
}

/* ---------- Finding them on a page ---------- */
const STREAM = /\.m3u8(?:$|[?#])/i;
const FILE = /\.(?:mp4|m4v|webm|mov|ogv)(?:$|[?#])/i;
const SOUND = /\.(?:mp3|m4a|aac|ogg|opus|wav|flac)(?:$|[?#])/i;

const missing = (address: string, reason: string, title?: string) =>
	`<p class="bp-video-missing">${title ? `${escape(title)}, a video that’s gone from YouTube.` : `<a class="bp-link" href="${escape(address)}">A video on YouTube</a>`}${import.meta.env.DEV ? ` <small>${escape(reason)}.</small>` : ''}</p>`;

/** A video that's ready to draw, or the line that stands in for it. */
async function read(asked: Asked, page: string, ids: Set<string>): Promise<Video | string> {
	const address = asked.address.replaceAll('&amp;', '&');
	const name = (from: string) => {
		const base = `video-${from.replace(/[^\w-]+/g, '-')}`;
		let id = base;
		for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
		ids.add(id);
		return id;
	};
	const own = { chapters: asked.chapters.toSorted((a, b) => a.at - b.at), notes: asked.notes };
	const tube = youTube(address);
	if (tube) {
		const known = (kept as Kept)[tube.key];
		if (!known) return missing(address, 'YouTube hasn’t been asked yet. It will be in a moment');
		if ('failed' in known) return missing(address, known.failed);
		if (known.gone) return missing(address, `Gone from YouTube, ${known.gone}`, known.title);
		const { captions: _, ...rest } = captionsFor(tube.key);
		return {
			...own,
			lines: rest.lines,
			captions: [],
			id: name(tube.key),
			kind: 'youtube',
			// The address that sets no cookies until it plays.
			src: watchUrl(tube).replace('www.youtube.com', 'www.youtube-nocookie.com'),
			home: watchUrl(tube, tube.start),
			title: asked.title ?? known.title,
			by: known.by,
			channel: known.home,
			date: known.date,
			length: known.length,
			ratio: known.ratio,
			start: tube.start,
			list: tube.list,
			poster: rest.poster ?? (known.poster && posters.get(tube.key)),
		};
	}
	const src = address.replace(/#t=.*$/, '');
	const local = src.startsWith('/') ? await beside(src, page) : { captions: [], lines: [] };
	return {
		...own,
		...local,
		id: name(src.split('/').at(-1)!.replace(/\.\w+(?:[?#].*)?$/, '')),
		kind: STREAM.test(src) ? 'stream' : SOUND.test(src) || asked.word === 'sound' ? 'sound' : 'file',
		src,
		home: src,
		title: asked.title,
		ratio: ('ratio' in local && local.ratio) || 16 / 9,
		start: seconds(address.match(/#t=([\w:]+)$/)?.[1] ?? '') ?? 0,
	};
}

export async function drawVideos(asked: Asked[], page: string, ids: Set<string>) {
	const ready: (Video | string)[] = [];
	// One at a time, so each gets the same id in every build.
	for (const one of asked) ready.push(await read(one, page, ids));
	const videos = ready.filter((video) => typeof video !== 'string');
	const gaps = ready.filter((video) => typeof video === 'string').join('');
	if (asked[0].word === 'series' && videos.length > 1) return series(videos) + gaps;
	return ready.map((video, i) => (typeof video === 'string' ? video : asked[i].word === 'loop' && video.kind === 'file' ? loop(video) : player(video))).join('');
}

const LINK = /^<a\b[^>]*\bhref="([^"]+)"([^>]*)>([^<]*)<\/a>$/;
/** The videos a paragraph asks for, or nothing if it's an ordinary paragraph. */
function parse(paragraph: string): Asked[] | undefined {
	const asked: Asked[] = [];
	/** A note can go on over more lines. */
	let open: { text: string } | undefined;
	for (const line of paragraph.split(/\s*(?:<br\s*\/?>|\n)\s*/)) {
		if (!line) continue;
		const [, href, more, label] = line.match(LINK) ?? [];
		const word = label?.trim().toLowerCase();
		const pasted = href && youTube(href) && /^(https?:\/\/|www\.|m\.|youtu)/.test(word ?? '');
		const known = WORDS.find((name) => name === word);
		if (href && (pasted || (known && (youTube(href) || STREAM.test(href) || FILE.test(href) || SOUND.test(href))))) {
			const title = (more + line).match(/\stitle="([^"]*)"/)?.[1];
			asked.push({ address: href, word: known ?? 'video', title: title && unescape(title), chapters: [], notes: [] });
			open = undefined;
			continue;
		}
		const video = asked.at(-1);
		if (!video) return;
		const [, when, name] = line.match(/^(\d+(?::[0-5]\d){1,2})\s+(?:[-–—]\s+)?(.+)$/) ?? [];
		const [, noteAt, note] = line.match(/^Note(?:\s+(\d+(?::[0-5]\d){1,2}))?:\s+(.+)$/) ?? [];
		const title = line.match(/^Title:\s+(.+)$/)?.[1];
		if (name) {
			video.chapters.push({ at: seconds(when)!, text: name });
			open = undefined;
		} else if (note) {
			open = { text: note };
			video.notes.push(Object.assign(open, noteAt ? { at: seconds(noteAt) } : {}));
		} else if (title) video.title = unescape(plain(title));
		else if (open) open.text += ` ${line}`;
		else return;
	}
	return asked.length > 0 ? asked : undefined;
}
const unescape = (text: string) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name as string]!);

/** Puts the videos into a page. `page` is what an error calls it. */
export async function placeVideos(html: string, page: string) {
	const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
	const parts = html.split(/(<p>(?:(?!<\/p>)[\s\S])*<\/p>)/);
	for (const [i, part] of parts.entries()) {
		if (i % 2 === 0 || !/youtu|\.(?:m3u8|mp4|m4v|webm|mov|ogv|mp3|m4a|aac|ogg|opus|wav|flac)/i.test(part)) continue;
		const asked = parse(part.slice(3, -4));
		if (!asked) continue;
		// A series is every one of them. Others under each other are only neighbors.
		if (asked.some(({ word }) => word === 'series')) for (const one of asked) one.word = 'series';
		parts[i] = await drawVideos(asked, page, ids);
	}
	return placeMoments(parts.join(''), page);
}

/** [Watch the split](#1:05) plays that moment in the video above it, or in the next one if there's none above. */
function placeMoments(html: string, page: string) {
	if (!/<a\b[^>]*href="#\d+:\d/.test(html)) return html;
	const videos = [...html.matchAll(/<figure class="bp-video[^>]*\sid="([^"]+)"/g)].map(({ 1: id, index }) => ({ id, index }));
	return html.replace(/<a href="#(\d+(?::[0-5]\d){1,2})"[^>]*>([\s\S]*?)<\/a>/g, (_, time: string, text: string, index: number) => {
		const video = videos.findLast((one) => one.index < index) ?? videos[0];
		if (!video) throw new Error(`${page} links to #${time}, but there's no video on that page.`);
		return `<a class="bp-moment" href="#${video.id}@${seconds(time)}">${icon('play')}<span>${text}</span> <time>${time}</time></a>`;
	});
}
