/** What's kept about a post on X, in src/data/x.json, under its number. */
export interface KeptPost {
	name: string;
	user: string;
	/** The day it was posted, such as 2014-06-06. X doesn't say the time. */
	date: string;
	/** Its words. Links and line breaks are the only HTML in it. */
	html: string;
	lang?: string;
	dir?: 'rtl';
	/** It has a picture or a video, which X doesn't hand out. */
	picture?: true;
	/** The number of the post it quotes. */
	quotes?: string;
	/** The day it was found to be gone from X. */
	gone?: string;
}
export type Kept = Record<string, KeptPost | { failed: string }>;

const STATUS = String.raw`https?:\/\/(?:www\.|mobile\.|m\.)?(?:x|twitter)\.com\/(?:i\/web|\w{1,20})\/status(?:es)?\/(\d{1,20})`;
/** The number in a post's address, whichever of its many forms was copied. */
export const postId = (address: string) => address.match(new RegExp(`^${STATUS}(?![\\d])`, 'i'))?.[1];
export const everyPost = (text: string) => [...text.matchAll(new RegExp(STATUS, 'gi'))].map(([, id]) => id);
export const postUrl = (user: string, id: string) => `https://x.com/${user}/status/${id}`;

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
/** Keeps links and line breaks, and turns anything else that looks like HTML into plain letters. */
export const clean = (html: string) =>
	html
		.split(/(<[^>]*>)/)
		.map((part, i) => {
			if (i % 2 === 0) return part.replace(/</g, '&lt;').replace(/>/g, '&gt;');
			if (/^<br\s*\/?>$/i.test(part)) return '<br>';
			if (/^<\/a>$/i.test(part)) return '</a>';
			const to = /^<a\s/i.test(part) && attribute(part, 'href');
			return to && /^https?:\/\//.test(to) ? `<a class="to" href="${to}">` : part.replace(/</g, '&lt;').replace(/>/g, '&gt;');
		})
		.join('');
