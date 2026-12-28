// Steps back from the page: at half size, or small enough to see all of it. What you were reading
// stays where it was on the screen. Click a spot to land on it, or a section's name for its start.
// Escape takes you back.
import { getHotkeyManager } from '@tanstack/hotkeys';
import css from '../styles/scale.css?inline';
import { play } from './sound';
import { wear } from './wear';

wear(css);

export type Ratio = '1:1' | '1:2' | 'fit';
interface Part {
	name: string;
	/** From the top of the sheet, at full size. */
	top: number;
	bottom: number;
	from?: HTMLElement;
	button?: HTMLButtonElement;
}

const root = document.documentElement;
const main = document.getElementById('main')!;
const header = document.querySelector('body > header');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Smaller than this, a page is only a gray line. A longer one scrolls. */
const SMALLEST = 12;
/** Above the small sheet, for its width. */
const ABOVE = 40;

let ratio: Ratio = '1:1';
export const isSmall = () => ratio !== '1:1';

let parts: Part[] = [];
let over: HTMLElement | undefined;
/** The measurements. They're outside the sheet, so they stay the size they are. */
let dims: HTMLElement | undefined;
let bar: HTMLElement | undefined;
let stilled: Element[] = [];
let motion: Animation | undefined;
let spot = { y: 0, focus: null as Element | null };
let chosen = 0;
/** Where the sheet starts on the page, at full size. */
let edge = 0;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name = '', to?: Element) => {
	const el = document.createElement(tag);
	el.className = name;
	to?.append(el);
	return el;
};
const headerEnds = () => Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Drawings use whole ratios, so "fit" is the first of 1:2, 1:3, 1:4 that does. */
const partOf = (to: Ratio, height: number) => {
	if (to === '1:1') return 1;
	if (to === '1:2') return 2;
	const room = innerHeight - headerEnds() - 110 - ABOVE;
	return clamp(Math.ceil(height / Math.max(160, room)), 2, SMALLEST);
};

const nameOf = (el: HTMLElement) => {
	if (el.matches('.bp-title-block')) return 'Title block';
	if (el.matches('[data-footnotes]')) return 'Notes';
	if (el.dataset.short) return el.dataset.short;
	const copy = el.cloneNode(true) as HTMLElement;
	for (const extra of copy.querySelectorAll('svg, .bp-no, .katex-mathml, .bp-ref, sup')) extra.remove();
	return copy.textContent!.replace(/\s+/g, ' ').trim();
};
/** Where each section starts, from the headings that are on the page already. */
const findParts = (height: number) => {
	const edge = main.getBoundingClientRect().top;
	const end = height - parseFloat(getComputedStyle(main).paddingBottom);
	const found: Part[] = [...main.querySelectorAll<HTMLElement>('h2, .bp-title-block, [data-footnotes]')]
		.filter((el) => el.getClientRects().length > 0 && !el.parentElement!.closest('.bp-title-block, [data-footnotes], .bp-nav, .scale-over'))
		.map((el) => ({ name: nameOf(el), top: Math.round(el.getBoundingClientRect().top - edge), bottom: 0, from: el }))
		.sort((a, b) => a.top - b.top);
	found.unshift({ name: 'Top', top: 0, bottom: 0 });
	// Two headings side by side share a part.
	const kept = found.filter(({ top }, i) => i === 0 || top - found[i - 1].top > 24);
	return kept.map((part, i) => ({ ...part, bottom: kept[i + 1]?.top ?? Math.max(end, part.top + 40) }));
};

const step = (to: number) => {
	chosen = clamp(to, 0, parts.length - 1);
	const button = parts[chosen].button!;
	button.focus({ preventScroll: true });
	play('chosen');
	const { top, bottom } = button.getBoundingClientRect();
	if (top < headerEnds() + 16 || bottom > innerHeight - 96) {
		scrollBy({ top: top - headerEnds() - (innerHeight - headerEnds()) * 0.3, behavior: calm.matches ? 'instant' : 'smooth' });
	}
};
const keys = getHotkeyManager();
keys.register('ArrowDown', () => step(chosen + 1), { enabled: isSmall });
keys.register('ArrowUp', () => step(chosen - 1), { enabled: isSmall });
keys.register('Home', () => step(0), { enabled: isSmall });
keys.register('End', () => step(parts.length - 1), { enabled: isSmall });

