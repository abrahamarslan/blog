/**
 * Slides, or a PDF, that can be read on the page. In Markdown, on a line of its own:
 *
 *   [slides](offline "Offline first")     src/content/slides/offline.yaml, or .json
 *   [slides](/talks/offline.pdf)          a PDF in public/talks/ or public/papers/
 *
 * Without JavaScript, the slides still go sideways under a finger and the words are underneath.
 * src/scripts/deck.ts works the buttons, and src/scripts/deck-pdf.ts draws the pages of a PDF.
 */
import { getCollection } from 'astro:content';
import { SLIDES } from '../consts';
import { type Icon, icon } from './icons';
import { coverPath, readPdf } from './pdf-pages';
import { alongBar, evenly } from './sheets';
import { type DeckData, drawSlide, readSlide, slideWords } from './slides';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface Asked {
	/** A file in src/content/slides/ without its ending, or the address of a PDF. */
	source: string;
	/** What it's called on the page. */
	name?: string;
	/** It's beside another one, whose tab names it, so it needs no header. */
	bare?: boolean;
	/** How long the talk is, for Rehearse. */
	minutes?: number;
}

export async function findDeck(name: string, page: string): Promise<DeckData> {
	const decks = await getCollection('slides');
	const deck = decks.find(({ id }) => id === name.replace(/\.(ya?ml|json)$/, ''));
	if (!deck) throw new Error(`${page} shows the slides "${name}", but there's no src/content/slides/${name}.yaml.`);
	return deck.data;
}
export const isPdf = (source: string) => /\.pdf$/i.test(source);
/** The first slide, for a list of talks. */
export async function firstOf(source: string, page: string) {
	if (isPdf(source)) {
		const { shapes } = await readPdf(source, page);
		return { ratio: shapes[0], html: `<img src="${escape(coverPath(source))}" alt="" loading="lazy" decoding="async">` };
	}
	const deck = await findDeck(source, page);
	return { ratio: ratioOf(deck), html: drawSlide(deck, 0) };
}
export async function wordsOf(source: string, page: string) {
	return isPdf(source) ? (await readPdf(source, page)).names.join(' ') : (await findDeck(source, page)).slides.map(slideWords).join(' ');
}
const ratioOf = ({ size }: DeckData) => (size === 'A4' ? 210 / 297 : 16 / 9);

const tool = (act: string, name: Icon, label: string, more = '') => `<button type="button" data-do="${act}"${more}>${icon(name)}<span>${label}</span></button>`;
/** The second half of a label goes where there's no room for it. */
const long = (short: string, rest: string) => `${short}<i> ${rest}</i>`;

const PENS: [string, Icon, string][] = [
	['pen', 'draw', 'Pencil'],
	['mark', 'marker', 'Marker'],
	['box', 'box', 'Box'],
	['rub', 'eraser', 'Eraser'],
];

