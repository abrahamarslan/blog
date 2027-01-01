import type { APIRoute, GetStaticPaths } from 'astro';
import { type Talk, calendarFor, comingOf, getTalks } from '../../../lib/talks';

// Only for a talk that's still to come.
export const getStaticPaths = (async () =>
	(await getTalks()).filter((talk) => comingOf(talk).length > 0).map((talk) => ({ params: { slug: talk.id }, props: { talk } }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ talk: Talk }> = ({ props, site }) => new Response(calendarFor(props.talk, site!), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
