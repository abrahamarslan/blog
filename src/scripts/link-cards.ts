// A small card about where a link goes. The words came with the page and nothing is asked of other sites.
// It's a copy for people who point: the link itself is what a keyboard and a screen reader use.
import { LINK_CARDS } from '../consts';
import type { LinkCard } from '../lib/link-cards';
import css from '../styles/link-cards.css?inline';
import { layer } from './hotkeys';
import { make } from './copy';
import { wear } from './wear';

const cards: Record<string, LinkCard> = JSON.parse(document.getElementById('link-cards')!.textContent!);
/** The same rule as in src/lib/link-cards.ts. */
const LINKS = '#main :is(.bp-link, .prose a:not([class]))';
const cardOf = (link: Element) => {
	const address = link.getAttribute('href') ?? '';
	return Object.hasOwn(cards, address) ? cards[address] : undefined;
};
const links = [...document.querySelectorAll<HTMLAnchorElement>(LINKS)].filter(cardOf);

if (links.length > 0 && 'popover' in HTMLElement.prototype) {
	wear(css);
	/** Long enough to cross from the link to its card. */
	const LEAVE = 180;
	const GAP = 12;

	const sheet = make('a', 'link-card');
	sheet.popover = 'manual';
	sheet.ariaHidden = 'true';
	sheet.tabIndex = -1;
	document.body.append(sheet);

	/* ---------- What's on it ---------- */
	const drawn = new Map<LinkCard, HTMLImageElement>();
	const pictureOf = (card: LinkCard) => {
		if (!card.picture) return;
		let img = drawn.get(card);
		if (!img) {
			const { src, w, h } = card.picture;
			img = make('img', w / h > 1.15 ? 'wide' : 'tall');
			img.alt = '';
			img.width = w;
			img.height = h;
			img.decoding = 'async';
			img.fetchPriority = 'low';
			img.addEventListener('error', () => {
				delete card.picture;
				drawn.get(card)?.remove();
			});
			img.src = src;
			drawn.set(card, img);
		}
		return img;
	};
	const fill = (card: LinkCard) => {
		const picture = pictureOf(card);
		const words = make('span', 'words');
		const title = make('b', '', card.title);
		title.dir = 'auto';
		words.append(title);
		if (card.text) words.append(Object.assign(make('span', 'text', card.text), { dir: 'auto' }));
		for (const line of card.list ?? []) words.append(Object.assign(make('span', 'line', line), { dir: 'auto' }));
		const facts = make('span', 'facts');
		facts.append(...card.facts.map((fact) => make('span', '', fact)));
		facts.toggleAttribute('data-out', card.out ?? false);
		sheet.classList.toggle('beside', picture?.className === 'tall');
		sheet.replaceChildren(...(picture ? [picture] : []), words, facts);
	};

	/* ---------- Where it goes ---------- */
	let current: HTMLAnchorElement | undefined;
	let timer = 0;
	let closedAt = -Infinity;
	const headerEnds = () => Math.max(0, document.querySelector('body > header')?.getBoundingClientRect().bottom ?? 0);

	/** A link can wrap. The card belongs to the line the mouse is on. */
	const place = (x?: number, y?: number) => {
		const lines = [...current!.getClientRects()].filter(({ width }) => width > 1);
		const near = (line: DOMRect) => (y === undefined ? 0 : Math.abs((line.top + line.bottom) / 2 - y));
		const line = lines.reduce((best, one) => (near(one) < near(best) ? one : best), lines[0]);
		if (!line) return;
		// In a low window the words matter more than the picture.
		const most = Math.max(innerHeight - line.bottom, line.top - headerEnds()) - GAP - 12;
		if (sheet.offsetHeight > most) sheet.querySelector('.wide')?.remove();
		const { offsetWidth: width, offsetHeight: height } = sheet;
		const room = document.documentElement.clientWidth;
		const under = line.bottom + GAP + height + 12 <= innerHeight || line.top - GAP - height < headerEnds() + 8;
		// Where the mouse is, or where the link starts.
		const point = Math.max(line.left + 8, Math.min(line.right - 8, x ?? line.left + 24));
		const left = Math.max(12, Math.min(point - 28, room - width - 12));
		sheet.style.left = `${left}px`;
		sheet.style.top = `${under ? line.bottom + GAP - 5 : line.top - height - GAP}px`;
		sheet.style.setProperty('--at', `${Math.max(10, Math.min(width - 10, point - left))}px`);
		sheet.dataset.side = under ? 'under' : 'over';
	};
	const close = () => {
		clearTimeout(timer);
		if (!current) return;
		current = undefined;
		closedAt = performance.now();
		sheet.hidePopover();
	};
	const open = (link: HTMLAnchorElement, x?: number, y?: number) => {
		clearTimeout(timer);
		if (link === current) return;
		if (current) sheet.hidePopover();
		current = link;
		fill(cardOf(link)!);
		sheet.href = link.href;
		sheet.target = link.target;
		sheet.showPopover();
		place(x, y);
	};
	const later = (run: () => void, ms: number) => {
		clearTimeout(timer);
		timer = window.setTimeout(run, ms);
	};

	/* ---------- When it shows ---------- */
	for (const link of links) {
		let at = [0, 0];
		const track = (e: PointerEvent) => (at = [e.clientX, e.clientY]);
		link.addEventListener('pointerenter', (e) => {
			// Not for a finger, nor while words are being selected.
			if (e.pointerType === 'touch' || e.buttons) return;
			track(e);
			// Going from one link to the next, there's no need to wait again.
			const soon = current || performance.now() - closedAt < 300;
			later(() => open(link, ...(at as [number, number])), soon ? 70 : LINK_CARDS.wait);
		});
		link.addEventListener('pointermove', track, { passive: true });
		link.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && later(close, LEAVE));
		link.addEventListener('focus', () => link.matches(':focus-visible') && later(() => open(link), LINK_CARDS.wait));
		link.addEventListener('blur', close);
	}
	// Pressing it would take the focus from the link, which closes it before the click.
	sheet.addEventListener('mousedown', (e) => e.preventDefault());
	sheet.addEventListener('pointerenter', () => clearTimeout(timer));
	sheet.addEventListener('pointerleave', () => later(close, LEAVE));
	addEventListener('pointerdown', (e) => !sheet.contains(e.target as Node) && close());
	addEventListener('scroll', close, { passive: true });
	addEventListener('resize', close);
	addEventListener('blur', close);
	addEventListener('pagehide', close);
	layer({ order: 95, isOpen: () => current !== undefined, close });

	/* ---------- Its picture, before it's needed ---------- */
	const { saveData = false } = (navigator as { connection?: { saveData?: boolean } }).connection ?? {};
	if (!saveData) {
		const near = new IntersectionObserver(
			(entries) => {
				for (const { isIntersecting, target } of entries) {
					if (!isIntersecting) continue;
					near.unobserve(target);
					pictureOf(cardOf(target)!);
				}
			},
			{ rootMargin: '30%' },
		);
		for (const link of links) near.observe(link);
	}
}