/** How many characters fit on a line, counted in the page's longest paragraphs. */
const lineLength = () => {
	const long = [...main.querySelectorAll<HTMLElement>('.prose > p')]
		.filter((p) => p.textContent!.length > 150 && !p.querySelector('.katex'))
		.sort((a, b) => b.textContent!.length - a.textContent!.length)
		.slice(0, 4);
	let [characters, width] = [0, 0];
	for (const p of long) {
		const words = document.createRange();
		words.selectNodeContents(p);
		// All its lines, end to end.
		for (const line of words.getClientRects()) width += line.width;
		characters += p.textContent!.replace(/\s+/g, ' ').trim().length;
	}
	return width ? Math.round((characters / width) * long[0].getBoundingClientRect().width) : 0;
};
const measure = (height: number) => {
	dims?.remove();
	dims = make('div', 'scale-dims', document.body);
	dims.ariaHidden = 'true';
	const line = lineLength();
	make('span', '', make('p', 'wide', dims)).textContent = line ? `${line} characters` : `${main.clientWidth} px`;
	const minutes = Math.round(Number(main.querySelector<HTMLElement>('.bp-nav')?.dataset.minutes ?? 0));
	make('span', '', make('p', 'tall', dims)).textContent = `${height.toLocaleString('en')} px${minutes ? `, ${minutes} min` : ''}`;
};

/** Everything drawn on the small sheet, in the sheet's own measurements. */
const draw = (height: number) => {
	measure(height);
	over?.remove();
	over = make('div', 'scale-over', main);

	const top = main.offsetTop;
	const [from, to] = [clamp(spot.y + headerEnds() - top, 0, height), clamp(spot.y + innerHeight - top, 0, height)];
	if (to - from > 80) {
		const here = make('p', 'here', over);
		here.style.cssText = `top:${from}px;height:${to - from}px`;
		make('span', '', here).textContent = 'You were here';
	}
	const list = make('ol', '', over);
	list.ariaLabel = 'Sections';
	for (const [i, part] of parts.entries()) {
		const button = (part.button = make('button', '', make('li', '', list)));
		button.type = 'button';
		button.style.cssText = `top:${part.top}px;height:${part.bottom - part.top}px`;
		make('span', '', button).textContent = part.name;
		button.addEventListener('focus', () => (chosen = i));
		button.addEventListener('click', (e) => {
			// A key press has no spot, and the name stands for the whole section.
			if (e.detail === 0 || (e.target as Element).matches('span')) return go('1:1', part);
			const { top, height: small } = main.getBoundingClientRect();
			go('1:1', part, { at: ((e.clientY - top) / small) * main.offsetHeight, on: e.clientY });
		});
	}
};
/** Names that would run into each other wait until you point at them. */
const spread = (scale: number) => {
	// Beside a very narrow sheet, "You were here" would cover them. Its frame is enough.
	over!.toggleAttribute('data-narrow', main.offsetWidth * scale < 130);
	let last = -Infinity;
	for (const { top, button } of parts) {
		const tight = top * scale - last < 22;
		button!.toggleAttribute('data-tight', tight);
		if (!tight) last = top * scale;
	}
};

const buildBar = () => {
	bar = make('div', 'scale-bar', document.body);
	bar.setAttribute('role', 'group');
	bar.ariaLabel = 'Scale';
	for (const [to, name, label] of [
		['1:1', '1:1', 'Full size'],
		['1:2', '1:2', 'Half size'],
		['fit', 'Fit', 'Fit the whole page'],
	] as const) {
		const button = make('button', '', bar);
		button.type = 'button';
		button.textContent = name;
		button.ariaLabel = label;
		button.dataset.to = to;
		button.addEventListener('click', () => to !== ratio && go(to));
	}
	make('p', '', bar).textContent = matchMedia('(hover: hover)').matches ? 'Pick a spot' : 'Tap a spot';
};
const label = (n: number) => {
	for (const button of bar?.querySelectorAll<HTMLElement>('button') ?? []) {
		if (button.dataset.to === ratio) button.setAttribute('aria-current', 'true');
		else button.removeAttribute('aria-current');
	}
	for (const place of document.querySelectorAll('[data-ratio]')) place.textContent = `1:${n}`;
};

const settle = () => {
	motion = undefined;
	if (isSmall()) return;
	delete root.dataset.scale;
	main.removeAttribute('style');
	over?.remove();
	over = undefined;
	dims?.remove();
	dims = undefined;
	bar?.remove();
	bar = undefined;
	// Whatever measured the page while it was small measures it again.
	dispatchEvent(new Event('resize'));
};

