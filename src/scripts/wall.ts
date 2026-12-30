// The wall on /wall/: what's pinned to it, sending a drawing, and the owner's desk. The drawings are kept
// by the Worker in wall/.
import Check from 'lucide-static/icons/check.svg?raw';
import Star from 'lucide-static/icons/star.svg?raw';
import { AUTHOR, WALL } from '../consts';
import { type Drawing, cleanDrawing, cleanText, MOST } from '../lib/doodle';
import { Sheet, calm, onResize, toPicture } from './ink';
import { tell } from './note';
import { drawing, hold, load, nextSheet, passes, say } from './pad';
import { found, play } from './sound';

interface Pinned {
	id: number;
	name: string;
	words: string;
	sent: string;
	up: boolean;
	stars: number;
	drawing: Drawing;
}
/** The Worker on this computer while the site is being worked on: `npm run wall:dev`. */
const API = import.meta.env.DEV ? 'http://localhost:8787' : WALL.api;
const root = document.querySelector<HTMLElement>('.bp-doodles')!;
const list = root.querySelector<HTMLElement>('.pinned')!;
const state = root.querySelector<HTMLElement>('.state')!;
const more = root.querySelector<HTMLButtonElement>('.more')!;
const form = root.querySelector<HTMLFormElement>('.bp-mat form');
const desk = root.querySelector<HTMLFormElement>('.desk')!;
const dialog = root.querySelector<HTMLDialogElement>('dialog')!;

/* ---------- What this browser remembers ---------- */
const recall = <T>(key: string, otherwise: T): T => {
	try {
		return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? otherwise;
	} catch {
		return otherwise;
	}
};
const keep = (key: string, value: unknown) => {
	try {
		if (value === undefined) localStorage.removeItem(key);
		else localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Storage is blocked: it lasts as long as the page.
	}
};
/** The drawings sent from here, with the key that takes each one down. */
let mine = recall<{ id: number; key: string }[]>('wall-mine', []);
let starred = recall<number[]>('wall-stars', []);
let owner = recall('wall-owner', '');
const who = () => {
	const id = recall('wall-who', '') || crypto.randomUUID();
	keep('wall-who', id);
	return id;
};
const keyTo = (id: number) => owner || mine.find((one) => one.id === id)?.key;

/* ---------- Asking the Worker ---------- */
class Refused extends Error {
	status: number;
	constructor(status: number, words: string) {
		super(words);
		this.status = status;
	}
}
const ask = async <T>(method: string, path: string, { body, key }: { body?: object; key?: string } = {}): Promise<T> => {
	let response: Response;
	try {
		response = await fetch(API + path, {
			method,
			headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { Authorization: `Bearer ${key}` }) },
			body: body && JSON.stringify(body),
			signal: AbortSignal.timeout(20000),
		});
	} catch {
		throw new Refused(0, 'That didn’t go through. Check your connection and try again.');
	}
	const answer = await response.json().catch(() => ({}));
	if (!response.ok) throw new Refused(response.status, answer.error ?? 'That didn’t work, and it’s on my end. Please try again shortly.');
	return answer;
};
const wrong = (error: unknown) => (error instanceof Refused ? error.message : 'Something went wrong. Please try again.');

/* ---------- One card ---------- */
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
	const el = document.createElement(tag);
	if (className) el.className = className;
	el.textContent = text;
	return el;
};
const day = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
const nameOf = ({ name }: Pinned) => name || 'Somebody';
const cards = new Map<number, { item: HTMLLIElement; sheet: Sheet; pinned: Pinned }>();
let playing: Sheet | undefined;

