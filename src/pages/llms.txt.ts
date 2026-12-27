import type { APIRoute } from 'astro';
import { AUTHOR, SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { getPapers, paperPath } from '../lib/papers';
import { getPosts } from '../lib/posts';

/** A plain list of what's here, for language models. See https://llmstxt.org. */
export const GET: APIRoute = async ({ site }) => {
	const url = (path: string) => new URL(path, site).href;
	const posts = await getPosts();
	const papers = await getPapers();
	const lines = [
		`# ${SITE_TITLE}`,
		`> ${SITE_DESCRIPTION} Written by ${AUTHOR}.`,
		`## Posts\n\n${posts.map(({ id, data }) => `- [${data.title}](${url(`/blog/${id}/`)}): ${data.description}`).join('\n')}`,
		...(papers.length > 0 ? [`## Papers\n\n${papers.map((paper) => `- [${paper.data.title}](${url(paperPath(paper))}): ${paper.data.description}`).join('\n')}`] : []),
		`## More\n\n- [About](${url('/about/')}): Who writes this.\n- [RSS](${url('/rss.xml')}): Every post, newest first.`,
	];
	return new Response(`${lines.join('\n\n')}\n`);
};
