// Recipe tables: pointing at a step shows what it needs and why, and the parts can be ticked off.
// The table is already on the page and reads as finished without this.
import './framed';
import { RECIPES } from '../consts';

const read = (key: string): string[] => {
	try {
		return JSON.parse(localStorage.getItem(key) ?? '[]');
	} catch {
		return [];
	}
};
const keep = (key: string, names: string[]) => {
	try {
		if (names.length > 0) localStorage.setItem(key, JSON.stringify(names));
		else localStorage.removeItem(key);
	} catch {
		// Storage is blocked or full. The ticks last until the page closes.
	}
};

for (const recipe of document.querySelectorAll<HTMLElement>('.bp-recipe')) {
	const wide = recipe.querySelector<HTMLElement>(':scope > .wide')!;
	const scroll = wide.querySelector<HTMLElement>('.scroll')!;
	const act = (name: string) => recipe.querySelector<HTMLButtonElement>(`[data-act="${name}"]`)!;
	const title = recipe.querySelector('figcaption b')!.textContent!;

	/* ---------- Table or steps ---------- */
	const show = () => {
		const table = getComputedStyle(wide).display !== 'none';
		act('table').ariaPressed = String(table);
		act('steps').ariaPressed = String(!table);
		const slides = table && scroll.scrollWidth > scroll.clientWidth + 1;
		scroll.toggleAttribute('data-scrolled', slides && scroll.scrollLeft > 1);
		// Something that slides has to be reachable from the keyboard.
		if (slides) Object.assign(scroll, { tabIndex: 0, role: 'group', ariaLabel: `${title}, slides sideways` });
		else for (const name of ['tabindex', 'role', 'aria-label']) scroll.removeAttribute(name);
	};
	new ResizeObserver(show).observe(recipe);
	scroll.addEventListener('scroll', show, { passive: true });
	for (const look of ['table', 'steps']) {
		act(look).addEventListener('click', () => {
			recipe.dataset.look = look;
			show();
		});
	}

	/* ---------- What a step needs ---------- */
	const cells = [...recipe.querySelectorAll<HTMLElement>('tbody :is(th, td)')];
	const whys = [...recipe.querySelectorAll<HTMLElement>('.whys p')];
	const say = (step?: string) => {
		const found = step === undefined ? undefined : whys.find(({ dataset }) => dataset.why === step);
		// A step can go without a reason.
		for (const why of whys) why.classList.toggle('on', why === (found ?? whys[0]));
	};
	/** The rows a cell stands beside. */
	const rowsOf = ({ dataset: { row, from, to } }: HTMLElement) => [Number(row ?? from), Number(row ?? to)];
	const trace = (cell?: HTMLElement) => {
		recipe.toggleAttribute('data-tracing', cell !== undefined);
		if (!cell) {
			for (const one of cells) one.classList.remove('lit', 'near');
			say();
			return;
		}
		const [top, end] = rowsOf(cell);
		const step = cell.dataset.step;
		for (const one of cells) {
			const [from, to] = rowsOf(one);
			const inside = from >= top && to <= end;
			// From a step, everything before it. From a thing, everywhere it goes.
			const near = step === undefined ? one === cell || (from <= top && to >= end) : inside && (one.offsetLeft < cell.offsetLeft || one.tagName === 'TH');
			one.classList.toggle('lit', one === cell && step !== undefined);
			one.classList.toggle('near', near && one !== (step === undefined ? undefined : cell));
		}
		say(step);
	};
	/** A step that was pressed, or tabbed to, stays when the mouse goes. */
	let held: HTMLElement | undefined;
	const cellAt = (target: EventTarget | null) => (target as Element).closest<HTMLElement>('tbody :is(th, .step)') ?? undefined;
	wide.addEventListener('pointerover', (e) => {
		if (e.pointerType !== 'touch') trace(cellAt(e.target) ?? held);
	});
	wide.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && trace(held));
	wide.addEventListener('focusin', (e) => {
		if (!(e.target as Element).matches('.step button:focus-visible')) return;
		held = cellAt(e.target);
		trace(held);
	});
	wide.addEventListener('focusout', () => {
		held = undefined;
		trace();
	});
	wide.addEventListener('click', (e) => {
		const cell = cellAt(e.target);
		if (!cell?.dataset.step) return;
		held = held === cell && !(e.target as Element).matches('button:focus-visible') ? undefined : cell;
		// Safari doesn't focus a button when it's pressed.
		if (held) cell.querySelector('button')!.focus({ preventScroll: true });
		trace(held);
	});
	addEventListener('pointerdown', (e) => {
		if (!held || wide.contains(e.target as Node)) return;
		held = undefined;
		trace();
	});

	/* ---------- Ticking off ---------- */
	const tick = act('tick');
	if (!RECIPES.tick) {
		tick.remove();
		continue;
	}
	const key = `recipe:${location.pathname}#${recipe.id}`;
	// Kept by name, so that adding a line to the recipe doesn't move the ticks.
	const places = new Map<string, HTMLElement[]>();
	for (const place of recipe.querySelectorAll<HTMLElement>('[data-tick]')) {
		const own = places.get(place.dataset.tick!);
		if (own) own.push(place);
		else places.set(place.dataset.tick!, [place]);
	}
	const seen = new Map<string, number>();
	const items = [...places.values()].map((all) => {
		const words = all[0].textContent!.trim();
		const nth = (seen.get(words) ?? 0) + 1;
		seen.set(words, nth);
		return { name: nth > 1 ? `${words} (${nth})` : words, all };
	});
	let done = new Set(read(key).filter((name) => items.some((item) => item.name === name)));
	let ticking = false;
	const count = () => {
		tick.textContent = ticking ? `${done.size} of ${items.length}` : 'Tick off';
		tick.ariaLabel = ticking ? `Tick off: ${done.size} of ${items.length} done` : null;
	};
	const set = (name: string, on: boolean) => {
		if (on) done.add(name);
		else done.delete(name);
		for (const { name: its, all } of items) if (its === name) for (const place of all) place.querySelector('input')!.checked = on;
		keep(key, [...done]);
		count();
	};
	const turn = (on: boolean) => {
		ticking = on;
		recipe.toggleAttribute('data-ticking', on);
		tick.ariaPressed = String(on);
		if (!on) {
			// Turned off is done with, so next time starts from nothing.
			for (const box of recipe.querySelectorAll('input')) box.remove();
			done = new Set();
			keep(key, []);
		}
		if (on) {
			for (const { name, all } of items) {
				for (const place of all) {
					const box = document.createElement('input');
					box.type = 'checkbox';
					box.ariaLabel = name;
					box.checked = done.has(name);
					box.addEventListener('change', () => set(name, box.checked));
					place.prepend(box);
				}
			}
		}
		count();
	};
	tick.addEventListener('click', () => turn(!ticking));
	recipe.addEventListener('click', (e) => {
		const place = ticking && (e.target as Element).closest<HTMLElement>('[data-tick]');
		// Selecting words to copy isn't a press.
		if (place && !(e.target as Element).matches('input') && getSelection()?.isCollapsed) place.querySelector('input')!.click();
	});
	if (done.size > 0) turn(true);
}
