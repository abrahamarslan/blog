// Dragging a row sideways with a mouse, as on the bookshelf and the wall of images. Touch and trackpads
// already scroll. Let go while moving and it glides on, or lands where `land` says.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

interface Landing {
	/** Whether it can be dragged just now. */
	on?: () => boolean;
	/** Pixels a millisecond, and how many pixels in all. Both are less than 0 to the left. */
	land: (speed: number, by: number) => void;
}

/** Whether the mouse is on the letters themselves, and not the empty end of a line. */
const onWords = ({ target, clientX: x, clientY: y }: MouseEvent) => {
	const block = (target as Element).closest('p, cite, .place, .name, .at, time');
	if (!block) return false;
	const range = document.createRange();
	range.selectNodeContents(block);
	return [...range.getClientRects()].some((box) => x > box.left - 6 && x < box.right + 6 && y > box.top - 3 && y < box.bottom + 3);
};
const PRESSED = 'a, button, summary, input, .about';
/** From words, only a flick drags: this far, this soon. Anything slower is someone selecting them. */
const FLICK = { far: 80, soon: 170 };

export const draggable = (stage: HTMLElement, landing?: Landing) => {
	let gliding = 0;
	let landed = 0;
	let grab: { x: number; left: number; speed: number; time: number; last: number; moved: boolean; words: boolean; began: number; y: number } | undefined;

	stage.addEventListener('wheel', () => gliding++, { passive: true });
	stage.addEventListener('dragstart', (e) => e.preventDefault());
	stage.addEventListener('pointerdown', (e) => {
		if (e.pointerType !== 'mouse' || e.button !== 0 || stage.scrollWidth <= stage.clientWidth + 2 || landing?.on?.() === false) return;
		gliding++;
		grab = { x: e.clientX, left: stage.scrollLeft, speed: 0, time: e.timeStamp, last: e.clientX, moved: false, words: Boolean(landing) && onWords(e), began: e.timeStamp, y: e.clientY };
	});
	// Dragging the paper isn't selecting what's on it.
	if (landing) {
		stage.addEventListener('mousedown', (e) => {
			if (e.button !== 0 || !grab || grab.words || (e.target as Element).closest(PRESSED)) return;
			e.preventDefault();
			getSelection()?.removeAllRanges();
		});
		stage.addEventListener('scroll', () => landed && settle(), { passive: true });
	}
	/** It snaps again once it has stopped, because snapping would cut the slide short. */
	const settle = () => {
		clearTimeout(landed);
		landed = window.setTimeout(() => {
			landed = 0;
			stage.removeAttribute('data-landing');
		}, 150);
	};
	addEventListener('pointermove', (e) => {
		if (!grab) return;
		if (!(e.buttons & 1)) return drop(e);
		if (grab.words) {
			const [across, down] = [Math.abs(e.clientX - grab.x), Math.abs(e.clientY - grab.y)];
			if (e.timeStamp - grab.began > FLICK.soon || (down > 12 && down > across / 2)) return void (grab = undefined);
			if (across < FLICK.far) return;
			getSelection()?.removeAllRanges();
			// From here, so it doesn't jump.
			Object.assign(grab, { words: false, moved: true, x: e.clientX });
		}
		const by = e.clientX - grab.x;
		if (!grab.moved && Math.abs(by) < 6) return;
		grab.moved = true;
		stage.setAttribute('data-dragging', '');
		stage.scrollLeft = grab.left - by;
		const time = e.timeStamp - grab.time;
		if (time > 0) {
			grab.speed = (0.7 * (e.clientX - grab.last)) / time + 0.3 * grab.speed;
			grab.time = e.timeStamp;
			grab.last = e.clientX;
		}
	});
	const drop = (e: PointerEvent) => {
		const held = grab;
		grab = undefined;
		if (!held?.moved) return;
		setTimeout(() => stage.removeAttribute('data-dragging'));
		// Letting go of something you dragged isn't a click on it.
		const cancel = (click: Event) => {
			click.preventDefault();
			click.stopPropagation();
		};
		addEventListener('click', cancel, { capture: true, once: true });
		setTimeout(() => removeEventListener('click', cancel, { capture: true }), 80);
		let speed = e.timeStamp - held.time < 60 ? held.speed : 0;
		if (landing) {
			stage.setAttribute('data-landing', '');
			settle();
			landing.land(speed, e.clientX - held.x);
			return;
		}
		if (calm.matches) return;
		const mine = ++gliding;
		let last = performance.now();
		const glide = (now: number) => {
			if (mine !== gliding || Math.abs(speed) < 0.03) return;
			const time = Math.min(32, now - last);
			last = now;
			stage.scrollLeft -= speed * time;
			speed *= 0.95 ** (time / 16);
			requestAnimationFrame(glide);
		};
		requestAnimationFrame(glide);
	};
	addEventListener('pointerup', drop);
	addEventListener('pointercancel', drop);

	return {
		/** Something else is about to move it. */
		stop: () => void gliding++,
		get moved() {
			return Boolean(grab?.moved);
		},
	};
};
