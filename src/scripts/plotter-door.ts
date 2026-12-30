// The ways into the plotter: its shortcut, or holding the tb mark in the footer. It's an easter egg,
// so nothing on the page says so. The blue sheet's note does.
import { PLOTTER } from '../consts';
import { bind } from './hotkeys';

/** Long enough that nobody does it by accident, and as long as a phone's own long press. */
const HOLD = 550;

// The third easter egg is a page of its own.
bind('wall', () => location.assign('/wall/'), () => location.pathname !== '/wall/');

if (PLOTTER.on) {
	let busy = false;
	const toggle = async (byKey: boolean) => {
		if (busy) return;
		busy = true;
		try {
			(await import('./plotter')).toggle(byKey);
		} catch {
			// Offline before it was ever opened: nothing happens, and it can be tried again.
		}
		busy = false;
	};

	bind('plotter', () => toggle(true));

	const footer = document.querySelector<HTMLElement>('body > footer');
	for (const mark of footer?.querySelectorAll<HTMLElement>('.home, .brand, .id') ?? []) {
		mark.setAttribute('data-holds', '');
		mark.style.setProperty('--hold', `${HOLD}ms`);
		let from: { x: number; y: number; timer: number } | undefined;
		let held = false;
		const drop = () => {
			clearTimeout(from?.timer);
			from = undefined;
			mark.removeAttribute('data-held');
		};
		mark.addEventListener('pointerdown', (e) => {
			held = false;
			if (e.button !== 0 || !e.isPrimary) return drop();
			const timer = window.setTimeout(() => {
				held = true;
				drop();
				toggle(false);
			}, HOLD);
			from = { x: e.clientX, y: e.clientY, timer };
			mark.setAttribute('data-held', '');
		});
		mark.addEventListener('pointermove', (e) => from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10 && drop());
		for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'dragstart']) mark.addEventListener(type, drop);
		// A phone would offer to open the link in a new tab. A right click still can.
		mark.addEventListener('contextmenu', (e) => (from || held) && e.preventDefault());
		// Letting go is the end of the hold, not a click on the link.
		mark.addEventListener('click', (e) => {
			if (!held) return;
			held = false;
			e.preventDefault();
			e.stopPropagation();
		});
	}
}
