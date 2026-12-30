import { postId } from './x-key.ts';

/** What's kept about a page on another site, in src/data/links.json. */
export interface KeptLink {
	title?: string;
	text?: string;
	site?: string;
	/** For files: "PDF, 212 KB". */
	kind?: string;
	picture?: { file: string; w: number; h: number };
	/** Why there isn't a preview. */
	failed?: string;
}

/** One name for each page on another site: without the place on the page, or what tracks who sent you. */
export function linkKey(address: string) {
	let url: URL;
	try {
		url = new URL(address.replaceAll('&amp;', '&'));
	} catch {
		return;
	}
	if (!/^https?:$/.test(url.protocol) || /^(www\.)?techblueprint\.org$|^localhost$|\.example$|^example\./.test(url.hostname)) return;
	// Posts on X are looked up by fetch-posts.ts.
	if (postId(url.href)) return;
	// The buttons for sharing a page lead to a form, not to something to read.
	if (/^wa\.me$/.test(url.hostname) || /^\/(intent|sharing)\//.test(url.pathname)) return;
	url.hash = '';
	for (const name of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref_src)/.test(name)) url.searchParams.delete(name);
	return url.href;
}

/** The links in a page's words that can have a card. The same rule as LINKS in src/scripts/link-cards.ts. */
export function* linksIn(html: string) {
	const prose = html.search(/class="[^"]*\bprose\b/);
	for (const { 1: attributes, index } of html.matchAll(/<a\b([^>]*)>/g)) {
		const names = attributes.match(/\sclass="([^"]*)"/)?.[1];
		if (names === undefined ? prose < 0 || index < prose : !/(^|\s)bp-link(\s|$)/.test(names)) continue;
		const address = attributes.match(/\shref="([^"]+)"/)?.[1];
		if (address && !address.startsWith('#')) yield address;
	}
}

/** Outside pages that were linked to but aren't in links.json, noted while the dev server draws a page. */
const shared = globalThis as { unknownLinks?: Set<string> };
export const unknownLinks = (shared.unknownLinks ??= new Set());
