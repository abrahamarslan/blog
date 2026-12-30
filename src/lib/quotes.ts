import { QUOTES } from '../consts';
import { authorsOf, bookPath, getBooks, hasPage, inline } from './books';
import { Mistake, buttons, escape, mistake, settings } from './frame';
import { alongBar, evenly, myNote } from './sheets';
import { icon } from './icons';
import { WRITTEN, unpack } from './quote-block';

/**
 * Quotes from a book, a paper, a talk or a page, each with where it was and what you make of it.
 *
 * ```quotes title="Designing Data-Intensive Applications" by="Martin Kleppmann" pages=562
 * p. 19 | Reliable systems
 * > One common reason for degradation is ==increased load==.
 * + Load is never one number.
 *
 * p. 79 | Storage
 * > The next one.
 * ```
 *
 * A quote starts after an empty line. The line above it says where it's from, in any order: a page, a time,
 * *the work*, by somebody, a link, and anything else is the chapter. `>` is what they said, `+` is your note,
 * and ==this== is the part the note is about. One quote is a single sheet, and several are a stack.
 *
 * In the settings, `book=` and a file name from src/content/books fills in the title, the author, the
 * edition and the pages, and links to the review. The others are `edition`, `link`, `length` for a talk, `look` and `notes`.
 */

interface Quote {
	/** "p. 79", "pp. 154–155" or "34:18" */
	at?: string;
	/** How far in, and of how much, in pages or seconds. */
	from?: number;
	to?: number;
	of?: number;
	place: string[];
	work?: string;
	by?: string;
	link?: string;
	said: string[];
	note: string[];
}

const LINK = /^(https?:\/\/|\/(?!\/))\S+$/;
const PAGE = /^(?:(pp?|loc)\.?\s*)?([\d,]+|[ivxlc]+)(?:\s*[-–—]\s*([\d,]+|[ivxlc]+))?(?:\s+of\s+([\d,]+))?$/i;
const TIME = /^((?:\d+:)?\d{1,2}:\d{2})(?:\s+of\s+((?:\d+:)?\d{1,2}:\d{2}))?$/;
const count = (text?: string) => (text && /^[\d,]+$/.test(text) ? Number(text.replaceAll(',', '')) : undefined);
const seconds = (time: string) => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

/** The line above a quote. */
function readSource(line: string): Omit<Quote, 'said' | 'note'> {
	const source: Omit<Quote, 'said' | 'note'> = { place: [] };
	for (const part of line.split(/\s+\|\s+/).map((text) => text.trim())) {
		if (!part) continue;
		const page = PAGE.exec(part);
		const time = TIME.exec(part);
		if (LINK.test(part)) source.link = part;
		else if (time) Object.assign(source, { at: time[1], from: seconds(time[1]), of: time[2] && seconds(time[2]) });
		// A word such as "mix" is only a page number with a p. in front of it.
		else if (page && (page[1] || count(page[2]) !== undefined)) {
			const [, unit, from, to, of] = page;
			source.at = `${unit?.toLowerCase() === 'loc' ? 'loc.' : to ? 'pp.' : 'p.'} ${from}${to ? `–${to}` : ''}`;
			Object.assign(source, { from: count(from), to: count(to), of: count(of) });
		} else if (/^\*[^*]+\*$/.test(part)) source.work = part.slice(1, -1);
		else if (/^by\s+\S/i.test(part)) source.by = part.slice(3).trim();
		else source.place.push(part);
	}
	return source;
}

