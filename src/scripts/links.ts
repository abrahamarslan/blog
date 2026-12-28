// Two things about links, both only once there's nothing left to load: the cards that say where one goes,
// and getting the next page ready.
import { LINK_CARDS, NEXT_PAGE_READY } from '../consts';

const whenQuiet = (run: () => void) => {
	// Safari has no requestIdleCallback.
	const wait = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 300));
	if (document.readyState === 'complete') wait();
	else addEventListener('load', wait, { once: true });
};

/* A phone already shows a page when you hold its link, and a tap has to stay a tap. */
if (LINK_CARDS.on && document.getElementById('link-cards') && matchMedia('(any-hover: hover)').matches) {
	// Offline, perhaps. The links work the same without them.
	whenQuiet(() => import('./link-cards').catch(() => {}));
}

/* Chrome draws the next page in advance, from the rules in Base.astro. The others can at least fetch it. */
const { saveData = false } = (navigator as { connection?: { saveData?: boolean } }).connection ?? {};
if (NEXT_PAGE_READY && !saveData && !HTMLScriptElement.supports?.('speculationrules')) {
	const asked = new Set([location.pathname]);
	let timer = 0;
	document.addEventListener(
		'pointerover',
		(e) => {
			clearTimeout(timer);
			const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]:not([data-picture], [download])');
			if (!link || link.origin !== location.origin || link.pathname.includes('.') || asked.has(link.pathname)) return;
			timer = window.setTimeout(() => {
				asked.add(link.pathname);
				fetch(link.href, { priority: 'low' }).catch(() => asked.delete(link.pathname));
			}, e.pointerType === 'mouse' ? 80 : 0);
		},
		{ passive: true },
	);
}
