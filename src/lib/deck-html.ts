// The parts of a deck, as HTML. It only needs what it's given, so a page in docs/ can use it in the browser too.
import { SLIDES } from '../consts';
import { type Icon, icon } from './icons';
import { alongBar, evenly } from './sheets';
import { type DeckData, drawSlide, readSlide } from './slides';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface Drawn {
	id: string;
	name?: string;
	bare?: boolean;
	minutes?: number;
	deck?: DeckData;
	/** A PDF's address, the shape and name of each page, and a picture of the first. */
	pdf?: { url: string; shapes: number[]; names: string[]; title?: string; cover?: string };
}
export const NONE = 'Nothing to add to this one.';
export const ratioOf = ({ size }: DeckData) => (size === 'A4' ? 210 / 297 : 16 / 9);

const tool = (act: string, name: Icon, label: string, more = '') => `<button type="button" data-do="${act}"${more}>${icon(name)}<span>${label}</span></button>`;
/** The second half of a label goes where there's no room for it. */
const long = (short: string, rest: string) => `${short}<i> ${rest}</i>`;

const PENS: [string, Icon, string][] = [
	['pen', 'draw', 'Pencil'],
	['mark', 'marker', 'Marker'],
	['box', 'box', 'Box'],
	['rub', 'eraser', 'Eraser'],
];

export function deckHtml({ id, name, bare, minutes, deck, pdf }: Drawn) {
	const called = name ?? deck?.name ?? pdf?.title ?? 'PDF';
	const shapes = pdf?.shapes ?? deck!.slides.map(() => ratioOf(deck!));
	const names = pdf?.names ?? deck!.slides.map(({ title, top }, i) => title || top || `Slide ${i + 1}`);
	const count = shapes.length;
	const thing = pdf || deck!.size === 'A4' ? 'page' : 'slide';
	const noted = deck?.slides.some(({ note }) => note);
	const pages = shapes.map((shape, i) => {
		const inside = deck ? drawSlide(deck, i) : i === 0 && pdf?.cover ? `<img src="${escape(pdf.cover)}" alt="The first page" decoding="async">` : '';
		const note = deck?.slides[i].note;
		return (
			`<li id="${id}-${i + 1}" data-name="${escape(names[i])}"${note ? ` data-note="${escape(note)}"` : ''} style="--r:${shape.toFixed(4)}">` +
			`<div class="pg">${inside}<svg class="ink" viewBox="0 0 1000 ${Math.round(1000 / shape)}" aria-hidden="true"></svg></div>` +
			`<a class="pick" href="#${id}-${i + 1}"><b>${i + 1}</b> ${escape(names[i])}</a></li>`
		);
	});
	const file = pdf ? escape(pdf.url) : '';
	const menu = [
		tool('link', 'link', `Copy a link to this ${thing}`),
		pdf ? `<a href="${file}" target="_blank">${icon('file')}<span>Open the PDF</span></a>` : tool('save', 'download', 'Save as PDF'),
		...(pdf && SLIDES.draw ? [tool('draw', 'draw', 'Draw on it', ' aria-pressed="false"')] : []),
		...(pdf ? [tool('turn', 'turn', 'Turn it'), tool('dim', 'moon', 'Dark paper', ' aria-pressed="false"')] : []),
		...(deck && deck.size !== 'A4' ? [tool('rehearse', 'timer', 'Rehearse')] : []),
	];
	const tools =
		(count > 1 ? tool('all', 'grid', long('All', `${thing}s`), ' aria-pressed="false"') : '') +
		tool('find', 'search', 'Find', ' aria-expanded="false"') +
		(pdf ? tool('zoom', 'zoom', 'Bigger') : SLIDES.draw ? tool('draw', 'draw', 'Draw', ' aria-pressed="false"') : '') +
		tool('show', 'whole', long('Full', 'screen')) +
		tool('more', 'more', 'More', ' aria-expanded="false"');

	return (
		`<section class="bp-deck not-prose" id="slides-${id}" data-id="${id}" data-thing="${thing}"${pdf ? ` data-pdf="${file}"` : ''}${minutes ? ` data-minutes="${minutes}"` : ''}${count > 60 ? ' data-many' : ''} data-name="${escape(called)}" style="--r:${Math.max(...shapes).toFixed(4)};--tall:${Math.min(...shapes).toFixed(4)}" aria-label="${escape(called)}, ${count} ${thing}${count === 1 ? '' : 's'}">` +
		(bare ? '' : `<header><b>${escape(called)}</b><span>${count} ${thing}${count === 1 ? '' : 's'}</span></header>`) +
		`<div class="stage" tabindex="0" role="group" aria-label="${thing === 'slide' ? 'The slides' : 'The pages'}"><ol>${pages.join('')}</ol></div>` +
		`<div class="pens" role="group" aria-label="Pens" hidden>${PENS.map(([key, mark, label]) => `<button type="button" data-pen="${key}" aria-pressed="false">${icon(mark)}<span>${label}</span></button>`).join('')}${tool('undo', 'undo', 'Undo')}${tool('clear', 'trash', 'Clear')}</div>` +
		`<div class="where"><p><b data-n>1</b> <span data-called>${escape(names[0])}</span></p>${count > 1 ? alongBar(thing, evenly(count)) : ''}<button class="leave" type="button" data-do="show" aria-label="Leave full screen">${icon('part', 20)}</button></div>` +
		`<form class="find" role="search" hidden><input type="search" aria-label="Find in the ${thing}s" placeholder="Find a word" autocomplete="off" enterkeyhint="search"><span role="status"></span><button type="button" data-do="hit-back" aria-label="Previous match">${icon('up', 20)}</button><button type="submit" aria-label="Next match">${icon('down', 20)}</button></form>` +
		`<div class="tools" role="group" aria-label="What you can do">${tools}<div class="menu" hidden>${menu.join('')}</div></div>` +
		(noted ? `<details class="bp-mine"${SLIDES.notes === 'open' ? ' open' : ''}><summary>${icon('note')}<b>Note</b><span class="peek" dir="auto" aria-hidden="true">${escape(deck!.slides[0].note)}</span>${icon('down')}</summary><div class="note"><p>${escape(deck!.slides[0].note || NONE)}</p></div></details>` : '') +
		(deck ? `<details class="bp-mine read"><summary>${icon('spoken')}<b>Read it as text</b><span class="peek"></span>${icon('down')}</summary><ol data-again>${deck.slides.map((slide) => `<li>${readSlide(slide)}</li>`).join('')}</ol></details>` : `<noscript><p class="plain"><a href="${file}">Open the PDF</a></p></noscript>`) +
		`</section>`
	);
}
