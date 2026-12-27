// The easter egg: Shift + B, or two quick clicks on the footer's empty paper, turns the site
// into a real blueprint. It lasts until the tab closes. Base.astro applies it before first paint.
import { PLOTTER } from '../consts';
import { found, play } from './sound';

const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export const isBlue = () => root.dataset.sheet === 'blue';

const paint = (blue: boolean) => {
	if (blue) root.dataset.sheet = 'blue';
	else delete root.dataset.sheet;
	document.dispatchEvent(new Event('sheetchange'));
};

let note: HTMLElement | undefined;
let timer = 0;
const tell = (text: string) => {
	if (!note) {
		note = document.createElement('p');
		note.className = 'sheet-note';
		note.setAttribute('role', 'status');
		document.body.append(note);
	}
	const line = note;
	clearTimeout(timer);
	line.classList.remove('on');
	if (!text) return;
	// A screen reader only reads what changes after the element is on the page.
	timer = window.setTimeout(() => {
		line.textContent = text;
		line.classList.add('on');
		timer = window.setTimeout(() => line.classList.remove('on'), 5000);
	}, 100);
};

let busy = false;
export const setBlue = async (blue: boolean, x = innerWidth / 2, y = innerHeight, byKey = false) => {
	if (busy || blue === isBlue()) return;
	try {
		if (blue) sessionStorage.setItem('sheet', 'blue');
		else sessionStorage.removeItem('sheet');
	} catch {
		// Storage is blocked: it still works on this page.
	}
	play(blue ? 'turnedBlue' : 'turnedLight');
	if (blue) found('blue-sheet');
	const back = byKey ? 'Shift + B to go back.' : 'Two quick taps on the footer to go back.';
	// One easter egg leads to the other.
	const next = !PLOTTER.on ? '' : byKey ? ' Shift + P draws.' : ' Hold the tb mark to draw.';
	const hint = blue ? `You found the blueprint. ${back}${next}` : '';
	if (!document.startViewTransition || calm.matches) {
		paint(blue);
		tell(hint);
		return;
	}
	busy = true;
	tell('');
	root.dataset.developing = blue ? 'in' : 'out';
	let spread: Animation | undefined;
	const change = document.startViewTransition(() => paint(blue));
	try {
		await change.ready;
		const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
		const circles = [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`];
		spread = root.animate(
			{ clipPath: blue ? circles : circles.reverse() },
			{
				duration: blue ? 750 : 450,
				easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
				fill: 'both',
				pseudoElement: `::view-transition-${blue ? 'new' : 'old'}(root)`,
			},
		);
		await change.finished;
	} catch {
		// The browser skipped the animation, for example in a hidden tab. The color has changed.
	}
	// Left in place, it would also shape the next change.
	spread?.cancel();
	delete root.dataset.developing;
	busy = false;
	tell(hint);
};

addEventListener('keydown', (e) => {
	if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.key.toLowerCase() !== 'b') return;
	if ((e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
	setBlue(!isBlue(), undefined, undefined, true);
});

const footer = document.querySelector<HTMLElement>('body > footer');
const isEmpty = (e: Event) => !(e.target as Element).closest('a, button, p, form, .plot');
// A double click would also select the nearest word.
footer?.addEventListener('mousedown', (e) => e.detail > 1 && isEmpty(e) && e.preventDefault());
let last = { time: -Infinity, x: 0, y: 0 };
footer?.addEventListener('click', (e) => {
	if (!isEmpty(e)) return;
	const { timeStamp: time, clientX: x, clientY: y } = e;
	const twice = time - last.time < 450 && Math.hypot(x - last.x, y - last.y) < 40;
	last = twice ? { time: -Infinity, x, y } : { time, x, y };
	if (twice) setBlue(!isBlue(), x, y);
});

// The Back button can bring back a page from before the change.
addEventListener('pageshow', (e) => {
	if (!e.persisted) return;
	try {
		const blue = sessionStorage.getItem('sheet') === 'blue';
		if (blue !== isBlue()) paint(blue);
	} catch {
		// Storage is blocked: leave the page as it was.
	}
});

console.info(`%cEvery sheet has another side. Shift + B.${PLOTTER.on ? ' And somebody to draw on it. Shift + P.' : ''}`, 'color:#fff;background:#0f2c82;padding:4px 8px');