function read(text: string) {
	const quotes: Quote[] = [];
	for (const block of text.replace(/\r/g, '').split(/\n[ \t]*\n/)) {
		const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
		if (lines.length === 0) continue;
		const quote: Quote = { ...readSource(/^[>+]/.test(lines[0]) ? '' : lines.shift()!), said: [], note: [] };
		let open = false;
		for (const line of lines) {
			if (line.startsWith('>')) {
				const words = line.slice(1).trim();
				// An empty > starts a paragraph, and a \ at the end keeps a line where it is, as in a poem.
				if (!words) open = false;
				else if (open) {
					const last = quote.said.pop()!;
					quote.said.push(last.endsWith('\\') ? `${last.slice(0, -1).trimEnd()}\n${words}` : `${last} ${words}`);
				} else quote.said.push(words);
				open = Boolean(words);
			} else if (line.startsWith('+')) {
				const words = line.slice(1).trim();
				if (words) quote.note.push(words);
			} else throw new Mistake(`“${line}” needs a > in front if they said it, a + if you did, or an empty line above it if it’s where the next quote is from.`);
		}
		if (quote.said.length === 0) throw new Mistake(`${quote.note.length > 0 ? 'A note' : `“${block.trim().split('\n')[0]}”`} has no quote with it. Add a line that starts with >.`);
		if (quote.note.length === 0 && quote.said.some((words) => /==.+?==/.test(words))) throw new Mistake(`“${/==(.+?)==/.exec(quote.said.join(' '))![1]}” is marked for a note, but there’s no line that starts with +.`);
		if (quote.of && (quote.to ?? quote.from ?? 0) > quote.of) throw new Mistake(`“${quote.at}” is past the end.`);
		quotes.push(quote);
	}
	if (quotes.length === 0) throw new Mistake('There are no quotes in it.');
	return quotes;
}

/* ---------- As HTML ---------- */
/** Somebody else's #hashtag, or one in a note, doesn't file the page under it. */
const line = (text: string) =>
	inline(text)
		.replace(/<a class="bp-link bp-hash"[^>]*>(.*?)<\/a>/g, '$1')
		.replace(/\*\*(?=\S)(.+?)\*\*/g, '<b>$1</b>')
		.replace(/<mark class="bp-mark">(.*?)<\/mark>/g, '<span class="about">$1</span>')
		.replaceAll('\n', '<br>');
const plain = (text: string) =>
	line(text)
		.replace(/<br>/g, ' ')
		.replace(/<[^>]+>/g, '');

interface Heading {
	title: string;
	by?: string;
	/** Page numbers only mean something in one edition. */
	edition?: string;
	link?: string;
}

