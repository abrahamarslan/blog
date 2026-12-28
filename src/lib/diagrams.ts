import { readFile } from 'node:fs/promises';
import { D2, type Connection, type Shape } from '@d2lang/d2';
import type { AstroIntegration } from 'astro';
import astroD2 from 'astro-d2';
import { defineMdastPlugin } from 'satteri';
import { DIAGRAMS } from '../consts';
import { asIs } from './as-is';
import { Mistake, buttons, escape, idFor, mistake, number, settings, titleOf } from './frame';

/**
 * Diagrams written in D2, https://d2lang.com.
 *
 * ```d2 title="How a letter gets out"
 * direction: right
 * Reader -> Page: types an address
 * Page -> Worker
 * ```
 *
 * The settings are title, note, sketch, layout and src, for a drawing in a file of its own.
 *
 * astro-d2 draws them. Before it, `ask` checks the source, lists what's connected to what, and asks for
 * a second drawing for phones. After it, `frame` takes D2's colors and fonts out, so diagrams.css can use
 * the site's, and puts both drawings in one figure.
 */

interface Asked {
	id: string;
	title: string;
	note: string;
	list: string;
	shapes: Map<string, string>;
	joins: Map<string, string>;
	links: boolean;
	/** The drawing that goes down the page, for phones, or for everyone when the other is too wide. */
	down?: { phone: string; wide: string };
}
type Bag = { diagrams?: Map<string, Asked> };

let d2: D2 | undefined;
/** Both drawings use it, so the boxes fit the site's own letters. */
const FONTS = { regular: 'assets/fonts/bricolage-grotesque-400.ttf', italic: 'assets/fonts/bricolage-grotesque-400.ttf', semibold: 'assets/fonts/bricolage-grotesque-600.ttf', bold: 'assets/fonts/bricolage-grotesque-700.ttf' };