const lay = (to: Ratio) => {
	const height = main.offsetHeight;
	const n = partOf(to, height);
	main.style.transform = n === 1 ? '' : `scale(${1 / n})`;
	// Scaling leaves the page as tall as it was, so what's below has to be pulled up.
	main.style.marginBottom = n === 1 ? '' : `${-height * (1 - 1 / n)}px`;
	main.style.marginTop = n === 1 ? '' : `${ABOVE}px`;
	main.style.setProperty('--n', String(n));
	if (dims) {
		const { offsetTop: top, offsetLeft: left, offsetWidth: width } = main;
		dims.style.cssText = `--n:${n};top:${top}px;left:${left + width / 2}px;height:${height / n}px;--sheet:${width / n}px`;
	}
	return { height, n };
};

/** `landing` is a place on the sheet, and where it is on the screen. */
const go = (to: Ratio, part?: Part, landing?: { at: number; on: number }) => {
	const before = main.getBoundingClientRect();
	const was = before.height / main.offsetHeight;
	motion?.cancel();
	motion = undefined;
	const leaving = ratio === '1:1' && to !== '1:1';
	if (leaving) {
		// Pressed again on the way back, it's still the same place.
		if (!root.dataset.scale) spot = { y: scrollY, focus: document.activeElement };
		main.style.transform = '';
		main.style.marginBottom = '';
		main.style.marginTop = '';
		edge = main.offsetTop;
	}
	ratio = to;
	root.dataset.scale = to === '1:1' ? 'back' : to;
	if (leaving) {
		parts = findParts(main.offsetHeight);
		draw(main.offsetHeight);
		if (!bar) buildBar();
		stilled = [...main.children].filter((el) => el !== over && !el.hasAttribute('inert'));
		for (const el of stilled) el.setAttribute('inert', '');
	}
	const { height, n } = lay(to);
	const top = main.offsetTop;
	const middle = headerEnds() + (innerHeight - headerEnds()) * 0.42;
	let y = spot.y;
	if (to === 'fit') y = 0;
	else if (to === '1:2') y = top + clamp(spot.y + middle - edge, 0, height) / n - middle;
	else if (landing) {
		// It grows under the pointer. Near the top or bottom of the screen, it moves in a little.
		const room = innerHeight - headerEnds();
		y = top + landing.at - clamp(landing.on, headerEnds() + room * 0.2, headerEnds() + room * 0.7);
	}
	else if (part) y = part.top === 0 ? 0 : top + part.top - headerEnds() - 20;
	scrollTo({ top: y, behavior: 'instant' });
	label(n);
	play(1 / n < was ? 'zoomed' : 'unzoomed');

	if (to === '1:1') {
		for (const el of stilled) el.removeAttribute('inert');
		stilled = [];
		const next = part?.from ?? (part ? main : spot.focus);
		if (part && next && (next as HTMLElement).tabIndex < 0) {
			(next as HTMLElement).tabIndex = -1;
			(next as HTMLElement).style.outline = 'none';
		}
		(next as HTMLElement | null)?.focus?.({ preventScroll: true });
	} else {
		spread(1 / n);
		if (leaving) {
			const at = spot.y + middle - edge;
			chosen = Math.max(0, parts.findLastIndex((one) => one.top <= at));
			parts[chosen].button!.focus({ preventScroll: true });
		}
	}

	if (calm.matches) return settle();
	const by = before.top - main.getBoundingClientRect().top;
	motion = main.animate([{ transform: `translateY(${by}px) scale(${was})` }, { transform: `translateY(0) scale(${1 / n})` }], {
		duration: 440,
		easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
	});
	motion.finished.then(settle, () => {});
};
/** Asking for the size it already has goes back to full size. */
export const toggle = (to: Ratio) => {
	if (to === '1:1' && !isSmall()) return;
	go(to === ratio ? '1:1' : to);
};

let width = innerWidth;
let tall = innerHeight;
addEventListener('resize', () => {
	if (!isSmall() || (innerWidth === width && innerHeight === tall)) return;
	const turned = innerWidth !== width;
	[width, tall] = [innerWidth, innerHeight];
	motion?.finish();
	if (turned) {
		// The words have moved to other lines.
		main.style.transform = '';
		main.style.marginTop = '';
		edge = main.offsetTop;
		parts = findParts(main.offsetHeight);
		draw(main.offsetHeight);
		chosen = clamp(chosen, 0, parts.length - 1);
	}
	const { n } = lay(ratio);
	spread(1 / n);
	label(n);
});
