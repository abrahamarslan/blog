// Opens and folds the footer. FOOTER in consts.ts decides which of these parts are on the page.
import { bind, layer } from './hotkeys';
import { play } from './sound';

const footer = document.querySelector<HTMLElement>('body > footer')!;

let watching: AbortController | undefined;
/** Moves the page by `gap()` on every frame while a part unfolds, unless you're scrolling somewhere yourself. */
const follow = (part: HTMLElement, gap: () => number) => {
	watching?.abort();
	const stop = new AbortController();
	watching = stop;
	const yours = ({ type, target }: Event) => {
		// Typing an address isn't scrolling.
		if (type !== 'keydown' || !(target as Element).matches('input')) stop.abort();
	};
	// Capturing, or the Escape that folds it would count as well.
	for (const type of ['wheel', 'touchstart', 'keydown']) {
		addEventListener(type, yours, { signal: stop.signal, passive: true, capture: true });
	}
	const step = () => {
		if (stop.signal.aborted) return;
		const by = gap();
		if (Math.abs(by) > 0.5) scrollBy({ top: by, behavior: 'instant' });
		if (part.hasAttribute('data-moving')) requestAnimationFrame(step);
		else stop.abort();
	};
	step();
};
/** Where the page shows from. On a phone the menu may have stepped aside. */
const headerBottom = () => Math.max(0, document.querySelector('body > header')?.getBoundingClientRect().bottom ?? 0);

/** What unfolds is below the bottom of the screen, so the page moves up with it. */
const reveal = () => {
	const { top, bottom } = footer.getBoundingClientRect();
	return Math.max(0, Math.min(bottom - innerHeight, top - headerBottom() - 16));
};

/** Or, for 'sheet', it opens above its row, and the page moves so that the row stays where it is. */
const hold = (strip: HTMLElement, open: boolean) => {
	const { top, height } = strip.getBoundingClientRect();
	// Folded from further up the footer, the row comes back into view.
	const place = open ? top : Math.min(top, innerHeight - height - 24);
	// Room above the ruler for the caliper's label, where there's a mouse to show it.
	const room = matchMedia('(hover: hover)').matches ? 32 : 14;
	return () => {
		const by = strip.getBoundingClientRect().top - place;
		if (!open) return by;
		// If the sheet is taller than the screen, its top is what you see.
		return Math.max(0, Math.min(by, footer.querySelector('.edge')!.getBoundingClientRect().top - headerBottom() - room));
	};
};

const unfold = async (part: HTMLElement, open: boolean) => {
	const strip = footer.querySelector<HTMLElement>('.strip');
	const gap = strip ? hold(strip, open) : reveal;
	part.setAttribute('data-moving', '');
	part.toggleAttribute('data-open', open);
	const moves = part.getAnimations();
	if (open || strip) follow(part, gap);
	await Promise.allSettled(moves.map(({ finished }) => finished));
	// Pressed again meanwhile: the newer move finishes this.
	if (part.hasAttribute('data-open') !== open || part.getAnimations().length > 0) return;
	part.removeAttribute('data-moving');
};

const writeEmail = () => footer.querySelector<HTMLElement>('.join [type=email]')!.focus({ preventScroll: true });
const isOpen = (button: Element) => button.getAttribute('aria-expanded') === 'true';

/** Opened with a key, it comes to you, and folding it takes you back to where you were. */
const byKey = (button: () => HTMLElement, isOpen: () => boolean, press: () => void) => {
	let from: { y: number; focus: Element | null } | undefined;
	const close = () => {
		press();
		if (!from) return button().focus({ preventScroll: true });
		const { y, focus } = from;
		from = undefined;
		watching?.abort();
		(focus && focus !== document.body ? (focus as HTMLElement) : button()).focus({ preventScroll: true });
		scrollTo({ top: y, behavior: 'instant' });
	};
	bind('footer', () => {
		if (isOpen()) return close();
		from = { y: scrollY, focus: document.activeElement };
		scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
		press();
		button().focus({ preventScroll: true });
	});
	layer({ order: 10, isOpen: () => isOpen() && footer.contains(document.activeElement), close });
};