export async function drawDeck({ source, name, bare, minutes }: Asked, page: string, ids: Set<string>) {
	const pdf = isPdf(source) ? await readPdf(source, page) : undefined;
	const deck = pdf ? undefined : await findDeck(source, page);
	const base = source.split('/').at(-1)!.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-').toLowerCase();
	let id = base;
	for (let n = 2; ids.has(`slides-${id}`); n++) id = `${base}-${n}`;
	ids.add(`slides-${id}`);

	const called = name ?? deck?.name ?? pdf?.title ?? 'PDF';
	const shapes = pdf?.shapes ?? deck!.slides.map(() => ratioOf(deck!));
	const names = pdf?.names ?? deck!.slides.map(({ title, top }, i) => title || top || `Slide ${i + 1}`);
	const count = shapes.length;
	const thing = pdf || deck!.size === 'A4' ? 'page' : 'slide';
	const noted = deck?.slides.some(({ note }) => note);
	const pages = shapes.map((shape, i) => {
		const inside = deck ? drawSlide(deck, i) : i === 0 ? `<img src="${escape(coverPath(source))}" alt="The first page" decoding="async">` : '';
		const note = deck?.slides[i].note;
		return (
			`<li id="${id}-${i + 1}" data-name="${escape(names[i])}"${note ? ` data-note="${escape(note)}"` : ''} style="--r:${shape.toFixed(4)}">` +
			`<div class="pg">${inside}<svg class="ink" viewBox="0 0 1000 ${Math.round(1000 / shape)}" aria-hidden="true"></svg></div>` +
			`<a class="pick" href="#${id}-${i + 1}"><b>${i + 1}</b> ${escape(names[i])}</a></li>`
		);
	});
	const file = pdf ? escape(source) : '';
	const menu = [
		tool('link', 'link', `Copy a link to this ${thing}`),
		pdf ? `<a href="${file}" target="_blank">${icon('file')}<span>Open the PDF</span></a>` : tool('save', 'download', 'Save as PDF'),
		...(pdf && SLIDES.draw ? [tool('draw', 'draw', 'Draw on it', ' aria-pressed="false"')] : []),
		...(pdf ? [tool('turn', 'turn', 'Turn it'), tool('dim', 'moon', 'Dark paper', ' aria-pressed="false"')] : []),
		...(deck && deck.size !== 'A4' ? [tool('rehearse', 'timer', 'Rehearse')] : []),
	];
	const tools =
		(count > 1 ? tool('all', 'grid', long('All', `${thing}s`), ' aria-pressed="false"') : '') +
		tool('find', 'search', 'Find', ' aria-expanded="false"') +
		(pdf ? tool('zoom', 'zoom', 'Bigger') : SLIDES.draw ? tool('draw', 'draw', 'Draw', ' aria-pressed="false"') : '') +
		tool('show', 'whole', long('Full', 'screen')) +
		tool('more', 'more', 'More', ' aria-expanded="false"');

	return (
		`<section class="bp-deck not-prose" id="slides-${id}" data-id="${id}" data-thing="${thing}"${pdf ? ` data-pdf="${file}"` : ''}${minutes ? ` data-minutes="${minutes}"` : ''}${count > 60 ? ' data-many' : ''} data-name="${escape(called)}" style="--r:${Math.max(...shapes).toFixed(4)};--tall:${Math.min(...shapes).toFixed(4)}" aria-label="${escape(called)}, ${count} ${thing}${count === 1 ? '' : 's'}">` +
		(bare ? '' : `<header><b>${escape(called)}</b><span>${count} ${thing}${count === 1 ? '' : 's'}</span></header>`) +
		`<div class="stage" tabindex="0" role="group" aria-label="${thing === 'slide' ? 'The slides' : 'The pages'}"><ol>${pages.join('')}</ol></div>` +
		`<div class="pens" role="group" aria-label="Pens" hidden>${PENS.map(([key, mark, label]) => `<button type="button" data-pen="${key}" aria-pressed="false">${icon(mark)}<span>${label}</span></button>`).join('')}${tool('undo', 'undo', 'Undo')}${tool('clear', 'trash', 'Clear')}</div>` +
		`<div class="where"><p><b data-n>1</b> <span data-called>${escape(names[0])}</span></p>${count > 1 ? alongBar(thing, evenly(count)) : ''}<button class="leave" type="button" data-do="show" aria-label="Leave full screen">${icon('part', 20)}</button></div>` +
		`<form class="find" role="search" hidden><input type="search" aria-label="Find in the ${thing}s" placeholder="Find a word" autocomplete="off" enterkeyhint="search"><span role="status"></span><button type="button" data-do="hit-back" aria-label="Previous match">${icon('up', 20)}</button><button type="submit" aria-label="Next match">${icon('down', 20)}</button></form>` +
		`<div class="tools" role="group" aria-label="What you can do">${tools}<div class="menu" hidden>${menu.join('')}</div></div>` +
		(noted ? `<details class="bp-mine"${SLIDES.notes === 'open' ? ' open' : ''}><summary>${icon('note')}<b>Note</b><span class="peek" dir="auto" aria-hidden="true">${escape(deck!.slides[0].note)}</span>${icon('down')}</summary><div class="note"><p>${escape(deck!.slides[0].note || NONE)}</p></div></details>` : '') +
		(deck ? `<details class="bp-mine read"><summary>${icon('spoken')}<b>Read it as text</b><span class="peek"></span>${icon('down')}</summary><ol data-again>${deck.slides.map((slide) => `<li>${readSlide(slide)}</li>`).join('')}</ol></details>` : `<noscript><p class="plain"><a href="${file}">Open the PDF</a></p></noscript>`) +
		`</section>`
	);
}
export const NONE = 'Nothing to add to this one.';

/** Puts the slides into a page. `page` is what an error calls it. */
export async function placeDecks(html: string, page: string) {
	if (!/>slides<\/a>/i.test(html)) return html;
	const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
	const parts = html.split(/(<p>\s*<a\b[^>]*>slides<\/a>\s*<\/p>)/i);
	for (let i = 1; i < parts.length; i += 2) {
		const source = /\shref="([^"]+)"/.exec(parts[i])![1];
		const title = /\stitle="([^"]*)"/.exec(parts[i])?.[1].replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
		if (/^https?:/.test(source)) continue;
		parts[i] = await drawDeck({ source, name: title }, page, ids);
	}
	return parts.join('');
}
