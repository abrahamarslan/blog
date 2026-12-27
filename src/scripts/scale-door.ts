// The ways to see the page smaller: its shortcuts, and the 1:1 in the footer.
import { SCALE } from '../consts';
import { bind, layer } from './hotkeys';

if (SCALE.on) {
	let scale: typeof import('./scale') | undefined;
	const toggle = async (to: '1:1' | '1:2' | 'fit') => {
		try {
			(scale ??= await import('./scale')).toggle(to);
		} catch {
			// Offline before it was ever used: nothing happens, and it can be tried again.
		}
	};
	bind('halfScale', () => toggle('1:2'));
	bind('fitScale', () => toggle('fit'));
	layer({ order: 30, isOpen: () => scale?.isSmall() ?? false, close: () => scale?.toggle('1:1') });
	for (const button of document.querySelectorAll('[data-scale-button]')) {
		button.addEventListener('click', () => toggle(scale?.isSmall() ? '1:1' : '1:2'));
	}
}
