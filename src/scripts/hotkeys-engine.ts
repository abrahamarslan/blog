import { type RegisterableHotkey, formatForAria, formatForDisplay, getHotkeyManager } from '@tanstack/hotkeys';
import { HOTKEYS, PLOTTER } from '../consts';
import { type HotkeyId, actions, bind, keyName, layers } from './hotkeys';
import { tell } from './note';

const manager = getHotkeyManager();
const keys: Record<HotkeyId, RegisterableHotkey | false> = HOTKEYS.keys;

/** The keys of a shortcut as they're printed on this keyboard, such as Shift and B. */
export const partsOf = (key: RegisterableHotkey) => formatForDisplay(key as 'A', { parts: true, useSymbols: false });
export const nameOf = (key: RegisterableHotkey | false) => (key ? partsOf(key).join(' + ') : '');

/** The buttons that do the same thing say so to a screen reader. */
const BUTTONS: Partial<Record<HotkeyId, string>> = {
	theme: 'theme-toggle button',
	sound: 'sound-toggle button',
	footer: '[data-footer-toggle]',
	halfScale: '[data-scale-button]',
};

/** While a picture is open, only its own keys and these three do something. The page is out of sight. */
const ANYWHERE: HotkeyId[] = ['theme', 'sound', 'help', 'pictureTags', 'pictureWalk', 'pictureMap', 'picturePlay'];
const fits = (id: HotkeyId) => ANYWHERE.includes(id) || !document.documentElement.hasAttribute('data-viewing');

const connected = new Set<HotkeyId>();
export const connect = () => {
	if (!HOTKEYS.on) return;
	for (const [id, { run, enabled }] of actions) {
		const key = keys[id];
		if (!key || connected.has(id)) continue;
		connected.add(id);
		// A held key counts once.
		manager.register(key, run, { enabled: () => fits(id) && enabled(), requireReset: true });
		for (const button of document.querySelectorAll(BUTTONS[id] ?? 'none')) button.setAttribute('aria-keyshortcuts', formatForAria(key as 'A') ?? '');
	}
};

// One Escape for everything, so two things never close at once. When nothing is open it's left alone.
manager.register('Escape', () => layers.find(({ isOpen }) => isOpen())?.close(), {
	enabled: () => layers.some(({ isOpen }) => isOpen()),
});

/* ---------- Switching them off ----------
   People who speak to their computer, or whose hands slip, need a way to turn single keys off. */
const read = () => {
	try {
		return localStorage.getItem('hotkeys') !== 'off';
	} catch {
		return true;
	}
};
export const areOn = () => !manager.scopes.state.characterKeysSuspended;
export const setOn = (on: boolean) => {
	manager.setSuspendCharacterKeys(!on);
	try {
		if (on) localStorage.removeItem('hotkeys');
		else localStorage.setItem('hotkeys', 'off');
	} catch {
		// Storage is blocked: it lasts for this page.
	}
};
manager.setSuspendCharacterKeys(!read());
addEventListener('storage', ({ key }) => key === 'hotkeys' && manager.setSuspendCharacterKeys(!read()));

/* ---------- The list of them ---------- */
if (HOTKEYS.on) {
	const show = () => import('./legend').then(({ toggle }) => toggle()).catch(() => tell('The list didn’t load. Try again.'));
	bind('help', show);
	document.documentElement.setAttribute('data-hotkeys', '');
	for (const link of document.querySelectorAll('a[href="#shortcuts"]')) {
		link.addEventListener('click', (e) => {
			e.preventDefault();
			show();
		});
	}
	// Hints for whoever opens the console.
	queueMicrotask(() => {
		const blue = keyName('blueSheet');
		const plotter = PLOTTER.on ? keyName('plotter') : '';
		const lines = [blue && `Every sheet has another side. ${blue}.`, plotter && `${blue ? 'And somebody' : 'Somebody'} to draw on it. ${plotter}.`];
		if (blue || plotter) console.info(`%c${lines.filter(Boolean).join(' ')}`, 'color:#fff;background:#0f2c82;padding:4px 8px');
	});
}