/* ---------- 'row', 'sheet', 'drawn' and 'dot' ---------- */
const toggle = footer.querySelector<HTMLElement>('[data-footer-toggle]');
if (toggle) {
	const fold = document.getElementById('footer-more')!;
	const set = (open: boolean) => {
		toggle.setAttribute('aria-expanded', String(open));
		const word = toggle.querySelector('[data-word]');
		if (word) word.textContent = open ? 'Less' : 'More';
		unfold(fold, open);
	};
	const press = (open: boolean) => {
		set(open);
		play(open ? 'footerOpened' : 'footerClosed');
	};
	toggle.addEventListener('click', () => press(!isOpen(toggle)));
	footer.querySelector('[data-footer-join]')?.addEventListener('click', () => {
		press(true);
		writeEmail();
		if (!fold.matches('.drawn')) return;
		// Shows where Join has taken you.
		const form = fold.querySelector('.join')!;
		form.setAttribute('data-glow', '');
		form.addEventListener('animationend', () => form.removeAttribute('data-glow'), { once: true });
	});
	byKey(
		() => toggle,
		() => isOpen(toggle),
		() => press(!isOpen(toggle)),
	);
	// Where the newsletter sends you back to.
	if (location.hash === '#joined') set(true);

	// Folded, the row's top line is a ruler to the mouse.
	const strip = toggle.closest<HTMLElement>('.strip');
	if (strip) {
		const sheet = strip.parentElement!;
		const caliper = sheet.querySelector<HTMLElement>('.caliper')!;
		strip.addEventListener('pointermove', ({ pointerType, clientX }) => {
			if (pointerType !== 'mouse' || isOpen(toggle)) return;
			const { left, width } = strip.getBoundingClientRect();
			caliper.style.setProperty('--x', `${Math.round(Math.max(8, Math.min(width - 8, clientX - left)))}px`);
			sheet.setAttribute('data-pointing', '');
		});
		// Open, it stays where you clicked until you point at something else.
		for (const type of ['pointerleave', 'focusin']) {
			sheet.addEventListener(type, () => sheet.removeAttribute('data-pointing'));
		}
		sheet.addEventListener('pointerover', ({ target }) => {
			if (!strip.contains(target as Node)) sheet.removeAttribute('data-pointing');
		});
	}

	const dot = toggle.closest('.dot');
	if (dot) {
		new IntersectionObserver(([{ isIntersecting }], observer) => {
			if (!isIntersecting) return;
			dot.setAttribute('data-seen', '');
			observer.disconnect();
		}).observe(toggle);
	}
}

/* ---------- 'index' ---------- */
const headings = [...footer.querySelectorAll<HTMLElement>('[data-footer-panel]')];
if (headings.length > 0) {
	const drawer = footer.querySelector<HTMLElement>('.drawer')!;
	const panelOf = (heading: Element) => document.getElementById(heading.getAttribute('aria-controls')!)!;
	const choose = (chosen: HTMLElement) => {
		const open = !isOpen(chosen);
		for (const heading of headings) {
			heading.setAttribute('aria-expanded', String(open && heading === chosen));
			// While it folds, the last one stays in it.
			if (open) panelOf(heading).toggleAttribute('data-shown', heading === chosen);
		}
		unfold(drawer, open);
		if (open && panelOf(chosen).querySelector('.join')) writeEmail();
	};
	const press = (heading: HTMLElement) => {
		choose(heading);
		play(isOpen(heading) ? 'footerOpened' : 'footerClosed');
	};
	for (const heading of headings) heading.addEventListener('click', () => press(heading));
	let last = headings[0];
	byKey(
		() => last,
		() => headings.some(isOpen),
		() => press((last = headings.find(isOpen) ?? headings[0])),
	);
	if (location.hash === '#joined') choose(headings.at(-1)!);
}