const showStars = (button: HTMLButtonElement, one: Pinned) => {
	const on = starred.includes(one.id);
	button.setAttribute('aria-pressed', String(on));
	button.ariaLabel = `Star the drawing by ${nameOf(one)}. It has ${one.stars}.`;
	button.querySelector('span')!.textContent = String(one.stars);
};
const card = (one: Pinned) => {
	const item = make('li');
	item.dataset.id = String(one.id);
	// The same tilt every time, so nothing shifts between visits.
	item.style.setProperty('--tilt', `${[-1.3, 0.9, -0.6, 1.4, -1][one.id % 5]}deg`);
	const open = make('button', 'open');
	open.type = 'button';
	open.ariaLabel = `Open the drawing by ${nameOf(one)}`;
	const paper = make('span', 'paper');
	const bar = make('i', 'bar');
	open.append(paper);
	const foot = make('div', 'foot');
	const words = make('div');
	words.append(make('b', '', nameOf(one)));
	if (one.words) words.append(make('p', '', one.words));
	if (!one.up) words.append(make('small', '', owner ? 'Waiting for you' : `Up once ${AUTHOR.split(' ')[0]} has seen it`));
	foot.append(words);
	if (one.up) {
		const star = make('button', 'star');
		star.type = 'button';
		star.innerHTML = `${Star}<span></span>`;
		showStars(star, one);
		star.addEventListener('click', () => toggleStar(one, star));
		foot.append(star);
	}
	item.append(open, foot);
	const sheet = new Sheet(paper, one.drawing);
	paper.append(bar);
	const at = (part: number) => {
		bar.style.scale = `${part < 1 ? part : 0} 1`;
	};
	let timer = 0;
	open.addEventListener('pointerenter', (e) => {
		if (e.pointerType !== 'mouse' || calm.matches) return;
		timer = window.setTimeout(() => {
			if (playing !== sheet && playing?.playing) playing.render();
			playing = sheet;
			sheet.play(at);
		}, 160);
	});
	open.addEventListener('pointerleave', () => clearTimeout(timer));
	open.addEventListener('click', () => {
		clearTimeout(timer);
		show(one);
	});
	return { item, sheet, pinned: one };
};
const put = (one: Pinned, first = false) => {
	if (cards.has(one.id)) return;
	// The Worker has checked it, but a page shouldn't break if something else ever answers.
	const drawing = cleanDrawing(one.drawing);
	if (!drawing) return;
	const made = card({ ...one, drawing });
	cards.set(one.id, made);
	if (first) list.prepend(made.item);
	else list.append(made.item);
	sizes.observe(made.item);
	describe();
	return made;
};
const take = (id: number) => {
	const made = cards.get(id);
	if (!made) return;
	made.sheet.drop();
	sizes.unobserve(made.item);
	made.item.remove();
	cards.delete(id);
	describe();
};
// Each is drawn once it has a size, and again when that changes.
const sizes = new ResizeObserver((entries) => requestAnimationFrame(() => {
	for (const { target } of entries) {
		const made = cards.get(Number((target as HTMLElement).dataset.id));
		const width = String((target as HTMLElement).offsetWidth);
		if (!made || made.item.dataset.width === width) continue;
		made.item.dataset.width = width;
		made.sheet.resize();
	}
}));
const describe = (words = cards.size ? '' : 'Nothing is pinned here yet. Yours would be the first.') => {
	state.hidden = !words;
	state.querySelector('p')!.textContent = words;
	state.querySelector('button')!.hidden = true;
};

const toggleStar = async (one: Pinned, button: HTMLButtonElement) => {
	if (button.ariaBusy === 'true') return;
	button.ariaBusy = 'true';
	const on = !starred.includes(one.id);
	const set = (yes: boolean, stars: number) => {
		starred = yes ? [...starred, one.id] : starred.filter((id) => id !== one.id);
		one.stars = stars;
		showStars(button, one);
	};
	const before = one.stars;
	// It answers at once, and goes back if it didn't work.
	set(on, Math.max(0, before + (on ? 1 : -1)));
	try {
		const { stars } = await ask<{ stars: number }>(on ? 'PUT' : 'DELETE', `/sheets/${one.id}/star?who=${who()}`);
		one.stars = stars;
		showStars(button, one);
		keep('wall-stars', starred);
	} catch (error) {
		set(!on, before);
		tell(wrong(error));
	}
	button.ariaBusy = null;
};

