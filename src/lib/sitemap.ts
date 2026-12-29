import { readFile } from 'node:fs/promises';
import sitemap from '@astrojs/sitemap';

/** The list for search engines. Each finished page says whether it belongs there and when it last changed. */
export const siteMap = sitemap({
	namespaces: { news: false, xhtml: false, image: false, video: false },
	async serialize(item) {
		const file = new URL(`dist${new URL(item.url).pathname}index.html`, `file://${process.cwd()}/`);
		const html = await readFile(file, 'utf8').catch(() => '');
		if (/<meta name="robots" content="noindex/.test(html)) return undefined;
		const changed = html.match(/<meta property="article:modified_time" content="([^"]+)"/)?.[1];
		return changed ? { ...item, lastmod: changed } : item;
	},
});
