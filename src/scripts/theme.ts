// Light and dark. The switch works like a lamp: light spreads from it across the page, and going dark
// it draws back in. Base.astro applies a saved choice before first paint; this handles changes.
import { play } from './sound';

type Theme = 'light' | 'dark';

const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = (): Theme => (system.matches ? 'dark' : 'light');
const painted = () => (root.dataset.theme as Theme | undefined) ?? systemTheme();

/** What the reader wants. While the light is moving, the page can still be the other one. */
let theme = painted();
export const getTheme = () => theme;

const paint = () => {
	// Choosing the system's own theme clears the override, so the site follows it again.
	if (theme === systemTheme()) delete root.dataset.theme;
	else root.dataset.theme = theme;
	document.dispatchEvent(new Event('themechange'));
};
/** All at once. Links and buttons fade their own colors, and would arrive after the page. */
const cut = () => {
	root.dataset.lamp = 'cut';
	paint();
	getComputedStyle(root).color;
	delete root.dataset.lamp;
};

/** The sun over the street, when that's what was pressed. The light comes and goes at its rim. */
interface Sun {
	button: HTMLElement;
	rim: number;
}
let sun: Sun | undefined;
/** The moon takes this long to leave one bead of sun. The page waits, and then goes dark into it. */
const COVER = 330;
/** The switch that's showing. The footer can hold several. */
const findLamp = () => sun?.button ?? [...document.querySelectorAll<HTMLElement>('theme-toggle button')].find((el) => el.getClientRects().length > 0);
/** The middle of the switch, or the edge of the screen nearest to it. */
const lampAt = (on: boolean) => {
	const lamp = findLamp();
	if (!lamp) return [innerWidth / 2, innerHeight];
	const { left, top, width, height } = lamp.getBoundingClientRect();
	const within = (n: number, most: number) => Math.max(0, Math.min(most, n));
	return [within(left + width / 2 + (sun?.rim ?? 0) * (on ? 1 : -1), innerWidth), within(top + height / 2, innerHeight)];
};

/** How much of the light is full strength. The rest is its soft edge, set in sheet.css too. */
const CORE = 0.6;
let moving = false;
let light: Animation | undefined;

const shine = async () => {
	if (moving) {
		// Pressed again halfway: the light turns around where it is.
		light?.reverse();
		return;
	}
	if (!document.startViewTransition || calm.matches || !CSS.supports('mask-size', '1px')) return cut();
	moving = true;
	const on = theme === 'light';
	if (sun && !on) {
		await new Promise((done) => setTimeout(done, COVER));
		// Pressed again while the moon was on its way.
		if ((theme as Theme) === 'light') {
			moving = false;
			if (painted() !== theme) cut();
			return;
		}
	}
	const [x, y] = lampAt(on);
	root.dataset.lamp = on ? 'on' : 'off';
	const change = document.startViewTransition(paint);
	try {
		await change.ready;
		const size = (2 * Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) / CORE;
		const frames = [
			{ maskSize: '0px 0px', maskPosition: `${x}px ${y}px` },
			{ maskSize: `${size}px ${size}px`, maskPosition: `${x - size / 2}px ${y - size / 2}px` },
		];
		light = root.animate(on ? frames : frames.reverse(), {
			duration: on ? 620 : 480,
			easing: on ? 'cubic-bezier(0.4, 0, 0.3, 1)' : 'cubic-bezier(0.5, 0, 0.3, 1)',
			fill: 'both',
			// The lit page is on top both ways: the new one coming in, or the old one leaving.
			pseudoElement: `::view-transition-${on ? 'new' : 'old'}(root)`,
		});
		// Pressed again before it began.
		if ((theme === 'light') !== on) light.finish();
		await light.finished;
	} catch {
		// The browser skipped it, for example in a hidden tab.
	}
	// If it was turned around, the page has to follow.
	if (painted() !== theme) paint();
	await change.finished.catch(() => {});
	light?.cancel();
	light = undefined;
	delete root.dataset.lamp;
	moving = false;
	if (painted() !== theme) cut();
};

// While the light moves, its picture covers the page and takes the clicks. The switch still gets its own.
addEventListener('click', (e) => {
	if (!moving || e.target !== root) return;
	const lamp = findLamp();
	const { left, right, top, bottom } = lamp?.getBoundingClientRect() ?? new DOMRect(-1, -1);
	if (e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom) lamp!.click();
});

export const setTheme = (next: Theme, by?: Sun) => {
	if (next === theme) return;
	theme = next;
	if (!moving) sun = by;
	document.dispatchEvent(new Event('themeturn'));
	play(next === 'dark' ? 'turnedDark' : 'turnedLight');
	try {
		if (next === systemTheme()) localStorage.removeItem('theme');
		else localStorage.setItem('theme', next);
	} catch {
		// Storage is blocked: the choice still applies to this page.
	}
	shine();
};

/** Changed in another tab, or on a later page before the Back button brought this one back. */
const catchUp = () => {
	if (moving) return;
	try {
		const kept = localStorage.getItem('theme');
		theme = kept === 'light' || kept === 'dark' ? kept : systemTheme();
	} catch {
		return;
	}
	if (painted() !== theme) cut();
};
addEventListener('storage', (e) => (e.key === 'theme' || e.key === null) && catchUp());
addEventListener('pageshow', (e) => e.persisted && catchUp());
// Drawn in advance, and the theme was changed before anyone came.
document.addEventListener('prerenderingchange', catchUp);
system.addEventListener('change', () => {
	if (moving) return;
	theme = painted();
	cut();
});