/* ---------- One of them, large ---------- */
let shown: { one: Pinned; sheet: Sheet } | undefined;
const large = dialog.querySelector<HTMLElement>('.paper')!;
const button = (name: string) => dialog.querySelector<HTMLButtonElement>(`[data-one='${name}']`)!;
const REMOVE = button('remove').textContent!;
const show = (one: Pinned) => {
	shown?.sheet.drop();
	large.replaceChildren();
	dialog.querySelector('h2')!.textContent = nameOf(one);
	const words = dialog.querySelector<HTMLElement>('.words')!;
	words.textContent = one.words;
	words.hidden = !one.words;
	dialog.querySelector('time')!.dateTime = one.sent;
	dialog.querySelector('time')!.textContent = day.format(new Date(one.sent));
	button('up').hidden = !owner || one.up;
	button('remove').hidden = !keyTo(one.id);
	button('remove').textContent = REMOVE;
	button('again').hidden = calm.matches;
	button('over').hidden = !form;
	large.style.setProperty('--ratio', String(1000 / one.drawing.h));
	if (!dialog.open) dialog.showModal();
	const sheet = new Sheet(large, one.drawing);
	shown = { one, sheet };
	sheet.resize();
	sheet.play();
	play('pictureOpened');
};
dialog.addEventListener('close', () => {
	shown?.sheet.drop();
	const id = shown?.one.id;
	shown = undefined;
	play('pictureClosed');
	if (id) cards.get(id)?.item.querySelector<HTMLElement>('.open')!.focus({ preventScroll: true });
});
onResize(large, () => {
	if (shown && !shown.sheet.playing) shown.sheet.resize();
});
dialog.addEventListener('click', async ({ target }) => {
	if (target === dialog) return dialog.close();
	const pressed = (target as Element).closest<HTMLButtonElement>('[data-one]');
	if (!pressed || !shown) return;
	const { one, sheet } = shown;
	const what = pressed.dataset.one;
	if (what === 'close') dialog.close();
	if (what === 'again') sheet.play();
	if (what === 'over') {
		dialog.close();
		load(one.drawing);
	}
	if (what === 'save') {
		const { name, words } = one;
		const link = make('a');
		toPicture(one.drawing, 2000, `techblueprint.org/wall  ${name || words}`).toBlob((blob) => {
			if (!blob) return;
			link.href = URL.createObjectURL(blob);
			link.download = `wall-${one.id}.png`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 10000);
		});
	}
	if (what === 'up' || what === 'remove') {
		if (what === 'remove' && pressed.textContent === REMOVE) {
			pressed.textContent = 'Press again to remove it';
			return;
		}
		pressed.disabled = true;
		try {
			await ask(what === 'up' ? 'PUT' : 'DELETE', `/sheets/${one.id}${what === 'up' ? '/up' : ''}`, { key: keyTo(one.id) });
			const neighbor = cards.get(one.id)?.item.nextElementSibling ?? list.firstElementChild;
			dialog.close();
			take(one.id);
			if (what === 'up') {
				play('pinned');
				put({ ...one, up: true }, true);
			} else forget(one.id);
			tell(what === 'up' ? 'It’s up.' : 'It’s gone, here and from the wall.');
			neighbor?.querySelector<HTMLElement>('.open')?.focus({ preventScroll: true });
		} catch (error) {
			// Somebody else already took it down.
			if (error instanceof Refused && error.status === 404) {
				dialog.close();
				take(one.id);
				forget(one.id);
			}
			tell(wrong(error));
		}
		pressed.disabled = false;
	}
});
const forget = (id: number) => {
	mine = mine.filter((one) => one.id !== id);
	keep('wall-mine', mine.length ? mine : undefined);
};

/* ---------- Bringing them in ---------- */
let next: number | null = null;
const page = async (before?: number) => {
	const answer = await ask<{ sheets: Pinned[]; next: number | null }>('GET', `/sheets${before ? `?before=${before}` : ''}`);
	next = answer.next;
	return answer.sheets;
};
/** Yours that aren't up yet. Only you see them here. */
const waiting = async () => {
	const all = await Promise.all(
		mine.slice(-6).map(({ id, key }) =>
			ask<Pinned>('GET', `/sheets/${id}`, { key }).catch((error) => {
				if (error instanceof Refused && error.status === 404) forget(id);
				return undefined;
			}),
		),
	);
	return all.filter((one) => !!one && !one.up) as Pinned[];
};
const start = async () => {
	list.ariaBusy = 'true';
	state.hidden = true;
	try {
		const [up, yours] = await Promise.all([page(), waiting(), openDesk()]);
		for (const id of [...cards.keys()]) if (!owner || cards.get(id)!.pinned.up) take(id);
		for (const one of up) put(one);
		for (const one of yours) put(one, true);
		describe();
	} catch (error) {
		describe(cards.size ? '' : `The wall didn’t load. ${error instanceof Refused && error.status === 429 ? error.message : ''}`.trim());
		state.querySelector('button')!.hidden = cards.size > 0;
	}
	more.hidden = next === null;
	list.ariaBusy = null;
};
state.querySelector('button')!.addEventListener('click', start);
more.addEventListener('click', async () => {
	more.disabled = true;
	try {
		const last = next!;
		const added = (await page(last)).map((one) => put(one));
		added.find((one) => !!one)?.item.querySelector<HTMLElement>('.open')!.focus({ preventScroll: true });
	} catch (error) {
		tell(wrong(error));
	}
	more.disabled = false;
	more.hidden = next === null;
});

