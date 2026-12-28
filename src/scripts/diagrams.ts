// Diagrams: the drawing or a list of it, and pointing at a box shows what it's connected to.
// The drawing is already on the page and reads as finished without this.
import { DIAGRAMS } from '../consts';
import { look, slides } from './framed';

for (const diagram of document.querySelectorAll<HTMLElement>('.bp-diagram')) {
	const scroll = diagram.querySelector<HTMLElement>('.scroll')!;
	look(diagram, ['diagram', 'list'], () => slides(scroll, diagram.querySelector('figcaption b')!.textContent!));
	if (!DIAGRAMS.trace) continue;

	const boxes = [...diagram.querySelectorAll<SVGGElement>('[data-box]')];
	const joins = [...diagram.querySelectorAll<SVGGElement>('[data-from]')];
	if (joins.length === 0) continue;
	/** True when a box is another one, or is somewhere inside it. */
	const within = (id: string, box: string) => id === box || id.startsWith(`${box}.`);
	const trace = (part?: SVGGElement) => {
		diagram.toggleAttribute('data-tracing', part !== undefined);
		const { box, from, to } = part?.dataset ?? {};
		const near = new Set<string>();
		for (const join of joins) {
			const ends = [join.dataset.from!, join.dataset.to!];
			const lit = box === undefined ? ends[0] === from && ends[1] === to && part !== undefined : ends.some((end) => within(end, box));
			join.classList.toggle('lit', lit);
			if (lit) for (const end of ends) near.add(end);
		}
		for (const one of boxes) {
			const id = one.dataset.box!;
			one.classList.toggle('lit', id === box);
			// The box around one that's near stays too.
			one.classList.toggle('near', (box !== undefined && within(id, box)) || [...near].some((end) => within(end, id)));
		}
	};
	const partAt = (target: EventTarget | null) => (target as Element).closest<SVGGElement>('[data-box], [data-from]') ?? undefined;
	/** One that was pressed stays when the mouse goes. */
	let held: SVGGElement | undefined;
	scroll.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && trace(partAt(e.target) ?? held));
	scroll.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && trace(held));
	scroll.addEventListener('click', (e) => {
		const part = partAt(e.target);
		held = part === held ? undefined : part;
		trace(held);
	});
	addEventListener('pointerdown', (e) => {
		if (!held || scroll.contains(e.target as Node)) return;
		held = undefined;
		trace();
	});
}
