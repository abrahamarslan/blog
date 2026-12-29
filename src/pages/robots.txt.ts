import type { APIRoute } from 'astro';
import { NO_AI } from '../consts';

/** Collectors for AI training and AI answers. Search engines and link previews aren't here. */
const AI = [
	'GPTBot',
	'OAI-SearchBot',
	'ChatGPT-User',
	'ClaudeBot',
	'Claude-SearchBot',
	'Claude-User',
	'Claude-Web',
	'anthropic-ai',
	'Google-Extended',
	'GoogleOther',
	'Applebot-Extended',
	'Amazonbot',
	'Meta-ExternalAgent',
	'Meta-ExternalFetcher',
	'Meta-WebIndexer',
	'FacebookBot',
	'PerplexityBot',
	'Perplexity-User',
	'Bytespider',
	'CCBot',
	'cohere-ai',
	'cohere-training-data-crawler',
	'Diffbot',
	'ImagesiftBot',
	'omgili',
	'omgilibot',
	'Webzio-Extended',
	'Timpibot',
	'YouBot',
	'Scrapy',
];

/**
 * Two ways of saying the same thing, because neither has won yet:
 * Content-Signal is Cloudflare's (contentsignals.org), and Content-Usage is the IETF's draft (aipref).
 */
const wishes = ['Content-Signal: search=yes, ai-input=no, ai-train=no', 'Content-Usage: search=y, ai-use=n, train-ai=n'];

export const GET: APIRoute = ({ site }) => {
	const url = (path: string) => new URL(path, site).href;
	const lines = NO_AI
		? [
				'# Search engines are welcome. AI training, datasets and AI answers are not.',
				'# All rights are reserved against text and data mining, under Article 4(3) of',
				`# EU Directive 2019/790. The terms: ${url('/terms/')}`,
				'',
				'User-agent: *',
				...wishes,
				'Allow: /',
				'',
				...AI.map((name) => `User-agent: ${name}`),
				'Disallow: /',
			]
		: ['User-agent: *', 'Allow: /'];
	return new Response(`${[...lines, '', `Sitemap: ${url('sitemap-index.xml')}`].join('\n')}\n`);
};
