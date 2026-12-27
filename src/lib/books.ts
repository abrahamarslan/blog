import { type CollectionEntry, getCollection } from 'astro:content';
import { linkHashtags } from './hashtags';
import { renderMath } from './math';

export type Book = CollectionEntry<'books'>;
export type Status = Book['data']['status'];

export const STATUS: Record<Status, string> = {
	essential: 'Essential',
	recommended: 'Recommended',
	selective: 'Selective',
	read: 'Read',
	reading: 'Reading',
	queued: 'Queued',
	dnf: 'Did not finish',
};

/** Every visible book, the last one finished first. Drafts are only visible in dev. */
export async function getBooks() {
	const books = await getCollection('books', ({ data }) => import.meta.env.DEV || !data.draft);
	const refs = books.map(({ data }) => data.ref);
	const twice = refs.find((ref, i) => refs.indexOf(ref) !== i);
	if (twice) throw new Error(`Two books are called ${twice}.`);
	const undated = books.find((book) => hasPage(book) && !book.data.pubDate);
	if (undated) throw new Error(`${undated.id} needs a pubDate, the day its review went up.`);
	return books.sort(
		(a, b) =>
			(b.data.finished ?? '').localeCompare(a.data.finished ?? '') ||
			Number(a.data.status === 'queued') - Number(b.data.status === 'queued') ||
			sortTitle(a.data.title).localeCompare(sortTitle(b.data.title)),
	);
}

export const bookPath = (book: Book) => `/books/${book.id}/`;

/** A book has a page once there's something on it. */
export const hasPage = ({ body, data }: Book) =>
	Boolean(
		body?.trim() || data.notes.length || data.readIf.length || data.skipIf.length || data.takeaway || data.caveat || data.critique || data.chapters.length,
	);

export const plural = (n: number, one: string) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;

/** "Ada, Grace and 2 more" */
export function authorsOf({ data: { authors } }: Book, most = Infinity) {
	if (authors.length === 0) return 'Author unknown';
	const names = authors.length > most ? [...authors.slice(0, most - 1), `${authors.length - most + 1} more`] : authors;
	return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function familyOf({ data: { authors, family } }: Book) {
	if (family || authors.length === 0) return family ?? '';
	const words = authors[0].replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/i, '').split(/\s+/);
	const particle = words.findIndex((word, i) => i > 0 && /^(de|da|del|della|di|van|von|der|den|la|le|ibn|al)$/i.test(word));
	return (particle > 0 ? words.slice(particle) : words.slice(-1)).join(' ');
}

const plain = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[’']/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
const sortTitle = (title: string) => plain(title).replace(/^(the|a|an) (?=.)/, '');

/** "14 Nov 2026", "Nov 2026" or "2026", whichever is known. */
export function finishedOn(finished: string, precision: 'day' | 'month' = 'day') {
	const [year, month, day] = finished.split('-').map(Number);
	const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC', year: 'numeric' };
	if (month) options.month = 'short';
	if (day && precision === 'day') options.day = 'numeric';
	return new Intl.DateTimeFormat('en-GB', options).format(Date.UTC(year, (month || 1) - 1, day || 1));
}

export const readSoFar = ({ data: { progress } }: Book) => (progress ? Math.min(1, progress.at / progress.of) : 0);

/** What a spine has room for. */
export function shortScore(book: Book) {
	const { status, score, progress } = book.data;
	if (status === 'dnf') return 'DNF';
	if (score !== undefined) return String(score);
	if (status === 'reading') return progress ? `${Math.round(readSoFar(book) * 100)}%` : 'Now';
	return status === 'queued' ? 'Next' : '–';
}

/** Each topic has its own hatching, as each material does on a drawing. There are this many in books.css. */
const HATCHES = 14;
export function hatchesOf(books: Book[]) {
	const topics = [...new Set(books.map(({ data }) => data.topic))].sort();
	return (topic: string) => `--hatch: var(--hatch-${topics.indexOf(topic) % HATCHES})`;
}

/** What the shelf's script needs about each book, in the order of the list on the page. */
export function shelfRecord(book: Book, hatch: string) {
	const { data } = book;
	const page = hasPage(book);
	const state = {
		reading: 'reading now',
		queued: 'not read yet',
		dnf: data.stopped ? `stopped at ${data.stopped}` : 'did not finish',
	}[data.status as string] ?? (data.finished && `read ${finishedOn(data.finished, 'month')}`);
	return {
		title: data.title,
		subtitle: data.subtitle,
		by: authorsOf(book, 3),
		family: familyOf(book),
		topic: data.topic,
		status: data.status,
		name: STATUS[data.status],
		score: data.score,
		short: shortScore(book),
		finished: data.finished,
		pages: data.pages,
		fill: readSoFar(book),
		hatch,
		take: data.take,
		facts: [data.ref, data.tag ?? data.topic, data.pages && `${data.pages.toLocaleString('en')} pages`, state].filter(Boolean),
		href: page ? bookPath(book) : undefined,
		action: data.status === 'reading' ? 'Read the early notes' : data.notes.length > 0 ? `Read ${plural(data.notes.length, 'note')}` : 'Read the review',
		sortTitle: sortTitle(data.title),
		sortFamily: plain(familyOf(book)),
		words: plain([data.title, data.subtitle, data.authors.join(' '), data.topic, data.tag, data.ref, STATUS[data.status]].filter(Boolean).join(' ')),
		isbn: data.isbn,
	};
}
export type ShelfRecord = ReturnType<typeof shelfRecord>;

/** The little Markdown that's allowed in a book's settings: ==highlight==, *emphasis*, `code`, links, #hashtags and $formulas$. */
export function inline(text: string, found?: (hashtag: string) => void) {
	const escape = (part: string) => part.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
	// Code and formulas are set aside first, so nothing inside them is taken for Markdown.
	const kept: string[] = [];
	const keep = (html: string) => `\0${kept.push(html) - 1}\0`;
	const marked = text
		.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${escape(code)}</code>`))
		.replace(/\\([$#])/g, (_, sign) => keep(sign))
		.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g, (_, tex) => keep(renderMath(tex)));
	const html = escape(marked)
		.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|#)[^\s)]+)\)/g, '<a class="bp-link" href="$2">$1</a>')
		.replace(/==(.+?)==/g, '<mark class="bp-mark">$1</mark>')
		.replace(/(^|[\s(“])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
	return linkHashtags(html, found).replace(/\0(\d+)\0/g, (_, i) => kept[Number(i)]);
}

/** Each note with an address of its own: its page number if it has one. */
export function notesOf({ data: { notes } }: Book) {
	const used = new Map<string, number>();
	return notes.map((note, i) => {
		const base = note.page === undefined ? `note-${i + 1}` : `page-${plain(String(note.page)).replaceAll(' ', '-')}`;
		const times = (used.get(base) ?? 0) + 1;
		used.set(base, times);
		return { ...note, id: times > 1 ? `${base}-${times}` : base };
	});
}
