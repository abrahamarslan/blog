import type { APIRoute } from 'astro';

// The address people and crawlers try first. @astrojs/sitemap writes the list it points to, but
// only in a build, so sitemap-0.xml doesn't exist on the dev server.
export const GET: APIRoute = ({ site }) =>
	new Response(
		`<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
	<sitemap><loc>${new URL('sitemap-0.xml', site)}</loc></sitemap>
</sitemapindex>
`,
		{ headers: { 'Content-Type': 'application/xml' } },
	);