/* ---------- Pinning one up ---------- */
/** The paper comes off the mat and lands on the wall, wherever that is while the page scrolls to it. */
const fly = async (from: DOMRect, one: Drawing, to: HTMLElement) => {
	to.scrollIntoView({ block: 'center', behavior: calm.matches ? 'instant' : 'smooth' });
	if (calm.matches) return;
	const copy = toPicture(one, Math.round(from.width * Math.min(2, devicePixelRatio)));
	copy.className = 'flying';
	copy.style.width = `${from.width}px`;
	root.append(copy);
	to.classList.add('coming');
	await new Promise<void>((done) => {
		let begun = 0;
		const tick = (now: number) => {
			begun ||= now;
			const t = Math.min(1, (now - begun) / 950);
			// It peels off first, then goes.
			const peel = Math.sin(Math.min(1, t / 0.3) * Math.PI) * 10;
			const go = t < 0.2 ? 0 : 1 - (1 - (t - 0.2) / 0.8) ** 3;
			const { left, top, width } = to.getBoundingClientRect();
			copy.style.transform = `translate(${from.left + (left - from.left) * go}px, ${from.top + peel + (top - from.top) * go}px) rotate(${-2.5 * Math.sin(go * Math.PI)}deg) scale(${1 + (width / from.width - 1) * go})`;
			if (t < 1) requestAnimationFrame(tick);
			else done();
		};
		requestAnimationFrame(tick);
	});
	copy.remove();
	to.classList.remove('coming');
};
form?.addEventListener('submit', async (e) => {
	e.preventDefault();
	if (form.ariaBusy === 'true' || !(await passes())) return;
	const clean = cleanDrawing(drawing());
	if (!clean) return say('That drawing is too big to pin. Undo a few strokes.');
	const fields = Object.fromEntries(new FormData(form)) as Record<string, string>;
	const one = { name: cleanText(fields.who, MOST.name), words: cleanText(fields.words, MOST.words), drawing: clean };
	form.ariaBusy = 'true';
	hold(true);
	const send = form.querySelector<HTMLButtonElement>('[type=submit]')!;
	const label = send.innerHTML;
	send.textContent = 'Pinning…';
	try {
		const { id, key, up } = await ask<{ id: number; key: string; up: boolean }>('POST', '/sheets', { body: { ...one, website: fields.website } });
		if (key) {
			mine = [...mine, { id, key }].slice(-40);
			keep('wall-mine', mine);
		}
		play('sent');
		send.innerHTML = `${Check}Pinned`;
		const from = root.querySelector('.bp-mat .paper')!.getBoundingClientRect();
		const made = put({ ...one, id, up, stars: 0, sent: new Date().toISOString() }, true);
		hold(false);
		nextSheet();
		if (made) {
			made.item.dataset.width = String(made.item.offsetWidth);
			made.sheet.resize();
			await fly(from, clean, made.item.querySelector<HTMLElement>('.paper')!);
			made.item.classList.add('new');
			play('pinned');
			made.item.querySelector<HTMLElement>('.open')!.focus({ preventScroll: true });
		}
		tell(up ? 'It’s on the wall. Thank you.' : `Thank you. Only you can see it until ${AUTHOR.split(' ')[0]} has had a look.`);
	} catch (error) {
		hold(false);
		say(`${wrong(error)}`);
		play('sheetCleared');
		root.querySelector('.bp-mat .paper')!.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'instant' : 'smooth' });
	}
	send.innerHTML = label;
	form.ariaBusy = null;
});

/* ---------- The owner's desk, at /wall/#desk ---------- */
const openDesk = async () => {
	const asked = location.hash === '#desk';
	desk.hidden = !asked && !owner;
	if (!owner) return;
	const note = desk.querySelector('p')!;
	try {
		const { sheets } = await ask<{ sheets: Pinned[] }>('GET', '/waiting', { key: owner });
		desk.toggleAttribute('data-in', true);
		for (const id of [...cards.keys()]) if (!cards.get(id)!.pinned.up) take(id);
		for (const one of [...sheets].reverse()) put(one, true);
		note.textContent = sheets.length === 0 ? 'Nobody is waiting.' : sheets.length === 12 ? 'The 12 oldest are first on the wall. Open one to put it up or remove it.' : `${sheets.length} waiting, first on the wall. Open one to put it up or remove it.`;
	} catch (error) {
		note.textContent = wrong(error);
		if (error instanceof Refused && error.status === 401) leave();
	}
};
const leave = () => {
	owner = '';
	keep('wall-owner', undefined);
	desk.removeAttribute('data-in');
};
desk.addEventListener('submit', async (e) => {
	e.preventDefault();
	const field = desk.elements.namedItem('key') as HTMLInputElement;
	if (desk.hasAttribute('data-in')) {
		leave();
		desk.querySelector('p')!.textContent = 'You’ve left the desk.';
		return start();
	}
	owner = field.value.trim();
	field.value = '';
	await openDesk();
	if (owner) keep('wall-owner', owner);
});
addEventListener('hashchange', openDesk);

// Drawn in advance, it hasn't been found yet.
if ('prerendering' in document && document.prerendering) document.addEventListener('prerenderingchange', () => found('wall'), { once: true });
else found('wall');
start();
