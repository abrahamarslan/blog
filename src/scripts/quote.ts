// Turns a selection into words worth sharing, and a link that opens the post at those words.

export interface Quote {
	text: string;
	/** In quote marks, with its paragraphs. */
	quoted: string;
	/** In quote marks, on one line, short enough for a post on X. */
	short: string;
	/** The nearest section, then the words, for browsers that can't find words. */
	hash: string;
	/** Where the words are on the screen now. */
	rects: () => DOMRect[];
}

/** In the text, but not part of the writing: notes, numbers, invisible headings, code, diagrams. */
const SKIP =
	'.bp-note, .bp-ref, [data-footnote-ref], [data-footnotes], .bp-no, .bp-stop, .bp-code, .bp-plate, .bp-cite, .bp-drawing, pre, svg, button, style, script, [aria-hidden="true"], .katex, .sr-only';
const BLOCK = 'p, li, h2, h3, h4, blockquote, td, th, dt, dd, figcaption, summary, div';
const MAX_SHORT = 240;

const isWord = (char?: string) => !!char && /[\p{L}\p{N}\p{M}’'-]/u.test(char);
const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);
const squeeze = (text: string) => wordsOf(text).join(' ');
const encode = (text: string) => encodeURIComponent(text).replace(/-/g, '%2D');
const quoteMarks = (text: string) => (/^“[^”]*”$/.test(text) ? text : `“${text}”`);

export function readQuote(prose: HTMLElement): Quote | undefined {
	const selection = getSelection();
	if (!selection?.rangeCount || selection.isCollapsed) return;
	const range = selection.getRangeAt(0);
	// Starting outside the post means "select all" or a sweep across the page, not a quote. Ending
	// outside is normal: a triple click on the last paragraph does it.
	if (!prose.contains(range.startContainer)) return;

	// Unbroken stretches of text, as the browser will look for them when the link is opened.
	const pieces: { node: Text; from: number; to: number; block: Element }[] = [];
	const runs: string[] = [];
	const paragraphs: string[] = [];
	const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
	let broken = true;
	let before = '';
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (!range.intersectsNode(node)) continue;
		if (node.parentElement!.closest(SKIP)) {
			broken = true;
			continue;
		}
		let from = node === range.startContainer ? range.startOffset : 0;
		let to = node === range.endContainer ? range.endOffset : node.length;
		if (from >= to) continue;
		// Whole words only: half a word reads badly, and a link can't find it.
		while (from > 0 && isWord(node.data[from - 1]) && isWord(node.data[from])) from--;
		while (to < node.length && isWord(node.data[to - 1]) && isWord(node.data[to])) to++;
		const text = node.data.slice(from, to);
		const block = node.parentElement!.closest(BLOCK) ?? prose;
		const last = pieces.at(-1);
		if (!text.trim() && (!last || last.block !== block)) continue;
		if (last?.block !== block) {
			broken = true;
			paragraphs.push('');
		}
		if (!last) before = node.data.slice(0, from);
		if (broken) runs.push('');
		broken = false;
		runs[runs.length - 1] += text;
		paragraphs[paragraphs.length - 1] += text;
		pieces.push({ node, from, to, block });
	}

	const clean = paragraphs.map(squeeze).filter(Boolean);
	const text = clean.join(' ');
	const found = runs.map(wordsOf).filter((words) => words.some((word) => isWord(word[0]) || word.length > 1));
	// One word is someone looking it up, not quoting it.
	if (!found.length || wordsOf(text).filter((word) => /[\p{L}\p{N}]/u.test(word)).length < 2) return;

	const [first] = found;
	const last = found.at(-1)!;
	const whole = found.length === 1 && first.length <= 8;
	const start = whole ? first : first.slice(0, 5);
	let find = encode(start.join(' '));
	if (!whole) find += `,${encode(last.slice(-5).join(' '))}`;
	// The same words can come up earlier in the post. The ones just before them settle which.
	const lead = wordsOf(before).slice(-3).join(' ');
	if (lead && squeeze(prose.textContent!).split(start.join(' ')).length > 2) find = `${encode(lead)}-,${find}`;

	const headings = [...prose.querySelectorAll('h2[id]')].filter(
		(h2) => h2.compareDocumentPosition(pieces[0].node) & Node.DOCUMENT_POSITION_FOLLOWING,
	);
	let short = text;
	if (short.length > MAX_SHORT) short = `${short.slice(0, MAX_SHORT).replace(/[\s,;:.–—-]*\s\S*$/, '')}…`;

	return {
		text,
		quoted: quoteMarks(clean.join('\n\n')),
		short: quoteMarks(short),
		hash: `#${encodeURIComponent(headings.at(-1)?.id ?? '')}:~:text=${find}`,
		rects: () =>
			pieces.flatMap(({ node, from, to }) => {
				if (!node.isConnected) return [];
				const part = document.createRange();
				part.setStart(node, Math.min(from, node.length));
				part.setEnd(node, Math.min(to, node.length));
				return [...part.getClientRects()];
			}),
	};
}
