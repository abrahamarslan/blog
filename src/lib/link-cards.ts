import { getImage } from 'astro:assets';
import { LINK_CARDS } from '../consts';
import kept from '../data/links.json';
import { STATUS, authorsOf, bookPath, getBooks, hasPage, plural } from './books';
import { getPictures } from './images';
import { type KeptLink, linkKey, linksIn, unknownLinks } from './link-key';
import { PAGES } from './pages';
import { describeKind, getPapers, paperPath } from './papers';
import { KINDS, picturePath } from './picture';
import { drawingNumber, getPosts, revisions } from './posts';
import { describeTalk, getTalks, talkPath } from './talks';
import { tagPath } from './tag-path';
import { xCard } from './x';
import { countTags, describeCount, getTagged } from './tags';

/** What a card says about a link. link-cards.ts in src/scripts draws it. */
export interface LinkCard {
	title: string;
	text?: string;
	/** A few titles, for a hashtag. */
	list?: string[];
	/** Along the bottom, each in its own cell. It can be empty. */
	facts: string[];
	picture?: { src: string; w: number; h: number };
	/** It's on another site. */
	out?: true;
}

interface SiteCard extends LinkCard {
	pages?: { title: string; href: string }[];
}

const files = import.meta.glob<string>('../../assets/links/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const short = (text = '', most = 200) => (text.length <= most ? text : `${text.slice(0, text.lastIndexOf(' ', most))}…`);
/** Settings can hold a little Markdown. On a card it's only words. */
const words = (text?: string) => short(text?.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]*>|[*_`\\]/g, ''));

const policies = import.meta.glob<{ title: string; description: string; date?: string }>('../pages/*.mdx', { import: 'frontmatter' });

async function readSite() {
	const cards = new Map<string, SiteCard>();
	for (const post of await getPosts()) {
		cards.set(`/blog/${post.id}/`, { title: post.data.title, text: words(post.data.description), facts: [drawingNumber(post), day.format(revisions(post)[0].date)].filter((fact) => fact !== undefined) });
	}
	for (const paper of await getPapers()) {
		const { ref, title, description } = paper.data;
		cards.set(paperPath(paper), { title, text: words(description), facts: [ref, describeKind(paper)] });
	}
	for (const talk of await getTalks()) {
		cards.set(talkPath(talk), { title: talk.data.title, text: words(talk.data.description), facts: [talk.data.ref, describeTalk(talk)] });
	}
	for (const book of (await getBooks()).filter(hasPage)) {
		const { ref, title, take, status, cover, score } = book.data;
		const made = cover && (await getImage({ src: cover, width: 176, layout: 'none' }));
		cards.set(bookPath(book), {
			title,
			text: words(take) || `By ${authorsOf(book, 3)}.`,
			facts: [ref, STATUS[status], ...(score === undefined ? [] : [`${score}/10`])],
			...(made && { picture: { src: made.src, w: 176, h: Math.round((176 * cover.height) / cover.width) } }),
		});
	}
	for (const { slug, title, kind, thumb, w, h, place } of await getPictures()) {
		cards.set(picturePath(slug), { title, facts: [KINDS[kind].one, ...(place ? [short(place, 32)] : [])], picture: { src: thumb, w, h } });
	}
	const tagged = await getTagged();
	for (const [tag] of countTags(tagged)) {
		const items = tagged.filter(({ tags }) => tags.includes(tag));
		cards.set(tagPath(tag), { title: `#${tag}`, pages: items.slice(0, 4).map(({ title, href }) => ({ title, href })), facts: [describeCount(items)] });
	}
	const totals: Record<string, string> = {
		'/blog/': plural((await getPosts()).length, 'post'),
		'/papers/': plural((await getPapers()).length, 'paper'),
		'/talks/': plural((await getTalks()).length, 'talk'),
		'/tags/': plural(countTags(tagged).length, 'hashtag'),
		'/books/': plural((await getBooks()).length, 'book'),
		'/images/': plural((await getPictures()).length, 'image'),
	};
	for (const [path, { title, intro }] of Object.entries(PAGES)) {
		const total = totals[path];
		cards.set(path, { title, text: intro, facts: total ? [total.startsWith('0 ') ? 'Nothing here yet' : total] : [] });
	}
	for (const [file, read] of Object.entries(policies)) {
		const { title, description, date } = await read();
		cards.set(file.replace('../pages', '').replace('.mdx', '/'), { title, text: description, facts: date ? [`Since ${day.format(new Date(date))}`] : [] });
	}
	return cards;
}
let site: Promise<Map<string, SiteCard>> | undefined;

function fromElsewhere(address: string): LinkCard | undefined {
	const post = xCard(address);
	if (post) return post;
	const key = linkKey(address);
	const link = key && (kept as Record<string, KeptLink | false>)[key];
	if (key && link === undefined) unknownLinks.add(key);
	if (!link || !link.title) return;
	const { title, text, site: name, kind, picture } = link;
	const src = LINK_CARDS.pictures && picture && files[`../../assets/links/${picture.file}`];
	return { title, text, facts: [name ?? new URL(key!).hostname, ...(kind ? [kind] : [])], ...(src && { picture: { src, w: picture.w, h: picture.h } }), out: true };
}

/** A hashtag lists its other pages, and if this is the only one there's nothing to say. */
const without = (card: SiteCard, here: string): LinkCard | undefined => {
	const { pages, ...rest } = card;
	if (!pages) return rest;
	const others = pages.filter(({ href }) => href !== here);
	return others.length > 0 ? { ...rest, list: others.slice(0, 3).map(({ title }) => title) } : undefined;
};

/** The cards for the links on one page, by address. */
export async function cardsFor(html: string, here: string) {
	const cards: Record<string, LinkCard> = {};
	const own = /^https?:\/\/(?:www\.)?techblueprint\.org(?=\/|$)/;
	for (const written of linksIn(html)) {
		if (written in cards) continue;
		const path = written.replace(own, '').replace(/[?#].*$/, '');
		let card: LinkCard | undefined;
		if (path.startsWith('/')) {
			const to = path.replace(/\/?$/, '/');
			const found = to === here ? undefined : (await (site ??= readSite())).get(to);
			card = found && without(found, here);
		} else card = fromElsewhere(written);
		if (card) cards[written.replaceAll('&amp;', '&')] = card;
	}
	// The dev server reads the posts again each time, because they change.
	if (import.meta.env.DEV) site = undefined;
	return Object.keys(cards).length > 0 ? cards : undefined;
}
