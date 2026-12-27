import { type CollectionEntry, getCollection } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

/** Every visible post, newest first. Drafts are only visible in dev. */
export async function getPosts() {
	const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);
	return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

/** Groups posts by year, keeping their order. Dates are UTC, matching FormattedDate. */
export function groupByYear(posts: Post[]) {
	const years = new Map<number, Post[]>();
	for (const post of posts) {
		const year = post.data.pubDate.getUTCFullYear();
		years.set(year, [...(years.get(year) ?? []), post]);
	}
	return [...years];
}

/** "TB-001", for posts that have a number. */
export function drawingNumber({ data }: Post) {
	return data.number ? `TB-${String(data.number).padStart(3, '0')}` : undefined;
}

/** Every version of a post or paper, newest first. The first version is A, and each revision adds a letter. */
export function revisions({ data }: { data: Pick<Post['data'], 'pubDate' | 'revisions'> }) {
	return [{ date: data.pubDate, change: 'First version.' }, ...data.revisions]
		.map((revision, i) => ({ ...revision, letter: String.fromCharCode(65 + i) }))
		.reverse();
}
