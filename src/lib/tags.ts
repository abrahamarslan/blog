import { markdownToHtml, mdxToJs } from 'satteri';
import { type Book, STATUS, authorsOf, bookPath, getBooks, hasPage, inline } from './books';
import { hashtagPlugin } from './hashtags';
import { getPictures } from './images';
import { type Paper, describeKind, getPapers, paperPath } from './papers';
import { type Picture, picturePath } from './picture';
import { type Post, getPosts } from './posts';
import { type Talk, describeTalk, getTalks, talkPath } from './talks';

const options = { features: { math: true }, mdastPlugins: [hashtagPlugin] };
const read = new Map<string, Promise<string[]>>();

/** The hashtags typed in the text, found by the same plugin that links them. */
function typedIn({ body, filePath }: Post | Paper | Book | Talk) {
	if (!body?.includes('#')) return [];
	const mdx = filePath?.endsWith('.mdx') ?? false;
	const key = `${mdx}${body}`;
	const found = read.get(key) ?? Promise.resolve(mdx ? mdxToJs(body, options) : markdownToHtml(body, options)).then(({ data }) => (data as { hashtags?: string[] }).hashtags ?? []);
	read.set(key, found);
	return found;
}

/** Everything in a book's settings that can hold a hashtag. */
function typedInSettings({ data }: Book) {
	const found: string[] = [];
	const texts = [data.update, ...data.readIf, ...data.skipIf, data.takeaway?.text, data.caveat?.text, data.critique, ...data.notes.flatMap(({ quote, note, applied }) => [quote, note, applied])];
	for (const text of texts) if (text?.includes('#')) inline(text, (slug) => found.push(slug));
	return found;
}

/** A page's hashtags: the ones in its settings, then the ones in its text. */
export async function tagsOf(entry: Post | Paper | Book | Talk) {
	return [...new Set([...entry.data.tags, ...(entry.collection === 'books' ? typedInSettings(entry) : []), ...(await typedIn(entry))])];
}

export interface Tagged {
	href: string;
	title: string;
	description?: string;
	date: Date;
	tags: string[];
	kind: 'post' | 'paper' | 'talk' | 'book' | 'picture';
	/** Pictures are shown as themselves. */
	picture?: Picture;
	/** What it is, when it isn't a post. */
	label?: string;
	draft: boolean;
}

/** Everything with a page and a hashtag, newest first. */
export async function getTagged(): Promise<Tagged[]> {
	const posts = (await getPosts()).map(async (post) => ({
		href: `/blog/${post.id}/`,
		title: post.data.title,
		description: post.data.description,
		date: post.data.pubDate,
		tags: await tagsOf(post),
		kind: 'post' as const,
		draft: post.data.draft,
	}));
	const papers = (await getPapers()).map(async (paper) => ({
		href: paperPath(paper),
		title: paper.data.title,
		description: paper.data.description,
		date: paper.data.pubDate,
		tags: await tagsOf(paper),
		kind: 'paper' as const,
		label: describeKind(paper),
		draft: paper.data.draft,
	}));
	const talks = (await getTalks()).map(async (talk) => ({
		href: talkPath(talk),
		title: talk.data.title,
		description: talk.data.description,
		date: talk.data.pubDate,
		tags: await tagsOf(talk),
		kind: 'talk' as const,
		label: describeTalk(talk),
		draft: talk.data.draft,
	}));
	const books = (await getBooks()).filter(hasPage).map(async (book) => ({
		href: bookPath(book),
		title: book.data.title,
		description: book.data.take ?? `By ${authorsOf(book, 3)}.`,
		date: book.data.pubDate!,
		tags: await tagsOf(book),
		kind: 'book' as const,
		label: `Book, ${STATUS[book.data.status].toLowerCase()}`,
		draft: book.data.draft,
	}));
	const pictures = (await getPictures()).map(async (picture) => ({
		href: picturePath(picture.slug),
		title: picture.title,
		date: new Date(picture.date ?? 0),
		tags: picture.tags,
		kind: 'picture' as const,
		picture,
		draft: picture.draft,
	}));
	const all: Tagged[] = await Promise.all([...posts, ...papers, ...talks, ...books, ...pictures]);
	return all.filter(({ tags }) => tags.length > 0).sort((a, b) => b.date.valueOf() - a.date.valueOf());
}

/** Every hashtag and how many pages have it, in alphabetical order. */
export function countTags(items: Tagged[]) {
	const counts = new Map<string, number>();
	for (const tag of items.flatMap(({ tags }) => tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
	return [...counts].sort(([a], [b]) => a.localeCompare(b));
}

/** "2 posts and 1 book" */
export function describeCount(items: Tagged[]) {
	const parts = (['post', 'paper', 'talk', 'book', 'picture'] as const).flatMap((kind) => {
		const n = items.filter((item) => item.kind === kind).length;
		return n ? `${n} ${kind}${n === 1 ? '' : 's'}` : [];
	});
	return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join('');
}
