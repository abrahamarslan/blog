import { defineMdastPlugin } from 'satteri';
import { asIs } from './as-is';
import { slugOf } from './hashtags';

/**
 * Recipe tables, after the ones Michael Chu draws on Cooking for Engineers. What goes in is on the left,
 * each step stands beside everything it uses, and an empty lane shows what's still waiting.
 *
 * ```recipe title="Checking a signed webhook"
 * ! Read the body before the JSON parser | exact bytes
 *
 * fresh? | under 5 minutes old
 * + Timestamp header | seconds, UTC
 * > Old requests go first, so nobody can replay one.
 *
 * join | time + "." + body
 * + fresh?
 * + Raw body | exact bytes
 * ```
 *
 * A step starts after an empty line. `+` is something that goes in: a thing, or an earlier step by its
 * name. `>` says why, and `!` is for before you start. The rows and columns are worked out from that.
 */

interface Part {
	name: string;
	detail: string;
}
interface Thing extends Part {
	/** Its place in the list of everything to tick off. */
	n: number;
}
interface Step extends Part {
	n: number;
	uses: (Thing | Step)[];
	why: string;
	col: number;
	line: number;
	goesInto?: Step;
}
const isStep = (part: Thing | Step): part is Step => 'uses' in part;
class Mistake extends Error {}

const split = (text: string): Part => {
	const at = text.indexOf(' | ');
	return at < 0 ? { name: text.trim(), detail: '' } : { name: text.slice(0, at).trim(), detail: text.slice(at + 3).trim() };
};
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const letters = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** How many letters to change to get from one word to the other. */
function apart(a: string, b: string) {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		row = next;
	}
	return row[b.length];
}

function read(source: string) {
	const first: Part[] = [];
	const steps: Step[] = [];
	const things: Thing[] = [];
	let step: Step | undefined;
	let open = false;
	for (const [i, written] of source.split('\n').entries()) {
		const text = written.trim();
		const [, sign, rest] = /^([!+>])\s+(.*)$/.exec(text) ?? [];
		if (!text) open = false;
		else if (sign === '!') first.push(split(rest));
		else if (!sign) {
			if (/^[!+>]/.test(text)) throw new Mistake(`Line ${i + 1} needs a space after “${text[0]}”.`);
			if (open) throw new Mistake(`Line ${i + 1}, “${text}”, needs a +, > or ! in front, or an empty line above it if it’s a new step.`);
			step = { ...split(text), n: steps.length, uses: [], why: '', col: 0, line: i + 1 };
			steps.push(step);
			open = true;
		} else if (!step || !open) throw new Mistake(`Line ${i + 1}, “${text}”, isn’t part of a step. Write the step first, with no empty line in between.`);
		else if (sign === '>') step.why += (step.why && ' ') + rest;
		else {
			const part = split(rest);
			const named = part.detail ? [] : steps.filter((other) => other !== step && same(other.name, part.name));
			const free = named.findLast(({ goesInto }) => !goesInto);
			if (named.length > 0 && !free) throw new Mistake(`“${part.name}” already goes into “${named[0].goesInto!.name}”. A step can only go into one other. If this is something new, give it a detail: “+ ${part.name} | …”.`);
			if (free) {
				free.goesInto = step;
				step.uses.push(free);
			} else {
				const thing = { ...part, n: things.length };
				things.push(thing);
				step.uses.push(thing);
			}
		}
	}
	if (steps.length === 0) throw new Mistake('There are no steps in it.');
	for (const { name, uses, line } of steps) if (uses.length === 0) throw new Mistake(`“${name}”, on line ${line}, has nothing going into it. Add a line that starts with +.`);

	const last = steps.at(-1)!;
	const loose = steps.find((one) => one !== last && !one.goesInto);
	if (loose) {
		const early = things.find((thing) => !thing.detail && steps.some(({ name }) => same(name, thing.name)));
		if (early) throw new Mistake(`“${early.name}” is used before its step. Write the steps in the order you do them.`);
		// A step's name with a slip in it looks like one more thing that goes in.
		const slip = things.find(({ name }) => apart(letters(name), letters(loose.name)) <= Math.max(1, Math.ceil(loose.name.length / 3)));
		const hint = slip ? ` Is “${slip.name}” meant to be “${loose.name}”?` : ` Add “+ ${loose.name}” to the step that uses it.`;
		throw new Mistake(`“${loose.name}” doesn’t go into anything.${hint}`);
	}
	for (const one of steps) one.col = 1 + Math.max(0, ...one.uses.map((part) => (isStep(part) ? part.col : 0)));
	return { first, steps, things, last };
}

