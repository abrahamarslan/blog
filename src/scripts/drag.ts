// Dragging a row sideways with a mouse, as on the bookshelf and the wall of images. Touch and trackpads
// already scroll. Let go while moving and it glides on.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export const draggable = (stage: HTMLElement) => {
	let gliding = 0;
	let grab: { x: number; left: number; speed: number; time: number; last: number; moved: boolean } | undefined;

	stage.addEventListener('wheel', () => gliding++, { passive: true });
	stage.addEventListener('dragstart', (e) => e.preventDefault());
	stage.addEventListener('pointerdown', (e) => {
		if (e.pointerType !== 'mouse' || e.button !== 0 || stage.scrollWidth <= stage.clientWidth + 2) return;
		gliding++;
		grab = { x: e.clientX, left: stage.scrollLeft, speed: 0, time: e.timeStamp, last: e.clientX, moved: false };
	});
	addEventListener('pointermove', (e) => {
		if (!grab) return;
		if (!(e.buttons & 1)) return drop(e);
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
