import { getRssString } from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { bookPath, getBooks, hasPage } from '../lib/books';
import { getPapers, paperPath } from '../lib/papers';
import { getPosts } from '../lib/posts';

export async function GET(context: APIContext) {
	const posts = await getPosts();
	const feed = await getRssString({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site!,
		xmlns: { atom: 'http://www.w3.org/2005/Atom' },
		customData: `<language>en</language><atom:link href="${new URL('/rss.xml', context.site)}" rel="self" type="application/rss+xml"/>`,
		items: [
			...posts.map(({ id, data }) => ({
				title: data.title,
				description: data.description,
				pubDate: data.pubDate,
				categories: data.tags,
				link: `/blog/${id}/`,
			})),
			...(await getPapers()).map((paper) => ({
				title: paper.data.title,
				description: paper.data.description,
				pubDate: paper.data.pubDate,
				categories: ['paper'],
				link: paperPath(paper),
			})),
			...(await getBooks()).filter(hasPage).map((book) => ({
				title: `Notes on ${book.data.title}`,
				description: book.data.take,
				pubDate: book.data.pubDate!,
				categories: ['book'],
				link: bookPath(book),
			})),
		].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf()),
	});
	// Only browsers read this line: it makes the feed readable for a person who opens it.
	const styled = feed.replace('?>', '?><?xml-stylesheet type="text/css" href="/rss.css"?>');
	return new Response(styled, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
