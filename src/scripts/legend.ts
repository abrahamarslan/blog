// The list of shortcuts: the ? key, or Shortcuts in the footer.
import { HOTKEYS } from '../consts';
import { type HotkeyId, actions } from './hotkeys';
import { areOn, partsOf, setOn } from './hotkeys-engine';
import css from '../styles/legend.css?inline';
import { wear } from './wear';

wear(css);

const WHAT: Record<HotkeyId, string> = {
	halfScale: 'See the page at half size',
	fitScale: 'Fit the whole page on the screen',
	theme: 'Switch between light and dark',
	sound: 'Turn sound on or off',
	footer: 'Open or fold the footer',
	index: 'Open the index',
	searchBooks: 'Search the books',
	searchImages: 'Search the images',
	pictureTags: 'Show or hide the tags',
	pictureWalk: 'Walk through them',
	pictureMap: 'Open the large map',
	picturePlay: 'Play as a slideshow',
	help: 'Show this list',
	blueSheet: 'Turn the page into a blueprint',
	plotter: 'Open the plotter',
	wall: 'Go to the wall',
};
/** These have a list of their own, once a picture has been open. */
const PICTURE: HotkeyId[] = ['pictureTags', 'pictureWalk', 'pictureMap', 'picturePlay'];
/** Not listed until you've found them. */
const EGGS: Partial<Record<HotkeyId, string>> = { blueSheet: 'blue-sheet', plotter: 'plotter', wall: 'wall' };
const wasFound = (egg: string) => {
	try {
		return localStorage.getItem(egg) === 'found';
	} catch {
		return false;
	}
};

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', to?: Element) => {
	const el = document.createElement(tag);
	el.textContent = text;
	to?.append(el);
	return el;
};
const row = (list: Element, keys: string[], what: string) => {
	const line = make('div', '', list);
	const dt = make('dt', '', line);
	for (const key of keys) make('kbd', key, dt);
	make('dd', what, line);
};

let dialog: HTMLDialogElement | undefined;
const build = () => {
	dialog = make('dialog', '', document.body);
	dialog.className = 'legend';
	dialog.setAttribute('aria-labelledby', 'legend-title');
	const box = make('div', '', dialog);
	const head = make('header', '', box);
	make('h2', 'Shortcuts', head).id = 'legend-title';
	const close = make('button', 'Close', head);
	close.type = 'button';
	close.addEventListener('click', () => dialog!.close());

	const list = make('dl', '', box);
	let hidden = 0;
	for (const id of Object.keys(HOTKEYS.keys) as HotkeyId[]) {
		const key = HOTKEYS.keys[id];
		if (!key || !actions.has(id) || PICTURE.includes(id)) continue;
		const egg = EGGS[id];
		if (egg && !wasFound(egg)) hidden++;
		else row(list, partsOf(key), WHAT[id]);
	}
	if (actions.has('halfScale') || actions.has('fitScale')) {
		make('h3', 'While the page is small', box);
		const small = make('dl', '', box);
		row(small, ['↑', '↓'], 'Choose a section');
		row(small, ['Enter'], 'Open it');
		row(small, ['Esc'], 'Go back to where you were');
	}
	if (actions.has('pictureTags')) {
		make('h3', 'While a picture is open', box);
		const its = make('dl', '', box);
		row(its, ['←', '→'], 'Go to another one');
		row(its, ['+', '−', '0'], 'Closer, farther, all of it');
		for (const id of PICTURE) if (HOTKEYS.keys[id]) row(its, partsOf(HOTKEYS.keys[id]), WHAT[id]);
		row(its, ['Esc'], 'Close it');
	}
	if (document.querySelector('.bp-video')) {
		make('h3', 'While you’re on a video', box);
		const its = make('dl', '', box);
		row(its, ['Space'], 'Play or pause');
		row(its, ['←', '→'], 'Back or on 5 seconds');
		row(its, ['J', 'L'], 'Back or on 10 seconds');
		row(its, ['0', '9'], 'From the start to nearly the end');
		row(its, ['M'], 'Sound on or off');
		row(its, ['C'], 'Captions');
		row(its, ['F'], 'Full screen');
	}
	if (hidden > 0) make('p', `${hidden === 1 ? 'One more isn’t' : `${['Two', 'Three'][hidden - 2]} more aren’t`} on this list. You’ll have to find ${hidden === 1 ? 'it' : 'them'}.`, box);

	const label = make('label', '', box);
	const box_ = make('input', '', label);
	box_.type = 'checkbox';
	box_.checked = areOn();
	box_.addEventListener('change', () => setOn(box_.checked));
	const words = make('span', '', label);
	make('b', 'Use shortcuts', words);
	make('small', 'If you turn them off, this list stays in the footer.', words);

	// A click beside it closes it. Everything inside is in the box.
	dialog.addEventListener('click', (e) => e.target === dialog && dialog!.close());
	// Built again each time, because what you've found changes.
	dialog.addEventListener('close', () => {
		dialog?.remove();
		dialog = undefined;
	});
};
export const toggle = () => {
	if (dialog) return dialog.close();
	build();
	dialog!.showModal();
};
