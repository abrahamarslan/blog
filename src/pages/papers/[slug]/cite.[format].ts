import type { APIRoute, GetStaticPaths } from 'astro';
import { type Format, cite } from '../../../lib/cite';
import { type Paper, getPapers } from '../../../lib/papers';

// Real files, so reference managers and people without JavaScript can use them.
export const getStaticPaths = (async () =>
	(await getPapers()).flatMap((paper) =>
		['bib', 'ris'].map((format) => ({ params: { slug: paper.id, format }, props: { paper } })),
	)) satisfies GetStaticPaths;

export const GET: APIRoute<{ paper: Paper }> = ({ props, params, site }) =>
	new Response(`${cite(props.paper, site!)[params.format as Format]}\n`, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
