// Which sound answers what. SOUND and SOUNDS in consts.ts decide; the sounds are in sounds.ts.
import { SOUND, SOUNDS, type SoundName } from '../consts';

type Moment = keyof typeof SOUNDS;

const read = () => {
	if (!SOUND.button) return false;
	try {
		const kept = localStorage.getItem('sound');
		return kept ? kept === 'on' : SOUND.startsOn;
	} catch {
		return SOUND.startsOn;
	}
};
let on = read();
let made: Promise<typeof import('./sounds')> | undefined;
let ready: typeof import('./sounds') | undefined;
const fetchSounds = () =>
	(made ??= import('./sounds').then(
		(sounds) => (ready = sounds),
		(error) => {
			// Offline, perhaps. The next one tries again.
			made = undefined;
			throw error;
		},
	));
if (on) fetchSounds().catch(() => {});

export const isSoundOn = () => on;

let last = { name: '', time: -Infinity };
/** Plays the sound for a moment, if there is one and sound is on. `more` is how tall a book is, from 0 to 1. */
export const play = async (moment: Moment, more?: number) => {
	const name = SOUNDS[moment] as SoundName | false;
	if (!on || !name) return;
	// A fast hand makes a run of taps, not a blur.
	const time = performance.now();
	if (name === last.name && time - last.time < 45) return;
	last = { name, time };
	try {
		const { recipes, wake } = await fetchSounds();
		// Too late to be an answer: better silent.
		if ((await wake()) && performance.now() - time < 400 && on) recipes[name](more);
	} catch {
		// No sound is never a reason for something else to stop working.
	}
};
export const setSound = (next: boolean) => {
	on = next;
	try {
		if (next === SOUND.startsOn) localStorage.removeItem('sound');
		else localStorage.setItem('sound', next ? 'on' : 'off');
	} catch {
		// Storage is blocked: it lasts for this page.
	}
	if (on) play('copied');
	else ready?.sleep();
	document.dispatchEvent(new Event('soundchange'));
};
/** The plotter's motor and pen, which follow the drawing instead of answering a click. */
export const machine = {
	hum: (speed?: number) => (speed === undefined || on) && ready?.hum(speed),
	nib: (down: boolean) => on && ready?.nib(down),
	/** Without this, a drawing that starts by itself after a rest would be silent. */
	wake: () => on && fetchSounds().then(({ wake }) => wake()).catch(() => {}),
};

/** The first time somebody finds an easter egg. */
export const found = (egg: string) => {
	try {
		if (localStorage.getItem(egg) === 'found') return;
		localStorage.setItem(egg, 'found');
	} catch {
		return;
	}
	// After the sound of the thing itself.
	setTimeout(() => play('eggFound'), 380);
};

/* ---------- What the page already says about itself ----------
   These all follow from the markup, so the parts don't each need to know about sound. The click has
   done its work by the time it gets here. */
if (SOUND.button) {
	document.addEventListener('copied', () => play('copied'));
	document.addEventListener('cardturned', () => play('pageTurned'));
	document.addEventListener('click', ({ target }) => {
		const hit = (target as Element).closest?.<HTMLElement>('a, button');
		if (!hit) return;
		if (hit.matches('a[download], [data-saves]')) play('downloaded');
		else if (hit.matches('[data-to-look]')) play('pageTurned');
		else if (hit.matches('[aria-pressed]:not([data-sound]), [role="tab"], .bp-nav ol a')) play('chosen');
		else if (hit.matches('.bp-ref, .bp-stages button, .bp-nav > button') && hit.ariaExpanded) {
			play(hit.ariaExpanded === 'true' ? 'noteOpened' : 'noteClosed');
		}
	});
	document.addEventListener('change', ({ target }) => (target as Element).matches('input[type="checkbox"], select') && play('chosen'));
	// A slider with fine steps would hum, so it ticks 20 times from end to end.
	let step = NaN;
	document.addEventListener('input', ({ target }) => {
		if (!(target instanceof HTMLInputElement) || target.type !== 'range') return;
		const now = Math.round(((target.valueAsNumber - Number(target.min)) / (Number(target.max || 100) - Number(target.min))) * 20);
		if (now !== step && !Number.isNaN(step)) play('slid');
		step = now;
	});
	// Clicking is what opens one. An opened page or a search for words on it can too, and stays quiet.
	document.addEventListener(
		'toggle',
		({ target }) => {
			if (!(target instanceof HTMLDetailsElement) || !target.contains(document.activeElement)) return;
			play(target.open ? 'noteOpened' : 'noteClosed');
		},
		true,
	);
	// The Back button can bring back a page from before it was switched.
	const catchUp = () => {
		if (on === read()) return;
		on = read();
		document.dispatchEvent(new Event('soundchange'));
	};
	addEventListener('pageshow', (e) => e.persisted && catchUp());
	document.addEventListener('prerenderingchange', catchUp);
	// Other tabs follow.
	addEventListener('storage', ({ key }) => {
		if (key !== 'sound') return;
		on = read();
		if (!on) ready?.sleep();
		document.dispatchEvent(new Event('soundchange'));
	});
}
