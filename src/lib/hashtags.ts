import { type MdastVisitorContext, defineMdastPlugin } from 'satteri';
import { tagPath } from './tag-path';

/**
 * Hashtags. Typing #design in a sentence links it to everything else with that hashtag, and files the
 * page under it, the same as listing it under `tags` in the settings. Capitals don't matter.
 */

/** "#Risk Management", "risk_management" and "risk-management" are all risk-management. */
export const slugOf = (name: string) =>
	name
		.normalize('NFC')
		.trim()
		.replace(/^#/, '')
		.toLowerCase()
		.replace(/[\s_]+/g, '-');

export const isSlug = (slug: string) => /^(?=.*\p{L})[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(-[\p{L}\p{M}\p{N}]+)*$/u.test(slug);

export { tagPath };

// It starts with a letter, so #1 is only a number, and it can't be part of a word or an address. #ai/#ml is two.
const HASHTAG = /(?:(?<![^\s([{"'“‘«>;,—–])|(?<=#[\p{L}\p{M}\p{N}_-]+\/))#(\p{L}[\p{L}\p{M}\p{N}]*(?:[-_][\p{L}\p{M}\p{N}]+)*)(?![\p{L}\p{N}#])/gu;
/** #fff and #0f2c82 are colors. */
const isColor = (name: string) => /^([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(name) && /\d|^(.)\1+$/i.test(name);

const LINK = { class: 'bp-link bp-hash', rel: 'tag' };

/* ---------- In Markdown ---------- */
interface Bag {
	hashtags?: string[];
	plainWords?: Set<string>;
}

/** A word written as \#design somewhere in the file is left alone in all of it. */
function plainWordsIn(ctx: MdastVisitorContext) {
	const bag = ctx.data as Bag;
	return (bag.plainWords ??= new Set([...ctx.source.matchAll(/\\#([\p{L}\p{M}\p{N}_-]+)/gu)].map(([, name]) => slugOf(name))));
}

/** Text that is already a link, or that isn't being read as a sentence. */
const CLOSED = /^(a|button|code|pre|script|style|svg|kbd|h[1-6])$/i;

function isClosed(node: object, ctx: MdastVisitorContext) {
	let child = node as Parameters<typeof ctx.parent>[0];
	for (let parent = ctx.parent(child); parent; parent = ctx.parent(child)) {
		if (['link', 'linkReference', 'heading'].includes(parent.type)) return true;
		if ('name' in parent && typeof parent.name === 'string' && CLOSED.test(parent.name)) return true;
		// In a .md file, HTML in a sentence is a separate piece before the text and another after it.
		const open: string[] = [];
		for (const { type, value } of ('children' in parent ? parent.children.slice(0, ctx.indexOf(child)) : []) as { type: string; value?: string }[]) {
			const [, end, name] = (type === 'html' && /^<(\/?)([a-z][a-z\d]*)/i.exec(value ?? '')) || [];
			if (!name || !CLOSED.test(name)) continue;
			if (end) open.pop();
			else open.push(name);
		}
		if (open.length > 0) return true;
		child = parent as typeof child;
	}
	return false;
}

export const hashtagPlugin = defineMdastPlugin({
	name: 'hashtags',
	/** A picture's caption is its title, which figures.ts puts on the page. Its hashtags count too. */
	image({ title }, ctx) {
		if (title?.includes('#')) linkHashtags(title, (slug) => ((ctx.data as Bag).hashtags ??= []).push(slug));
	},
	text(node, ctx) {
		if (!node.value.includes('#')) return;
		const pieces: object[] = [];
		let from = 0;
		for (const { 0: written, 1: name, index } of node.value.matchAll(HASHTAG)) {
			const slug = slugOf(name);
			if (isColor(name) || plainWordsIn(ctx).has(slug)) continue;
			if (pieces.length === 0 && isClosed(node, ctx)) return;
			((ctx.data as Bag).hashtags ??= []).push(slug);
			pieces.push(
				{ type: 'text', value: node.value.slice(from, index) },
				{
					type: 'link',
					url: tagPath(slug),
					children: [{ type: 'text', value: written }],
					data: { hProperties: { className: LINK.class.split(' '), rel: LINK.rel } },
				},
			);
			from = index + written.length;
		}
		if (pieces.length === 0) return;
		pieces.push({ type: 'text', value: node.value.slice(from) });
		ctx.replaceNode(node, pieces.filter((piece) => !('value' in piece) || piece.value !== '') as never);
	},
});

/* ---------- In a book's settings ---------- */
/** Links the hashtags in a line of finished HTML, and leaves the links already there alone. */
export function linkHashtags(html: string, found?: (slug: string) => void) {
	return html
		.split(/(<a\b[^>]*>.*?<\/a>|<[^>]+>)/)
		.map((part, i, parts) => {
			if (i % 2) return part;
			// What's before the text decides if a hashtag can start there: a tag can, a word can't.
			const before = parts[i - 1] ? '>' : '';
			return (before + part)
				.replace(HASHTAG, (written, name) => {
					if (isColor(name)) return written;
					found?.(slugOf(name));
					return `<a class="${LINK.class}" rel="${LINK.rel}" href="${tagPath(slugOf(name))}">${written}</a>`;
				})
				.slice(before.length);
		})
		.join('');
}
