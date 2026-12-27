// The parts of a picture's details that do something: the globe, the time of day, and the colors.
// The picture's own page and the viewer both use it.
import { type Picture, journey } from '../lib/picture';
import { clock, describeLight, isUp, placeSun, sunOf } from '../lib/sun';
import { copy } from './copy';
import { tell } from './note';

export interface Hooks {
	/** Another picture was chosen on the globe. */
	go: (slug: string) => void;
	/** The large map was asked for, or closed. */
	full: (on: boolean) => void;
	/** A color to pick out in the picture, or nothing. */
	color?: (hex: string) => void;
}

let globe: Promise<typeof import('./globe')> | undefined;
/** The map is as large as a photo, so it waits until somebody can see it. */
export const loadGlobe = () =>
	(globe ??= import('./globe').catch((error) => {
		globe = undefined;
		throw error;
	}));

export const showGlobe = async (picture: Picture, all: Picture[], hooks: Hooks, into: HTMLElement) => {
	const loaded = await loadGlobe();
	if (!into.isConnected) return;
	if (!loaded.isFull()) into.append(loaded.el);
	loaded.show(picture, { all, ...journey(picture, all), pick: hooks.go, full: hooks.full });
};

const lightOf = (box: HTMLElement, picture: Picture) => {
	const moment = picture.moment!;
	const words = box.querySelector('p')!;
	const sun = box.querySelector<SVGElement>('.sun')!;
	const label = document.createElement('label');
	label.innerHTML = `<span class="sr-only">Time of day</span><input type="range" min="0" max="1435" step="5"><button type="button" hidden>Back to ${clock(moment.minute)}</button>`;
	const range = label.querySelector('input')!;
	const back = label.querySelector('button')!;
	const set = (minute: number) => {
		const { title, text } = describeLight(moment, minute);
		words.innerHTML = `<b>${title}</b><span>${text}</span>`;
		const at = sunOf(moment, minute);
		sun.setAttribute('transform', `translate(${placeSun(at).join(' ')})`);
		sun.toggleAttribute('data-down', !isUp(at));
		range.setAttribute('aria-valuetext', `${title}. ${text}`);
		back.hidden = minute === moment.minute;
	};
	range.value = String(moment.minute);
	range.addEventListener('input', () => {
		const minute = range.valueAsNumber;
		set(Math.abs(minute - moment.minute) < 5 ? moment.minute : minute);
	});
	back.addEventListener('click', (e) => {
		e.preventDefault();
		range.value = String(moment.minute);
		set(moment.minute);
		range.focus();
	});
	set(moment.minute);
	box.append(label);
};

/** Returns a function that stops what's still waiting. */
export const bringToLife = (about: HTMLElement, picture: Picture, all: Picture[], hooks: Hooks) => {
	const light = about.querySelector<HTMLElement>('.light');
	if (light && picture.moment) lightOf(light, picture);

	for (const button of about.querySelectorAll<HTMLElement>('[data-hex]')) {
		const hex = button.dataset.hex!;
		button.addEventListener('click', async () => {
			const chosen = button.ariaPressed === 'true';
			for (const other of about.querySelectorAll('[data-hex]')) other.ariaPressed = 'false';
			button.ariaPressed = String(!chosen);
			hooks.color?.(chosen ? '' : hex);
			if (!chosen) tell((await copy(hex)) ? `Copied ${hex}` : 'Your browser blocked copying');
		});
	}

	const place = about.querySelector<HTMLElement>('.globe-place');
	if (!place) return () => {};
	const watch = new IntersectionObserver(
		(entries) => {
			if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
			watch.disconnect();
			showGlobe(picture, all, hooks, place).catch(() => (place.hidden = true));
		},
		{ rootMargin: '200px' },
	);
	watch.observe(place);
	return () => watch.disconnect();
};
