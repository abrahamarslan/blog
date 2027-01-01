import type { APIRoute, GetStaticPaths } from 'astro';
import type { Format } from '../../../lib/cite';
import { type Talk, citeTalk, getTalks } from '../../../lib/talks';

export const getStaticPaths = (async () =>
	(await getTalks()).flatMap((talk) => ['bib', 'ris'].map((format) => ({ params: { slug: talk.id, format }, props: { talk } })))) satisfies GetStaticPaths;

export const GET: APIRoute<{ talk: Talk }> = ({ props, params, site }) =>
	new Response(`${citeTalk(props.talk, site!)[params.format as Format]}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
