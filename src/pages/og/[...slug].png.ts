import type { APIRoute, GetStaticPaths } from 'astro';
import { AUTHOR, SITE_DESCRIPTION, TAGLINE } from '../../consts';
import { drawCard } from '../../lib/card';
import { drawingNumber, getPosts, revisions } from '../../lib/posts';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const getStaticPaths = (async () => {
	const posts = (await getPosts()).map((post) => {
		const [latest] = revisions(post);
		const number = drawingNumber(post);
		return {
			params: { slug: post.id },
			props: {
				label: [number && `DWG ${number}`, `REV ${latest.letter}`].filter(Boolean).join(' · '),
				title: post.data.title,
				description: post.data.description,
				note: `${AUTHOR} · ${day.format(latest.date)}`,
			},
		};
	});
	const site = { label: 'TECHBLUEPRINT', title: TAGLINE, description: SITE_DESCRIPTION, note: AUTHOR };
	return [...posts, { params: { slug: 'site' }, props: site }];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
	new Response(new Uint8Array(await drawCard(props as Parameters<typeof drawCard>[0])), {
		headers: { 'Content-Type': 'image/png' },
	});
