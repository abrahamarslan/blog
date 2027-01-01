import { MENU } from '../consts';
import { bookPath, getBooks, hasPage } from './books';
import { getPictures } from './images';
import { getPapers, paperPath } from './papers';
import { picturePath } from './picture';
import { getPosts } from './posts';
import { countTags, getTagged } from './tags';
import { getTalks, talkPath } from './talks';

/** Every section, in the order the index lists them. `name` is how the bar writes it. */
export const SECTIONS = [
	{ href: '/blog/', name: 'posts', title: 'Posts', about: 'How things are designed, and why.' },
	{ href: '/papers/', name: 'papers', title: 'Papers', about: 'My research, and how to cite it.' },
	{ href: '/talks/', name: 'talks', title: 'Talks', about: 'Slides, recordings and questions.' },
	{ href: '/books/', name: 'books', title: 'Books', about: 'What I’ve read, and what it changed.' },
	{ href: '/images/', name: 'images', title: 'Images', about: 'Places, drawings, and work by others.' },
	{ href: '/tags/', name: 'tags', title: 'Tags', about: 'Everything here, by subject.' },
	{ href: '/about/', name: 'about', title: 'About', about: 'Who I am, and how to write to me.' },
] as const;
export type SectionPath = (typeof SECTIONS)[number]['href'];

/** Pages that aren't in the index, but still say where you are. */
const OTHERS = ['license', 'privacy', 'rss', 'terms', 'wall'].map((name) => ({ href: `/${name}/`, name }));

/** The section a page is in. The home page and the 404 aren't in one. */
export const whereIs = (path: string) => [...SECTIONS, ...OTHERS].find(({ href }) => path.startsWith(href));

interface Newest {
	section: SectionPath;
	href: string;
	title: string;
	kind: string;
	date: Date;
	/** What it looks like, when it looks like something. */
	cover?: ImageMetadata;
	picture?: string;
}

async function look() {
	const [posts, papers, talks, books, pictures, tagged] = await Promise.all([getPosts(), getPapers(), getTalks(), getBooks(), getPictures(), getTagged()]);
	const counts: Partial<Record<SectionPath, number>> = {
		'/blog/': posts.length,
		'/papers/': papers.length,
		'/talks/': talks.length,
		'/books/': books.length,
		'/images/': pictures.length,
		'/tags/': countTags(tagged).length,
	};
	const all: Newest[] = [
		...posts.map(({ id, data }) => ({ section: '/blog/' as const, href: `/blog/${id}/`, title: data.title, kind: 'Post', date: data.pubDate })),
		...papers.map((paper) => ({ section: '/papers/' as const, href: paperPath(paper), title: paper.data.title, kind: 'Paper', date: paper.data.pubDate })),
		...talks.map((talk) => ({ section: '/talks/' as const, href: talkPath(talk), title: talk.data.title, kind: 'Talk', date: talk.data.pubDate })),
		...books.filter(hasPage).map((book) => ({ section: '/books/' as const, href: bookPath(book), title: book.data.title, kind: 'Book', date: book.data.pubDate!, cover: book.data.cover })),
		...pictures.filter(({ date }) => date).map(({ slug, title, date, thumb }) => ({ section: '/images/' as const, href: picturePath(slug), title, kind: 'Image', date: new Date(date!), picture: thumb })),
	];
	return { counts, newest: MENU.newest ? all.sort((a, b) => b.date.valueOf() - a.date.valueOf())[0] : undefined };
}

let looked: ReturnType<typeof look> | undefined;
/** How much is in each section, and what was added last. It's the same on every page, so a build counts once. */
export const getMenu = () => (import.meta.env.DEV ? look() : (looked ??= look()));
