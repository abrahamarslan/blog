// Going along a row of sheets that slides sideways, with its ruler and its arrows. The browser does the
// sliding, so a finger, a trackpad, a mouse and the buttons all move the same thing, and everything here
// follows from how far it has slid.
import { draggable } from './drag';

const still = matchMedia('(prefers-reduced-motion: reduce)');

interface Row {
	/** What slides. */
	stage: HTMLElement;
	/** The .bp-along under it. */
	bar: HTMLElement;
	/** Where it stops, in pixels from the start. */
	stops: () => number[];
	/** Whether it's a row just now, or something else, such as a list. */
	on?: () => boolean;
	/** Whether a mouse can drag it just now. */
	drags?: () => boolean;
	/** What a screen reader calls one of them. */
	called?: (i: number) => string;
	turned?: (now: number) => void;
}

export function along({ stage, bar, stops, on: works = () => true, drags = () => true, called, turned }: Row) {
	const scale = bar.querySelector<HTMLElement>('.scale')!;
	const line = scale.querySelector<HTMLElement>('span')!;
	const marker = line.querySelector<HTMLElement>('b')!;
	const count = bar.querySelector<HTMLElement>('.count')!;
	const [back, on] = ['.back', '.on'].map((name) => bar.querySelector<HTMLButtonElement>(name)!);
	const places = [...line.querySelectorAll('i')].map((mark) => Number(mark.style.getPropertyValue('--at')));
	const last = places.length - 1;

	let now = -1;
	/** Where it's heading, so three quick presses go three along. */
	let goal = 0;
	let settled = 0;
	/** 1.5 is halfway from the second to the third. */
	const far = () => {
		const at = stops();
		const next = at.findIndex((stop) => stop > stage.scrollLeft);
		if (next === 0) return 0;
		return next < 0 ? last : next - 1 + (stage.scrollLeft - at[next - 1]) / (at[next] - at[next - 1]);
	};
	const update = () => {
		if (!works() || stage.clientWidth === 0) return;
		const at = far();
		const before = Math.floor(at);
		marker.style.setProperty('--at', String(places[before] + (places[Math.min(last, before + 1)] - places[before]) * (at - before)));
		const top = Math.round(at);
		if (top === now) return;
		if (now >= 0) document.dispatchEvent(new Event('cardturned'));
		now = top;
		count.textContent = `${now + 1} of ${last + 1}`;
		scale.ariaValueNow = String(now + 1);
		scale.ariaValueText = [count.textContent, called?.(now)].filter(Boolean).join(', ');
		back.ariaDisabled = String(now === 0);
		on.ariaDisabled = String(now === last);
		turned?.(now);
	};
	stage.addEventListener(
		'scroll',
		() => {
			update();
			clearTimeout(settled);
			settled = window.setTimeout(() => (goal = now), 120);
		},
		{ passive: true },
	);
	const go = (to: number, slowly: boolean) => {
		goal = Math.min(last, Math.max(0, to));
		stage.scrollTo({ left: stops()[goal], behavior: slowly && !still.matches ? 'smooth' : 'instant' });
		// The scroll event comes later, and something else could ask where it is before that.
		if (!slowly || still.matches) update();
	};
	new ResizeObserver(() => {
		// The same one stays in front when the phone turns.
		if (works() && now >= 0) stage.scrollTo({ left: stops()[now], behavior: 'instant' });
		update();
	}).observe(stage);

	// A flick goes to the next one, and so does a fifth of the way. Less than that slides back.
	draggable(stage, {
		on: () => works() && drags(),
		land: (speed, by) => {
			const at = far();
			const way = Math.abs(speed) >= 0.3 ? speed : Math.abs(by) > stage.clientWidth / 5 ? by : 0;
			go(way === 0 ? Math.round(at) : way < 0 ? Math.ceil(at) : Math.floor(at), true);
		},
	});

	// `detail` is 0 for a keyboard press, which doesn't wait for anything to slide.
	back.addEventListener('click', ({ detail }) => go(goal - 1, detail > 0));
	on.addEventListener('click', ({ detail }) => go(goal + 1, detail > 0));

	/* ---------- The ruler ---------- */
	const nearest = (x: number) => {
		const box = line.getBoundingClientRect();
		const at = ((x - box.left) / box.width) * 100;
		return places.reduce((best, place, i) => (Math.abs(place - at) < Math.abs(places[best] - at) ? i : best), 0);
	};
	let held = false;
	scale.addEventListener('pointerdown', (e) => {
		if (e.button !== 0) return;
		held = true;
		scale.setPointerCapture(e.pointerId);
		const to = nearest(e.clientX);
		if (to !== now) go(to, true);
	});
	scale.addEventListener('pointermove', (e) => {
		if (!held) return;
		const to = nearest(e.clientX);
		if (to !== goal) go(to, false);
	});
	for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) scale.addEventListener(end, () => (held = false));
	scale.addEventListener('keydown', (e) => {
		const to = { ArrowRight: goal + 1, ArrowUp: goal + 1, ArrowLeft: goal - 1, ArrowDown: goal - 1, Home: 0, End: last }[e.key];
		if (to === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
		e.preventDefault();
		go(to, false);
	});

	update();
	return {
		go,
		update,
		get now() {
			return now;
		},
	};
}
