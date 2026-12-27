import type { APIRoute } from 'astro';
import { cite } from '../../lib/cite';
import { getPapers } from '../../lib/papers';

export const GET: APIRoute = async ({ site }) => {
	const papers = (await getPapers()).filter(({ data }) => !data.supersededBy);
	return new Response(`${papers.map((paper) => cite(paper, site!).bib).join('\n\n')}\n`, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
};