const key = (id: string) => Buffer.from(escape(id)).toString('base64');
const plain = (label: string) => label.replace(/[`*_#]/g, '').replace(/\s+/g, ' ').trim();

/** Everything on a diagram as words, for a reader who can't see it or would rather read. */
function describe(shapes: Shape[], connections: Connection[]) {
	const named = new Map(shapes.map((shape) => [shape.id, plain((shape as { label?: string }).label ?? '') || shape.id.split('.').at(-1)!]));
	const parentOf = (id: string) => shapes.filter((shape) => id.startsWith(`${shape.id}.`)).toSorted((a, b) => b.id.length - a.id.length)[0];
	const names = [...named.values()];
	/** The box it's in comes along when another has the same name. */
	const nameOf = (id: string) => {
		const name = named.get(id) ?? id;
		const parent = parentOf(id);
		return `<b>${escape(name)}</b>${parent && names.indexOf(name) !== names.lastIndexOf(name) ? ` <small>in ${escape(named.get(parent.id)!)}</small>` : ''}`;
	};
	const joined = new Set(connections.flatMap(({ src, dst }) => [src, dst]));
	const lines = connections.map(({ src, dst, srcArrow, dstArrow, label }) => {
		const back = srcArrow && srcArrow !== 'none';
		const forth = dstArrow && dstArrow !== 'none';
		const [from, to] = back && !forth ? [dst, src] : [src, dst];
		const [sign, word] = back && forth ? ['↔', 'to and from'] : back || forth ? ['→', 'to'] : ['–', 'with'];
		return `<li><span>${nameOf(from)} <i aria-hidden="true">${sign}</i><span class="sr-only"> ${word} </span> ${nameOf(to)}</span>${label ? `<small>${escape(plain(label))}</small>` : ''}</li>`;
	});
	const holds = shapes.flatMap((shape) => {
		const inside = shapes.filter((other) => parentOf(other.id)?.id === shape.id);
		return inside.length > 0 ? [`<li><span><b>${escape(named.get(shape.id)!)}</b> has ${inside.map(({ id }) => escape(named.get(id)!)).join(', ')}</span></li>`] : [];
	});
	const tips = shapes.flatMap((shape) => {
		const { tooltip } = shape as { tooltip?: string };
		return tooltip ? [`<li><span>${nameOf(shape.id)}</span><small>${escape(tooltip)}</small></li>`] : [];
	});
	const alone = shapes.filter(({ id }) => !joined.has(id) && !shapes.some((other) => other.id.startsWith(`${id}.`)) && !parentOf(id) && !tips.some((tip) => tip.includes(`${nameOf(id)}</span>`))).map(({ id }) => `<li><span>${nameOf(id)}</span></li>`);
	const rows = shapes.flatMap((shape) => {
		const { columns, fields, methods } = shape as { columns?: { name: { label: string }; type: { label: string } }[]; fields?: { name: string; type: string }[]; methods?: { name: string; return: string }[] };
		const parts = [...(columns ?? []).map(({ name, type }) => `${name.label} ${type.label}`), ...(fields ?? []).map(({ name, type }) => `${name} ${type}`), ...(methods ?? []).map((method) => `${method.name} ${method.return}`)];
		return parts.length > 0 ? [`<li><span>${nameOf(shape.id)} has ${parts.map((part) => escape(part.trim())).join(', ')}</span></li>`] : [];
	});
	return [...holds, ...rows, ...tips, ...alone, ...lines].join('');
}

/** Boxes that hold others get a small name in the corner, where no line runs through it. It goes on the first line, so D2's line numbers stay right. */
const CORNER = '**: {&leaf: false; label.near: top-left; style.font-size: 15; style.bold: true}; ';
/** As wide as a drawing can be in a post, and how small it can get before its words are hard to read. */
const ROOM = 590;
const SMALLEST = 0.78;

const SIDEWAYS = /^direction:\s*(right|left)\s*;?\s*$/m;

/** Who says what to whom, in order. D2 can wrap one of these to fit a phone. */
const SEQUENCE = /^(?:layout:\s*sequence|shape:\s*sequence[_-]diagram)\s*;?\s*$/m;

async function read(source: string, meta: string | null | undefined, bag: Bag) {
	const given = settings(meta);
	const { title = '', note = '', layout = DIAGRAMS.layout } = given;
	if (!title) throw new Mistake('It has no title. Start it with ```d2 title="What it shows".');
	const known = ['title', 'note', 'layout', 'sketch', 'src'];
	const odd = Object.keys(given).find((name) => !known.includes(name));
	if (odd) throw new Mistake(`“${odd}” isn’t a setting here. There’s ${known.join(', ')}. The colors and fonts are the site’s.`);
	if (layout !== 'elk' && layout !== 'dagre') throw new Mistake(`“${layout}” isn’t a layout here. There’s elk and dagre.`);
	const fetched = /\bicon:\s*["']?(https?:\/\/[^\s"';}]+)/.exec(source)?.[1];
	if (fetched) throw new Mistake(`It loads an icon from ${new URL(fetched).host}, so every reader’s browser would ask that site for it. Save the icon in public/ and write its path instead.`);
	d2 ??= new D2();
	let result;
	try {
		result = await d2.compile({ fs: { index: CORNER + source }, options: { layout } });
	} catch (error) {
		const said = error instanceof Error ? error.message : String(error);
		// It says where with "index:3:7: ", and gives every mistake at once. The first is usually the real one.
		const [, line, first] = /index:(\d+):\d+: ((?:[^"\\]|\\.)*)/.exec(said) ?? [];
		throw new Mistake(line ? `D2 can’t read line ${line}: ${first.replace(/\\"/g, '”')}.` : `D2 can’t read it. ${said}`);
	}
	const { shapes = [], connections = [] } = result.diagram;
	const asked: Asked = {
		id: idFor(bag, 'diagram', title),
		title,
		note,
		list: describe(shapes, connections),
		// Which piece of the drawing is which, so pointing at one can find the rest.
		shapes: new Map(shapes.map(({ id }) => [key(id), id])),
		joins: new Map(connections.map(({ id, src, dst }) => [key(id), `${src}\n${dst}`])),
		links: shapes.some(({ link }) => link),
	};
	(bag.diagrams ??= new Map()).set(asked.id, asked);
	return asked;
}

export const askForDiagrams = defineMdastPlugin({
	name: 'diagrams-ask',
	async code(node, ctx) {
		if (node.lang !== 'd2' || node.meta?.includes('data-diagram=')) return;
		const meta = node.meta ?? '';
		try {
			const { src } = settings(meta);
			let value = node.value;
			if (src) {
				if (!ctx.fileURL) throw new Mistake('It can’t find where this page is, so src doesn’t work here.');
				value = await readFile(new URL(src, ctx.fileURL), 'utf8').catch(() => {
					throw new Mistake(`There’s no file at “${src}”. The path starts from this page’s folder.`);
				});
			}
			const { id } = await read(value, meta, ctx.data as Bag);
			const rest = meta.replace(/\b(title|src|note)=("[^"]*"|\S+)/g, '').trim();
			const code = (look: string, source: string, more = '') => ({ type: 'code' as const, lang: 'd2', meta: `${rest}${more} data-diagram=${id} data-look=${look}`.trim(), value: CORNER + source });
			const phone = !DIAGRAMS.turnOnPhones ? [] : SEQUENCE.test(value) ? [code('phone', value, ' sequenceWidth=350')] : SIDEWAYS.test(value) ? [code('phone', value.replace(SIDEWAYS, 'direction: down'))] : [];
			ctx.replaceNode(node, [...phone, code('wide', value)]);
		} catch (error) {
			return asIs(mistake(error, 'diagram', titleOf(meta)));
		}
	},
});

/** D2's drawing, without its paper, its fonts and its colors. The class names it leaves say which color goes where. */
function clean(svg: string, { shapes, joins }: Asked) {
	const [, width, height] = /viewBox="[\d.-]+ [\d.-]+ ([\d.]+) ([\d.]+)"/.exec(svg) ?? [];
	const drawing = svg
		.replace(/<\?xml[^>]*\?>|<!--[\s\S]*?-->/g, '')
		.replace(/<title>[^<]*<\/title>/, '')
		.replace(/(<svg\b[^>]*?) data-diagram="[^"]*"/, '$1')
		.replace(/(<svg\b[^>]*?) data-look="[^"]*"/, '$1')
		// The first rectangle is the paper.
		.replace(/(<svg\b[^>]*><svg\b[^>]*>)<rect\b[^>]*?(?:\/>|><\/rect>)/, '$1')
		.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '')
		// The moving dashes are in diagrams.css.
		.replace(/animation:\s*dashdraw-[\w-]+/g, 'animation:bp-dash')
		.replace(/<g class="([A-Za-z0-9+/=]+)((?: [^"]*)?)"/g, (whole, id, more) => {
			const shape = shapes.get(id);
			if (shape !== undefined) return `<g class="box${more}" data-box="${escape(shape)}"`;
			const [from, to] = joins.get(id)?.split('\n') ?? [];
			return from === undefined ? whole : `<g class="join${more}" data-from="${escape(from)}" data-to="${escape(to)}"`;
		});
	return { drawing, width: Math.ceil(Number(width)), height: Math.ceil(Number(height)) };
}

function frame(svg: string, bag: Bag) {
	const [, id] = /data-diagram="([^"]+)"/.exec(svg) ?? [];
	const asked = id ? bag.diagrams?.get(id) : undefined;
	if (!asked) return;
	const look = /data-look="phone"/.test(svg) ? 'phone' : 'wide';
	const { drawing, width } = clean(svg, asked);
	const part = (name: string) => `<div class="${name}"${name === 'phone' ? ' data-again' : ''} style="--w:${width}px">${drawing.replace('<svg', `<svg role="${asked.links ? 'group' : 'img'}" aria-label="${escape(asked.title)}" aria-describedby="${asked.id}-list"`)}</div>`;
	if (look === 'phone') {
		asked.down = { phone: part('phone'), wide: part('wide') };
		return '';
	}
	// One that's too wide to read across goes down on every screen.
	const turned = asked.down && width * SMALLEST > ROOM;
	const drawings = turned ? asked.down!.wide : part('wide') + (asked.down?.phone ?? '');
	return (
		`<figure class="bp-frame bp-diagram${asked.down && !turned ? ' turns' : ''}" id="${asked.id}"><figcaption>${number(asked.id)}<b dir="auto">${escape(asked.title)}</b><span class="acts">${buttons({ diagram: 'Diagram', list: 'List' })}</span></figcaption>` +
		`<div class="scroll">${drawings}</div><ol class="list" id="${asked.id}-list" data-again>${asked.list}</ol>` +
		(asked.note ? `<p class="note" dir="auto">${escape(asked.note)}</p>` : '') +
		'</figure>'
	);
}

