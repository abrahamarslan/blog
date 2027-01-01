// The header. The browser opens and closes the index by itself, so it works without this. Here is
// what it leaves out, and the bar stepping aside on phones.
import { bind, layer } from './hotkeys';
import { play } from './sound';

const header = document.querySelector<HTMLElement>('header.site')!;
const index = document.getElementById('index')!;

if ('popover' in HTMLElement.prototype) {
	const isOpen = () => index.matches(':popover-open');
	const close = () => isOpen() && index.hidePopover();
	let opened = 0;
	let since = 0;
	// Before, not after: a scroll can arrive between the two.
	index.addEventListener('beforetoggle', () => {
		opened = scrollY;
		since = performance.now();
	});
	index.addEventListener('toggle', () => play(isOpen() ? 'indexOpened' : 'indexClosed'));
	bind('index', () => index.togglePopover());
	layer({ order: 50, isOpen, close });

	// A click beside it only closes it. It doesn't also follow the link that was under the finger.
	let wasOpen = false;
	addEventListener('pointerdown', () => (wasOpen = isOpen()), true);
	addEventListener(
		'click',
		(e) => {
			if (!wasOpen || header.contains(e.target as Node)) return;
			wasOpen = false;
			e.preventDefault();
			e.stopPropagation();
			close();
		},
		true,
	);
	// Scrolling away means you're reading again.
	addEventListener(
		'scroll',
		() => {
			if (!isOpen()) return;
			// The page can still be gliding when the index opens.
			if (performance.now() - since < 600) opened = scrollY;
			else if (Math.abs(scrollY - opened) > 80) close();
		},
		{ passive: true },
	);
	// Going back to this page shouldn't find it open.
	addEventListener('pagehide', close);
} else index.hidden = true;

// On phones the menu steps aside while you read down, and returns as soon as you scroll up.
let from = scrollY;
addEventListener(
	'scroll',
	() => {
		// A phone can pull past either end of the page; that isn't reading.
		const y = Math.min(Math.max(scrollY, 0), document.documentElement.scrollHeight - innerHeight);
		// Nor is the page getting shorter as the footer folds.
		if (document.querySelector('.folds[data-moving]:not([data-open])')) from = y;
		if (Math.abs(y - from) < 8) return;
		header.toggleAttribute('data-away', y > from && y > 120);
		from = y;
	},
	{ passive: true },
);