/* ---------- As HTML ---------- */
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** `code` and *stress* are all the Markdown there is in here. */
const words = (text: string) =>
	text
		.split(/(`[^`]+`)/)
		.map((part, i) => (i % 2 ? `<code>${escape(part.slice(1, -1))}</code>` : escape(part).replace(/(?<![\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/g, '<em>$1</em>')))
		.join('');
const detail = ({ detail: text }: Part) => (text ? ` <small dir="auto">${words(text)}</small>` : '');
const label = (part: Part) => `<b dir="auto">${words(part.name)}</b>${detail(part)}`;

function draw(source: string, title: string, id: string) {
	const { first, steps, things, last } = read(source);
	const rows: string[][] = [];
	/** Returns the rows a step covers. A row's cells come out in order, because each step follows what it uses. */
	const place = (step: Step): [from: number, to: number] => {
		const from = rows.length;
		let above: Thing | Step | undefined;
		for (const part of step.uses) {
			const [top, end] = isStep(part) ? place(part) : [rows.push([`<th scope="row" data-row="${rows.length}" data-tick="${part.n}">${label(part)}</th>`]) - 1, rows.length - 1];
			const from = isStep(part) ? part.col : 0;
			if (step.col - from > 1) {
				// Things that wait for the same step share one open lane.
				const joined = above && !isStep(above) && !isStep(part);
				rows[top].push(`<td class="lane${joined ? ' joined' : ''}" colspan="${step.col - from - 1}"${end > top ? ` rowspan="${end - top + 1}"` : ''} data-from="${top}" data-to="${end}" data-into="${step.n}"></td>`);
			}
			above = part;
		}
		const to = rows.length - 1;
		rows[from].push(
			`<td class="step${step === last ? ' last' : ''}"${to > from ? ` rowspan="${to - from + 1}"` : ''} data-step="${step.n}" data-from="${from}" data-to="${to}"><button type="button"${step.why ? ` aria-describedby="${id}-why-${step.n + 1}"` : ''}>${label(step)}</button></td>`,
		);
		return [from, to];
	};
	place(last);

	const before = first.map((part, i) => `<li data-tick="${things.length + i}"><span>${words(part.name)}</span>${detail(part)}</li>`).join('');
	const list = steps
		.map((step) => {
			const uses = step.uses.map((part) => (isStep(part) ? `<li class="from"><i>${part.n + 1}</i> <span dir="auto">${words(part.name)}</span></li>` : `<li data-tick="${part.n}">${label(part)}</li>`)).join('');
			return `<li${step === last ? ' class="last"' : ''}><p><i aria-hidden="true">${step.n + 1}</i> ${label(step)}</p><ul aria-label="Goes in">${uses}</ul>${step.why ? `<p class="why" dir="auto">${words(step.why)}</p>` : ''}</li>`;
		})
		.join('');
	const whys = steps.some(({ why }) => why)
		? `<div class="whys" aria-hidden="true" data-again><p class="on">Choose a step to see why it’s there.</p>${steps.map(({ n, name, why }) => `<p id="${id}-why-${n + 1}" data-why="${n}"><b>${words(name)}</b> ${words(why)}</p>`).join('')}</div>`
		: '';
	const button = (act: string, text: string) => `<button class="bp-action" type="button" data-act="${act}" aria-pressed="false">${text}</button>`;
	return (
		`<figure class="bp-recipe" id="${id}" style="--cols:${last.col}"><figcaption><b dir="auto">${words(title)}</b><span class="acts">${button('table', 'Table')}${button('steps', 'Steps')}${button('tick', 'Tick off')}</span></figcaption>` +
		(before && `<ul class="first" aria-label="Before you start">${before}</ul>`) +
		`<div class="wide"><div class="scroll"><table><thead><tr><th scope="col">What goes in</th><th scope="colgroup" colspan="${last.col}">Steps, from left to right</th></tr></thead><tbody>${rows.map((cells) => `<tr>${cells.join('')}</tr>`).join('')}</tbody></table></div>${whys}</div>` +
		`<ol class="steps" data-again>${list}</ol></figure>`
	);
}

export const recipePlugin = defineMdastPlugin({
	name: 'recipes',
	code(node, ctx) {
		if (node.lang !== 'recipe') return;
		const title = /title="([^"]*)"/.exec(node.meta ?? '')?.[1] ?? '';
		const bag = ctx.data as { recipes?: Set<string> };
		const taken = (bag.recipes ??= new Set());
		const name = `recipe-${slugOf(title) || 'table'}`;
		let id = name;
		for (let n = 2; taken.has(id); n++) id = `${name}-${n}`;
		taken.add(id);
		try {
			if (!title) throw new Mistake('It has no title. Start it with ```recipe title="What it makes".');
			return asIs(draw(node.value, title, id));
		} catch (error) {
			if (!(error instanceof Mistake)) throw error;
			return asIs(`<p class="bp-recipe-error" data-problem="${escape(error.message)}"><b>${escape(title || 'A recipe table')}</b> ${escape(error.message)}</p>`);
		}
	},
});

/** True when the page has a recipe table, and so needs its styles and script. A mistake in one stops the build. */
export function checkRecipes(html: string, page: string) {
	const problem = /class="bp-recipe-error" data-problem="([^"]*)"/.exec(html)?.[1];
	if (problem && import.meta.env.PROD) {
		const plain = problem.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
		throw new Error(`${page} has a recipe table that doesn't work. ${plain}`);
	}
	return Boolean(problem) || html.includes('class="bp-recipe"');
}
