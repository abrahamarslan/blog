import { getRssString } from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { getPosts } from '../lib/posts';

export async function GET(context: APIContext) {
	const posts = await getPosts();
	const feed = await getRssString({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site!,
		xmlns: { atom: 'http://www.w3.org/2005/Atom' },
		customData: `<language>en</language><atom:link href="${new URL('/rss.xml', context.site)}" rel="self" type="application/rss+xml"/>`,
		items: posts.map(({ id, data }) => ({
			title: data.title,
			description: data.description,
			pubDate: data.pubDate,
			categories: data.tags,
			link: `/blog/${id}/`,
		})),
	});
	// Only browsers read this line: it makes the feed readable for a person who opens it.
	const styled = feed.replace('?>', '?><?xml-stylesheet type="text/css" href="/rss.css"?>');
	return new Response(styled, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
