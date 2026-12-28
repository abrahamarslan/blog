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
	url.hash = '';
	for (const name of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref_src)/.test(name)) url.searchParams.delete(name);
	return url.href;
}
