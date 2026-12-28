// Copying, and saying whether it worked. Shared by everything with a Copy button.
import { front } from './note';

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
	const el = document.createElement(tag);
	el.className = className;
	el.textContent = text;
	return el;
};

// One quiet line for screen readers, which don't notice a button's word changing.
const status = make('p', 'sr-only');
status.setAttribute('role', 'status');
document.body.append(status);

/** Tells sound.ts, which may answer it. */
const copied = () => document.dispatchEvent(new Event('copied'));

export const copy = async (text: string) => {
	try {
		await navigator.clipboard.writeText(text);
		copied();
		return true;
	} catch {
		// Some apps' built-in browsers have no clipboard access. The old way still works in most.
		const selection = getSelection();
		const kept = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : undefined;
		const area = make('textarea', 'sr-only');
		area.value = text;
		area.readOnly = true;
		front().append(area);
		area.select();
		const done = document.execCommand('copy');
		area.remove();
		if (done) copied();
		if (kept) {
			selection?.removeAllRanges();
			selection?.addRange(kept);
		}
		return done;
	}
};

/** For screen readers, when nothing on the page has words to change. */
export const announce = (text: string) => {
	if (status.parentElement !== front()) front().append(status);
	status.textContent = text;
};

const timers = new WeakMap<HTMLElement, number>();
/** Says so on the button itself, for a moment. */
export const report = (button: HTMLElement, done: boolean) => {
	button.dataset.label ??= button.textContent!;
	// The same width throughout, so the buttons beside it stay under the pointer.
	button.style.minWidth = `${button.getBoundingClientRect().width}px`;
	button.textContent = done ? 'Copied' : 'Blocked';
	button.toggleAttribute('data-done', done);
	announce(done ? `${button.dataset.label}: done` : 'Your browser blocked copying');
	clearTimeout(timers.get(button));
	timers.set(
		button,
		window.setTimeout(() => {
			button.textContent = button.dataset.label!;
			button.style.minWidth = '';
			button.removeAttribute('data-done');
			status.textContent = '';
		}, 1600),
	);
};
