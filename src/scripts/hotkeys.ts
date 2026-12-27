// Every shortcut goes through here. A part of the site says what it does with bind(), HOTKEYS in
// consts.ts says which key that is, and hotkeys-engine.ts, with TanStack Hotkeys in it, listens.
import { HOTKEYS } from '../consts';

export type HotkeyId = keyof typeof HOTKEYS.keys;
export interface Action {
	run: () => void;
	/** Whether it does anything right now. */
	enabled: () => boolean;
}
export interface Layer {
	/** Escape closes the highest open one first. */
	order: number;
	isOpen: () => boolean;
	close: () => void;
}

export const actions = new Map<HotkeyId, Action>();
export const layers: Layer[] = [];
let engine: typeof import('./hotkeys-engine') | undefined;

export const bind = (id: HotkeyId, run: () => void, enabled = () => true) => {
	actions.set(id, { run, enabled });
	engine?.connect();
};
/** Something Escape closes. One press closes one of them. */
export const layer = (part: Layer) => {
	layers.push(part);
	layers.sort((a, b) => b.order - a.order);
};
/** "Shift + B", as this keyboard has it, or nothing if there's no such shortcut. */
export const keyName = (id: HotkeyId) => (actions.has(id) && engine?.nameOf(HOTKEYS.keys[id])) || '';

/* It comes once the page is ready. A phone has no keys to press, so there it waits for one. */
const load = () => {
	removeEventListener('keydown', load);
	import('./hotkeys-engine').then(
		(loaded) => {
			engine = loaded;
			engine.connect();
		},
		// Offline, perhaps. The next key tries again.
		() => addEventListener('keydown', load, { once: true }),
	);
};
if (matchMedia('(any-hover: hover)').matches) {
	// Safari has no requestIdleCallback.
	if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 1500 });
	else setTimeout(load, 200);
} else addEventListener('keydown', load, { once: true });
