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
import { deckHtml, ratioOf } from './deck-html';
import { coverPath, readPdf } from './pdf-pages';
import { type DeckData, drawSlide, slideWords } from './slides';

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

export async function drawDeck({ source, name, bare, minutes }: Asked, page: string, ids: Set<string>) {
	const pdf = isPdf(source) ? { ...(await readPdf(source, page)), url: source, cover: coverPath(source) } : undefined;
	const deck = pdf ? undefined : await findDeck(source, page);
	const base = source.split('/').at(-1)!.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-').toLowerCase();
	let id = base;
	for (let n = 2; ids.has(`slides-${id}`); n++) id = `${base}-${n}`;
	ids.add(`slides-${id}`);
	return deckHtml({ id, name, bare, minutes, deck, pdf });
}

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
