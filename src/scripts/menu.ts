// The header. The browser opens and closes the index by itself, so it works without this. Here is
// what it leaves out, such as rolling it back up, and the bar stepping aside on phones.
import { bind, layer } from './hotkeys';
import { play } from './sound';

const header = document.querySelector<HTMLElement>('header.site')!;
const index = document.getElementById('index')!;

if ('popover' in HTMLElement.prototype) {
	const button = header.querySelector<HTMLButtonElement>('[popovertarget=index]')!;
	// By itself a browser takes it away at once, and only some can wait for it to roll up first.
	index.popover = 'manual';
	const isOpen = () => index.matches(':popover-open:not([data-leaving])');
	let opened = 0;
	let since = 0;
	const open = () => {
		opened = scrollY;
		since = performance.now();
		// On its way up, it turns around where it is.
		index.removeAttribute('data-leaving');
		if (!index.matches(':popover-open')) index.showPopover();
		play('indexOpened');
	};
	const close = () => {
		if (!isOpen()) return;
		if (index.contains(document.activeElement)) button.focus({ preventScroll: true });
		index.setAttribute('data-leaving', '');
		play('indexClosed');
		const moving = [...index.children].flatMap((part) => part.getAnimations());
		Promise.all(moving.map(({ finished }) => finished)).then(
			() => index.hasAttribute('data-leaving') && gone(),
			() => {}, // It was opened again.
		);
		if (moving.length === 0) gone();
	};
	const gone = () => {
		index.removeAttribute('data-leaving');
		if (index.matches(':popover-open')) index.hidePopover();
	};
	const toggle = () => (isOpen() ? close() : open());
	button.addEventListener('click', (e) => {
		e.preventDefault();
		toggle();
	});
	bind('index', toggle);
	layer({ order: 50, isOpen, close });

	// A key gets an answer at once, and a hand sees where it came from.
	addEventListener(
		'keydown',
		(e) => {
			index.setAttribute('data-still', '');
			if (e.key !== 'Escape' || !isOpen()) return;
			// One press closes one thing.
			e.preventDefault();
			e.stopPropagation();
			close();
		},
		true,
	);
	addEventListener('pointerdown', () => index.removeAttribute('data-still'), true);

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
	addEventListener('pagehide', gone);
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