const frameDiagrams = defineMdastPlugin({
	name: 'diagrams-frame',
	html(node, ctx) {
		if (!node.value.includes('data-diagram=')) return;
		const framed = frame(node.value, ctx.data as Bag);
		if (framed === '') ctx.removeNode(node);
		else if (framed) return asIs(framed);
	},
	mdxJsxFlowElement(node, ctx) {
		const inner = node.attributes.find((one) => one.type === 'mdxJsxAttribute' && one.name === 'set:html');
		if (typeof inner?.value !== 'string' || !inner.value.includes('data-diagram=')) return;
		const framed = frame(inner.value, ctx.data as Bag);
		if (framed === '') ctx.removeNode(node);
		else if (framed) return asIs(framed);
	},
});

/** astro-d2 adds its plugin to the end of the list, so `frame` has to be added after it. */
const last: AstroIntegration = {
	name: 'diagrams',
	hooks: {
		'astro:config:setup': ({ config }) => {
			(config.markdown.processor as unknown as { options: { mdastPlugins: unknown[] } }).options.mdastPlugins.push(frameDiagrams);
		},
		'astro:build:done': () => d2?.dispose(),
		'astro:server:done': () => d2?.dispose(),
	},
};

export const diagrams = [
	astroD2({
		// Where the site is built there's no D2 program, so this uses the one that runs in Node.
		experimental: { useD2js: true },
		inline: true,
		// It keeps a copy of each drawing. They're in the page already, so they don't belong in public/.
		output: '../node_modules/.astro/d2',
		layout: DIAGRAMS.layout,
		pad: 4,
		theme: { default: '0', dark: false },
		fonts: FONTS,
	}),
	last,
];
