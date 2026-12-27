import katex from 'katex';
import { type MdastVisitorContext, defineMdastPlugin } from 'satteri';

/**
 * Formulas. `$x^2$` goes in a sentence, and `$$` on the lines above and below sets one apart.
 * A formula set apart that has a \label{eq:name} gets a number, and $\eqref{eq:name}$ links to it.
 * They're drawn while the site is built, so no page needs a script to show them.
 */

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Where a mistake is shown while writing. checkMath() stops the build if one is left. */
const mistake = (tex: string, problem: string) =>
	`<span class="bp-math-error" data-problem="${escapeHtml(problem)}">${escapeHtml(tex)} <small>${escapeHtml(problem)}</small></span>`;

export function renderMath(tex: string, displayMode = false) {
	try {
		return katex.renderToString(tex, { displayMode, strict: 'ignore' });
	} catch (error) {
		return mistake(tex, (error as Error).message.replace(/^KaTeX parse error: /, ''));
	}
}

/** True when the page has a formula, and so needs the styles for them. */
export function checkMath(html: string, page: string) {
	const problem = /class="bp-math-error" data-problem="([^"]*)"/.exec(html)?.[1];
	if (problem && import.meta.env.PROD) {
		const plain = problem.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
		throw new Error(`${page} has a formula that doesn't work: ${plain}`);
	}
	return Boolean(problem) || html.includes('class="katex"');
}

/* ---------- In Markdown ---------- */
const idOf = (label: string) => label.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

/** Every labeled formula and its number, read ahead so that a sentence can point to one further down. */
function numbersIn(ctx: MdastVisitorContext) {
	const bag = ctx.data as { mathNumbers?: Map<string, string> };
	if (bag.mathNumbers) return bag.mathNumbers;
	const numbers = new Map<string, string>();
	const source = ctx.source.replace(/^( {0,3})(`{3,}|~{3,})[\s\S]*?^ {0,3}\2/gm, '').replace(/`[^`\n]+`/g, '');
	let count = 0;
	for (const [, formula] of source.matchAll(/\$\$([\s\S]*?)\$\$/g)) {
		const label = /\\label\{([^}]+)\}/.exec(formula)?.[1];
		if (!label) continue;
		numbers.set(label, /\\tag\{([^{}]+)\}/.exec(formula)?.[1] ?? String(++count));
	}
	return (bag.mathNumbers = numbers);
}

/** Sätteri reads what a plugin returns as Markdown again, so nothing in it may look like Markdown. */
const asIs = (html: string) => ({
	raw: html.replace(/\s*\n\s*/g, ' ').replace(/[\\`*_~[\]{}$!|^:=]/g, (c) => (/[=:]/.test(c) ? c : `&#${c.charCodeAt(0)};`)),
	mdxExpressions: false,
});

function display(value: string, ctx: MdastVisitorContext) {
	const label = /\\label\{([^}]+)\}/.exec(value)?.[1];
	const number = label ? numbersIn(ctx).get(label) : /\\tag\{([^{}]+)\}/.exec(value)?.[1];
	const formula = renderMath(value.replace(/\\label\{[^}]+\}/, '').replace(number ? /\\tag\{[^{}]+\}/ : /$^/, '').trim(), true);
	const id = label ? ` id="${idOf(label)}"` : '';
	const mark = !number ? '' : label ? `<a class="no" href="#${idOf(label)}" aria-label="Formula ${number}">(${number})</a>` : `<span class="no">(${number})</span>`;
	return asIs(`<span class="bp-math"${id}><span class="wide">${formula}</span>${mark}</span>`);
}

export const mathPlugin = defineMdastPlugin({
	name: 'math',
	// Astro makes a heading's address from its text, which would hold each formula three times.
	heading(node, ctx) {
		if (!node.children.some(({ type }) => type === 'inlineMath')) return;
		const text = node.children.map((child) => (child.type === 'inlineMath' ? child.value : ctx.textContent(child))).join('');
		ctx.setField(node, 'data', { hProperties: { id: idOf(text.toLowerCase()) } });
	},
	math: (node, ctx) => display(node.value, ctx),
	inlineMath(node, ctx) {
		const { value } = node;
		const parent = ctx.parent(node);
		const siblings = (parent && 'children' in parent ? parent.children : []) as { type: string; value?: string }[];

		// $$ x $$ on a line of its own is set apart too.
		const alone = siblings.length === 1 && parent?.type === 'paragraph';
		if (alone && ctx.source.split('\n').some((line) => /^\s*\$\$.*\$\$\s*$/.test(line) && line.includes(value))) {
			return display(value, ctx);
		}

		// Money isn't math: "$10 to $50". A formula has no space just inside its dollar signs, and no
		// digit straight after them.
		const next = siblings[(ctx.indexOf(node) ?? -1) + 1];
		const after = next?.type === 'text' ? (next.value ?? '') : '';
		if (/^\s|\s$/.test(value) || /^\d/.test(after) || new RegExp(`(^|[^$])\\$ ${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\$`, 'm').test(ctx.source)) {
			// The money took a formula's first dollar sign, so the formula would be lost.
			if (/^[^$]*[^\s$]\$(?!\d)/.test(after)) return asIs(mistake(`$${value}$${after}`, 'Write \\$ for money when there’s a formula in the same paragraph.'));
			return { type: 'text', value: `$${value}$` };
		}

		const label = /^\\(?:eq)?ref\{([^}]+)\}$/.exec(value)?.[1];
		if (!label) return asIs(renderMath(value));
		const number = numbersIn(ctx).get(label);
		if (!number) return asIs(mistake(value, `There’s no formula with the label ${label}.`));
		return asIs(`<a class="bp-link" href="#${idOf(label)}">(${number})</a>`);
	},
});
