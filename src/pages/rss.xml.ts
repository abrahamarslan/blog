import { getRssString } from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { bookPath, getBooks, hasPage } from '../lib/books';
import { getPapers, paperPath } from '../lib/papers';
import { getTalks, talkPath } from '../lib/talks';
import { tagsOf } from '../lib/tags';
import { getPosts } from '../lib/posts';

const withTags = <T extends Parameters<typeof tagsOf>[0]>(entries: T[]) => Promise.all(entries.map(async (entry) => ({ entry, tags: await tagsOf(entry) })));

export async function GET(context: APIContext) {
	const posts = await getPosts();
	const feed = await getRssString({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site!,
		xmlns: { atom: 'http://www.w3.org/2005/Atom' },
		customData: `<language>en</language><atom:link href="${new URL('/rss.xml', context.site)}" rel="self" type="application/rss+xml"/>`,
		items: [
			...(await withTags(posts)).map(({ entry: { id, data }, tags }) => ({
				title: data.title,
				description: data.description,
				pubDate: data.pubDate,
				categories: tags,
				link: `/blog/${id}/`,
			})),
			...(await withTags(await getPapers())).map(({ entry: paper, tags }) => ({
				title: paper.data.title,
				description: paper.data.description,
				pubDate: paper.data.pubDate,
				categories: ['paper', ...tags],
				link: paperPath(paper),
			})),
			...(await withTags(await getTalks())).map(({ entry: talk, tags }) => ({
				title: talk.data.title,
				description: talk.data.description,
				pubDate: talk.data.pubDate,
				categories: ['talk', ...tags],
				link: talkPath(talk),
			})),
			...(await withTags((await getBooks()).filter(hasPage))).map(({ entry: book, tags }) => ({
				title: `Notes on ${book.data.title}`,
				description: book.data.take,
				pubDate: book.data.pubDate!,
				categories: ['book', ...tags],
				link: bookPath(book),
			})),
		].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf()),
	});
	// Only browsers read this line: it makes the feed readable for a person who opens it.
	const styled = feed.replace('?>', '?><?xml-stylesheet type="text/css" href="/rss.css"?>');
	return new Response(styled, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