function drawOne(quote: Quote, i: number, all: number, id: string, heading: Heading, openNotes: boolean) {
	const { at, place, work, by, said, note } = quote;
	const own = `${id}-${i + 1}`;
	const link = quote.link ?? (heading.link?.startsWith('http') ? heading.link : undefined);
	// A quote with an author of its own isn't from what the whole stack is called.
	const cite = [by ?? (work ? '' : heading.by), work ?? (by ? '' : heading.title), work || by ? '' : heading.edition, ...place, at].filter(Boolean).map((part) => part!.replace(/[*`]/g, ''));
	const from = [work && `<cite dir="auto">${line(work)}</cite>`, by && `<span dir="auto">${line(by)}</span>`, ...place.map((part) => `<span dir="auto">${line(part)}</span>`)].filter(Boolean).join(' ');
	const copies = `<button class="bp-action copies" type="button" data-cite="${escape([cite.join(', '), link?.startsWith('http') ? link : ''].filter(Boolean).join('\n'))}">Copy</button>`;
	const where = all > 1 || at ? `<a class="no" href="#${own}" title="Copy a link to this quote">${at ? escape(at) : i + 1}</a>` : '';
	// The heading has the link when it's the same for all of them.
	const out = quote.link ? `<a class="out" href="${escape(quote.link)}" aria-label="Read it where it’s from">${icon(quote.link.startsWith('/') ? 'on' : 'out')}</a>` : '';
	// With nothing to say about where it's from, there's no bar for the button. It goes at the top, as on code.
	const bar = from || where || out || all > 1;
	const html =
		`<li id="${own}" style="--i:${all - i}"><blockquote class="said"${link?.startsWith('http') ? ` cite="${escape(link)}"` : ''}>${said.map((words) => `<p dir="auto">${line(words)}</p>`).join('')}</blockquote>` +
		(bar ? `<div class="from">${where}<span class="place">${from}</span>${out}${copies}</div>` : '') +
		(note.length > 0
			? myNote(plain(note[0]), note.map((words) => `<p dir="auto">${line(words)}</p>`).join(''), openNotes)
			: '') +
		'</li>';
	return { html, copies: bar ? '' : copies };
}

/** Where each quote is on the ruler, from 0 to 100. True to scale if every one has a page and the end is known. */
function placesOf(quotes: Quote[], total?: number) {
	const known = quotes.map(({ from, of }) => (from !== undefined && (total ?? of) ? from / (total ?? of)! : NaN));
	const same = total || new Set(quotes.map(({ of }) => of)).size === 1;
	const toScale = same && known.every((n) => n >= 0 && n <= 1);
	return toScale ? known.map((n) => n * 100) : evenly(quotes.length);
}

async function draw(source: string, meta: string, used: Set<string>, page: string) {
	const set = settings(meta);
	const heading: Heading = { title: set.title ?? '', by: set.by, edition: set.edition, link: set.link };
	let total = count(set.pages) ?? (set.length && TIME.test(set.length) ? seconds(set.length) : undefined);
	if (set.book) {
		const books = await getBooks();
		const book = books.find(({ id }) => id === set.book);
		if (!book) throw new Mistake(`There’s no src/content/books/${set.book}.md${import.meta.env.DEV ? '' : ', or it’s a draft'}. The ones there are ${books.map(({ id }) => id).join(', ')}.`);
		heading.title ||= book.data.title;
		heading.by ??= authorsOf(book, 3);
		heading.edition ??= book.data.edition;
		total ??= book.data.pages;
		if (hasPage(book) && book.id !== page) heading.link ??= bookPath(book);
	}
	if (heading.link && !LINK.test(heading.link)) throw new Mistake('Its link has to start with https:// or /.');
	const quotes = read(source);
	if (!heading.title && quotes.length === 1) {
		// A single quote can say it all on its own line.
		heading.title = quotes[0].work ?? '';
		heading.by ??= quotes[0].by;
		heading.link ??= quotes[0].link;
		if (heading.title) Object.assign(quotes[0], { work: undefined, by: undefined, link: undefined });
	}
	if (!heading.title) throw new Mistake('It has no title. Start it with ```quotes title="What they’re from".');
	const past = total && quotes.find(({ from, to, of }) => !of && (to ?? from ?? 0) > total);
	if (past) throw new Mistake(`“${past.at}” is past the end. The whole thing is ${set.length ?? `${total} pages`}.`);
	const look = set.look ?? QUOTES.look;
	if (!['cards', 'list'].includes(look)) throw new Mistake(`look can be cards or list, not ${look}.`);

	const name = `quotes-${heading.title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'one'}`;
	let id = name;
	for (let n = 2; used.has(id); n++) id = `${name}-${n}`;
	used.add(id);

	const { title, by, edition, link } = heading;
	const n = quotes.length;
	const outside = link?.startsWith('http');
	const called = `${link ? `<a class="bp-link" href="${escape(link)}">${escape(title)}</a>` : escape(title)}`;
	const drawn = quotes.map((quote, i) => drawOne(quote, i, n, id, { ...heading, link: outside ? link : undefined }, (set.notes ?? QUOTES.notes) === 'open'));
	const items = drawn.map(({ html }) => html).join('');
	const bar = `<figcaption><a class="no" href="#${id}" aria-label="Copy a link to ${n > 1 ? 'these quotes' : 'this quote'}" title="Copy a link to ${n > 1 ? 'these quotes' : 'this'}">${icon('quote')}</a><b><span dir="auto">${called}</span>${by || edition ? `<small>${[by, edition].filter(Boolean).map((part) => `<span dir="auto">${escape(part!)}</span>`).join(' ')}</small>` : ''}</b>${n > 1 ? `<span class="acts">${buttons({ cards: 'Cards', list: 'List' })}</span>` : drawn[0].copies}</figcaption>`;
	if (n === 1) return `<figure class="bp-frame bp-quotes" id="${id}">${bar}<ol>${items}</ol></figure>`;

	const places = placesOf(quotes, total);
	return (
		`<figure class="bp-frame bp-quotes" id="${id}" data-look="${look}" data-left="${Math.min(2, n - 1)}" style="--n:${n}">${bar}` +
		`<div class="deck"><ol>${items}</ol><div class="stops" aria-hidden="true">${'<i></i>'.repeat(n)}</div></div>` +
		`${alongBar('quote', places)}</figure>`
	);
}

/* ---------- On a page ---------- */
/** Draws a page's quotes. `page` is its file name. */
export async function placeQuotes(html: string, page: string) {
	const used = new Set<string>();
	let placed = '';
	let from = 0;
	for (const found of html.matchAll(WRITTEN)) {
		const { source, meta } = unpack(found[1]);
		const drawn = await draw(source, meta, used, page).catch((error) => mistake(error, 'set of quotes', settings(meta).title ?? 'Quotes'));
		placed += html.slice(from, found.index) + drawn;
		from = found.index + found[0].length;
	}
	return placed + html.slice(from);
}
