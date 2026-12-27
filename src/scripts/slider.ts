// Rows that slide sideways: fade the side that has more, and let a mouse move along.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const slide = (track: HTMLElement, left: number) => track.scrollTo({ left, behavior: still.matches ? 'instant' : 'smooth' });

for (const slider of document.querySelectorAll('.bp-slider')) {
	const track = slider.querySelector<HTMLElement>('.track')!;
	const update = () => {
		const end = track.scrollWidth - track.clientWidth;
		slider.toggleAttribute('data-back', track.scrollLeft > 2);
		slider.toggleAttribute('data-on', track.scrollLeft < end - 2);
	};
	track.addEventListener('scroll', update, { passive: true });
	const watch = new ResizeObserver(update);
	watch.observe(track);
	// The contents change width when the fonts arrive.
	for (const child of track.children) watch.observe(child);

	const page = () => track.clientWidth * 0.7;
	slider.querySelector('.back')!.addEventListener('click', () => slide(track, track.scrollLeft - page()));
	slider.querySelector('.on')!.addEventListener('click', () => slide(track, track.scrollLeft + page()));
	// Choosing one, or tabbing to it, brings it to the middle, so its neighbors can be reached.
	const center = ({ target, type }: Event) => {
		const chosen = (target as Element).closest('button');
		if (!chosen || (type === 'focusin' && !chosen.matches(':focus-visible'))) return;
		const its = chosen.getBoundingClientRect();
		const all = track.getBoundingClientRect();
		slide(track, track.scrollLeft + its.left + its.width / 2 - all.left - all.width / 2);
	};
	track.addEventListener('click', center);
	track.addEventListener('focusin', center);
}
