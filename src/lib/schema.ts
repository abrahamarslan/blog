import { AUTHOR, HOME_DESCRIPTION, PROFILES, SITE_TITLE, WRITING_LICENSE } from '../consts';

// What the pages say about themselves to search engines, in schema.org's words. The same person and site
// are named by one address everywhere, so they read as one.
const at = (path: string, site: URL | undefined) => new URL(path, site).href;

export const me = (site: URL | undefined) => ({ '@type': 'Person', '@id': at('/about/#me', site), name: AUTHOR, url: at('/about/', site) });

export const profile = (site: URL | undefined, description: string) => ({
	'@context': 'https://schema.org',
	'@type': 'ProfilePage',
	url: at('/about/', site),
	mainEntity: { ...me(site), description, sameAs: PROFILES.map(({ href }) => href) },
});

export const website = (site: URL | undefined) => ({
	'@context': 'https://schema.org',
	'@type': 'WebSite',
	'@id': at('/#site', site),
	name: SITE_TITLE,
	url: at('/', site),
	description: HOME_DESCRIPTION,
	inLanguage: 'en',
	author: me(site),
});

export const article = (site: URL | undefined, post: { title: string; description: string; path: string; image: string; published: Date; changed: Date; tags: string[] }) => ({
	'@context': 'https://schema.org',
	'@type': 'BlogPosting',
	headline: post.title,
	description: post.description,
	url: at(post.path, site),
	mainEntityOfPage: at(post.path, site),
	image: at(post.image, site),
	datePublished: post.published.toISOString(),
	dateModified: post.changed.toISOString(),
	keywords: post.tags.length > 0 ? post.tags : undefined,
	inLanguage: 'en',
	license: WRITING_LICENSE.url,
	author: me(site),
	publisher: me(site),
	isPartOf: { '@id': at('/#site', site) },
});

/** Where a page is on the site: "Posts", then its title. */
export const trail = (site: URL | undefined, ...steps: [name: string, path: string][]) => ({
	'@context': 'https://schema.org',
	'@type': 'BreadcrumbList',
	itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: at(path, site) })),
});
