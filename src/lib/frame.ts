import { slugOf } from './hashtags';

/** What recipe tables, charts, diagrams and quotes share: their words, their buttons, and what happens when one is wrong. */

export type Framed = 'recipe' | 'chart' | 'diagram' | 'quotes';

/** Something the writer can put right. It shows on the page while writing, and stops the build. */
export class Mistake extends Error {}

export const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** `code` and *stress* are all the Markdown there is in here. */
export const words = (text: string) =>
	text
		.split(/(`[^`]+`)/)
		.map((part, i) => (i % 2 ? `<code>${escape(part.slice(1, -1))}</code>` : escape(part).replace(/(?<![\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/g, '<em>$1</em>')))
		.join('');

/** The part after ``` and the language: title="…" type=line. */
export function settings(meta: string | null | undefined) {
	const found: Record<string, string> = {};
	for (const [, key, quoted, plain] of (meta ?? '').matchAll(/([\w-]+)(?:=(?:"([^"]*)"|(\S+)))?/g)) found[key] = quoted ?? plain ?? 'true';
	return found;
}
export const titleOf = (meta: string | null | undefined) => settings(meta).title ?? '';

export const buttons = (acts: Record<string, string>) =>
	Object.entries(acts)
		.map(([act, text]) => `<button class="bp-action" type="button" data-act="${act}" aria-pressed="false">${text}</button>`)
		.join('');

/** The number at the start of the bar. It's a link to the figure, and frame.css counts. */
export const number = (id: string) => `<a class="no" href="#${id}" title="Copy a link to this"></a>`;

/** An id nothing else on the page has. `bag` is the data the plugins share for one page. */
export function idFor(bag: object, kind: Framed, title: string) {
	const taken = ((bag as { framed?: Set<string> }).framed ??= new Set());
	const name = `${kind}-${slugOf(title) || 'one'}`;
	let id = name;
	for (let n = 2; taken.has(id); n++) id = `${name}-${n}`;
	taken.add(id);
	return id;
}

export function mistake(error: unknown, kind: string, title: string) {
	if (!(error instanceof Mistake)) throw error;
	return `<p class="bp-frame-error" data-kind="${kind}" data-problem="${escape(error.message)}"><b>${escape(title || `A ${kind}`)}</b> ${escape(error.message)}</p>`;
}

/** Which of them a page has, so it only loads what those need. A mistake in one stops the build. */
export function framedOn(html: string, page: string) {
	const [, kind, problem] = /class="bp-frame-error" data-kind="([^"]*)" data-problem="([^"]*)"/.exec(html) ?? [];
	if (problem && import.meta.env.PROD) {
		const plain = problem.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
		throw new Error(`${page} has a ${kind} that doesn't work. ${plain}`);
	}
	const has = (kind: Framed) => html.includes(`class="bp-frame bp-${kind}"`);
	return { any: html.includes('class="bp-frame'), recipe: has('recipe'), chart: has('chart'), diagram: has('diagram'), quotes: has('quotes') };
}
