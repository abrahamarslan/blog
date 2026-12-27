// The library: a bookcase that slides sideways, a ruler to jump along it, and the catalogue underneath.
// The page already lists every book, so without this script it's still a complete list.
import type { ShelfRecord } from '../lib/books';
import { make } from './copy';
import { play } from './sound';

const library = document.querySelector<HTMLElement>('.bp-library');
if (library) start(library);

function start(library: HTMLElement) {
	const $ = <T extends HTMLElement = HTMLElement>(selector: string) => library.querySelector<T>(selector)!;
	const records: ShelfRecord[] = JSON.parse($('[data-records]').textContent!);
	const list = $('.bp-books');
	const books = records.map((record, i) => ({ ...record, row: list.children[i] as HTMLElement }));
	type Entry = (typeof books)[number];

	const calm = matchMedia('(prefers-reduced-motion: reduce)');
	const smooth = () => (calm.matches ? 'instant' : 'smooth');
	const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
	const count = (n: number) => n.toLocaleString('en');
	const plural = (n: number, one: string) => `${count(n)} ${one}${n === 1 ? '' : 's'}`;

	/* ---------- What's chosen, kept while you read a review and come back ---------- */
	const none = { q: '', status: '', topic: '', noted: false };
	const state = { ...none, sort: 'finished' as Sort, look: 'list', page: 1, at: 0 };
	try {
		Object.assign(state, JSON.parse(sessionStorage.getItem('books') ?? '{}'));
	} catch {
		// Storage is blocked or holds something old: start fresh.
	}
	const asked = new URLSearchParams(location.search).get('topic');
	if (asked) Object.assign(state, none, { topic: asked, page: 1, at: 0 });
	if (!books.some(({ topic }) => topic === state.topic)) state.topic = '';
	if (!books.some(({ status }) => status === state.status)) state.status = '';
	const keep = () => {
		try {
			sessionStorage.setItem('books', JSON.stringify(state));
		} catch {
			// Then it only lasts until you leave the page.
		}
	};

	/* ---------- Searching ---------- */
	const plain = (text: string) =>
		text
			.normalize('NFD')
			.replace(/\p{M}/gu, '')
			.toLowerCase()
			.replace(/[’']/g, '')
			.replace(/[^\p{L}\p{N}]+/gu, ' ')
			.trim();
	const wordsOf = (q: string) => {
		const digits = q.replace(/[\s-]/g, '');
		return /^\d{5,13}$/.test(digits) ? [digits] : plain(q).split(' ').filter(Boolean);
	};
	const fits = (book: Entry, { q, status, topic, noted }: typeof none) =>
		(!status || book.status === status) &&
		(!topic || book.topic === topic) &&
		(!noted || book.href !== undefined) &&
		wordsOf(q).every((word) => book.words.includes(word) || (/^\d{5,}$/.test(word) && Boolean(book.isbn?.includes(word))));

	/* ---------- Arranging: each arrangement stands the books in bays ---------- */
	type Sort = 'finished' | 'score' | 'topic' | 'title' | 'author';
	interface Bay {
		key: string;
		name: string;
		last: string;
		books: Entry[];
		x: number;
		width: number;
		at: number;
		el?: HTMLElement;
	}
	const letterOf = (text: string) => (/^[a-z]/.test(text) ? text[0].toUpperCase() : '');
	const byTitle = (a: Entry, b: Entry) => a.sortTitle.localeCompare(b.sortTitle);
	const byDate = (a: Entry, b: Entry) => (b.finished ?? '').localeCompare(a.finished ?? '') || byTitle(a, b);
	const byScore = (a: Entry, b: Entry) => (b.score ?? -1) - (a.score ?? -1) || byDate(a, b);
	const arrange: Record<Sort, { says: string; bay: (book: Entry) => [string, string]; sort: (a: Entry, b: Entry) => number; merge?: RegExp }> = {
		finished: {
			says: 'by date read',
			bay: ({ status, finished }) => {
				if (status === 'reading') return ['2a', 'Reading now'];
				if (finished) return [`1${9999 - Number(finished.slice(0, 4))}`, finished.slice(0, 4)];
				return status === 'queued' ? ['3', 'Queued'] : ['2b', 'No date'];
			},
			sort: byDate,
			merge: /^\d{4}$/,
		},
		score: {
			says: 'by score',
			bay: ({ score }) => {
				if (score === undefined) return ['z', 'No score'];
				if (score < 6) return ['y', 'Under 6'];
				return [String.fromCharCode(107 - Math.floor(score)), `${Math.floor(score)}${score === 10 ? ' out of 10' : ''}`];
			},
			sort: byScore,
		},
		topic: { says: 'by topic', bay: ({ topic }) => [topic, topic], sort: byScore },
		title: {
			says: 'by title',
			bay: ({ sortTitle }) => [letterOf(sortTitle) || '~', letterOf(sortTitle) || 'Other'],
			sort: byTitle,
			merge: /^[A-Z]$/,
		},
		author: {
			says: 'by author',
			bay: ({ sortFamily }) => (sortFamily ? [letterOf(sortFamily) || '~', letterOf(sortFamily) || 'Other'] : ['~~', 'Unknown']),
			sort: (a, b) => a.sortFamily.localeCompare(b.sortFamily) || byTitle(a, b),
			merge: /^[A-Z]$/,
		},
	};
	if (!(state.sort in arrange)) state.sort = 'finished';

	let bays: Bay[] = [];
	let shown: Entry[] = [];
	const stand = () => {
		const { bay, sort, merge } = arrange[state.sort];
		const found = new Map<string, Bay>();
		for (const book of books) {
			if (!fits(book, state)) continue;
			const [key, name] = bay(book);
			if (!found.has(key)) found.set(key, { key, name, last: name, books: [], x: 0, width: 0, at: 0 });
			found.get(key)!.books.push(book);
		}
		bays = [...found.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
		for (const { books } of bays) books.sort(sort);
		// With many bays, neighbors with only a book or two share one, as V to Z does in a library.
		if (merge && bays.length > 8) {
			const merged: Bay[] = [];
			for (const next of bays) {
				const before = merged.at(-1);
				if (before && merge.test(before.last) && merge.test(next.name) && (before.books.length < 6 || next.books.length < 3)) {
					before.books.push(...next.books);
					before.last = next.name;
					before.name = `${before.name.split('–')[0]}–${next.name}`;
				} else merged.push(next);
			}
			bays = merged;
		}
		shown = bays.flatMap(({ books }) => books);
	};

	/* ---------- The finder ---------- */
	const finder = $('.bp-finder');
	const search = $<HTMLInputElement>('.find input');
	const sorting = $<HTMLSelectElement>('[data-sort]');
	const noted = $<HTMLInputElement>('[data-noted]');
	const clear = $('[data-clear]');
	const result = $('[data-result]');
	const drawFinder = () => {
		for (const key of ['status', 'topic'] as const) {
			const tally = new Map<string, number>();
			let all = 0;
			for (const book of books) {
				if (!fits(book, { ...state, [key]: '' })) continue;
				all++;
				tally.set(book[key], (tally.get(book[key]) ?? 0) + 1);
			}
			for (const button of finder.querySelectorAll<HTMLButtonElement>(`button[data-${key}]`)) {
				const its = button.dataset[key]!;
				const n = its ? (tally.get(its) ?? 0) : all;
				const chosen = state[key] === its;
				button.setAttribute('aria-pressed', String(chosen));
				// Never the one you're standing on, or there'd be no way back.
				button.disabled = n === 0 && !chosen;
				const number = button.querySelector('[data-n]');
				if (number) number.textContent = count(n);
			}
		}
		const filtered = Boolean(state.q.trim() || state.status || state.topic || state.noted);
		clear.hidden = !filtered;
		if (search.value !== state.q) search.value = state.q;
		sorting.value = state.sort;
		noted.checked = state.noted;
		result.textContent = filtered ? `${count(shown.length)} of ${plural(books.length, 'book')}` : `${plural(books.length, 'book')} on the shelf`;
	};

	/* ---------- The shelf ----------
	   A spine is as thick as its book is long and as tall as its score, with the title running down it.
	   When there are more books than two screens hold, a second shelf appears and both slide together. */
	const shelf = $('.bp-shelf');
	const stage = $('.stage');
	const run = $('.run');
	const where = $('[data-where]');
	const [back, on] = ['back', 'on'].map((way) => $<HTMLButtonElement>(`.bar [data-way="${way}"]`));
	const inspect = $('.inspect');
	const key = $('.bp-shelf-key');
	const ruler = $('.scale');
	const inside = $('.scale > div');
	const frame = $('.scale .window');
	const tag = $('.scale .tag');
	const marks = $('.scale .marks');
	const pen = document.createElement('canvas').getContext('2d')!;

	interface Spine {
		book: Entry;
		i: number;
		bay: Bay;
		tier: number;
		/** From the start of its bay, and from the start of the shelf. */
		x: number;
		left: number;
		width: number;
		height: number;
		room: number;
		size: number;
		title: string;
		author: string;
		el?: HTMLElement;
	}
	let spines: Spine[] = [];
	let picked = -1;
	let hovering = false;
	const geo = { width: 0, full: 0, rem: 16, tiers: 1, tier: 0, lip: 0, screen: 0, scale: 1, track: 0, window: 0 };

	// In rem. The smallest is only for titles that need three lines or more.
	const SIZES = [1.18, 1.08, 0.98];
	const SMALL = 0.88;
	const LEADING = 1.1;
	const MOST_LINES = 5;
	/** How the words break when they're set at a size, in lines as long as there's room for. */
	const breakLines = (words: number[], space: number, px: number, room: number) => {
		let lines = 1;
		let x = 0;
		let longest = 0;
		for (const word of words) {
			const width = word * px;
			if (x > 0 && x + space * px + width > room) {
				longest = Math.max(longest, x);
				lines++;
				x = width;
			} else x += (x > 0 ? space * px : 0) + width;
			if (x > room) {
				// A word too long for a line is cut between letters, so each line can end up to a letter short.
				const holds = room - 0.6 * px;
				const cuts = Math.ceil(x / holds) - 1;
				lines += cuts;
				longest = room;
				x -= cuts * holds;
			}
		}
		return { lines, longest: Math.max(longest, x) };
	};
	/** The largest type that fits the thickness. If none does the book gets thicker, never the type tiny. */
	const setTitle = (title: string, room: number, thickness: number) => {
		const { rem } = geo;
		const space = pen.measureText(' ').width / 100;
		const measure = (text: string) =>
			text
				.split(/\s+|(?<=[-–—/])/)
				.filter(Boolean)
				.map((word) => pen.measureText(word).width / 100);
		const words = measure(title);
		const at = (size: number, its = words) => ({ size, ...breakLines(its, space, size * rem, room) });
		const needs = ({ lines, size }: { lines: number; size: number }) => Math.ceil(lines * LEADING * size * rem + 0.5 * rem);
		for (const size of SIZES) {
			const set = at(size);
			if (set.lines < 3 && needs(set) <= thickness) return { ...set, width: thickness, title };
		}
		let set = at(SIZES.at(-1)!);
		if (set.lines > 2) set = at(SMALL);
		let cut = title;
		while (set.lines > MOST_LINES && cut.length > 1) {
			cut = `${cut.replace(/\s*\S+…?$/, '') || cut.slice(0, -2)}…`;
			set = at(SMALL, measure(cut));
		}
		return { ...set, width: Math.max(thickness, needs(set)), title: cut };
	};

	const pack = () => {
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		const width = stage.clientWidth;
		const lip = 1.75 * rem;
		const over = 0.95 * rem + lip;
		// As many shelves as the books need and the screen shows whole. A phone on its side gets one.
		const free = innerHeight - 150;
		const wanted = Math.floor(shown.length / (width / (3.1 * rem)) - 0.2);
		const possible = Math.min(Math.floor(free / (12.5 * rem + over)), innerHeight >= 1200 ? 3 : 2);
		const tiers = clamp(wanted, 1, Math.max(1, possible));
		const height = tiers > 1 ? clamp(free / tiers - over, 12.5 * rem, 15.5 * rem) : clamp(innerHeight * 0.6, 11 * rem, 18 * rem);
		Object.assign(geo, { width, rem, tiers, lip, tier: height + over, screen: innerHeight });
		run.style.setProperty('--seen', `${width}px`);
		const face = getComputedStyle(run).fontFamily;
		const pad = rem;
		spines = [];
		let start = 0;
		for (const bay of bays) {
			const ends = Array<number>(tiers).fill(pad);
			bay.x = start;
			bay.at = spines.length;
			pen.font = `600 100px ${face}`;
			for (const book of bay.books) {
				const thickness = Math.round((2.3 + 2 * (book.pages ? clamp((book.pages - 100) / 900, 0, 1) : 0.2)) * rem);
				const tall = Math.round(height * (book.score === undefined ? 0.89 : 0.87 + 0.013 * book.score));
				const room = tall - 3.95 * rem;
				const tier = ends.indexOf(Math.min(...ends));
				const set = setTitle(book.title, room - 3, thickness);
				const name = book.family;
				const fitsName = name && set.longest + ((pen.measureText(name).width / 100) * 0.86 + 1) * rem < room;
				spines.push({
					book,
					i: spines.length,
					bay,
					tier,
					x: ends[tier],
					left: start + ends[tier],
					width: set.width,
					height: tall,
					room,
					size: set.size,
					title: set.title,
					author: fitsName ? name : '',
				});
				ends[tier] += set.width + 2;
			}
			pen.font = `700 100px ${face}`;
			bay.width = Math.ceil(Math.max(Math.max(...ends) + pad, (pen.measureText(bay.name).width / 100) * rem + 4.4 * rem));
			start += bay.width;
		}
		geo.full = Math.max(start, width);
	};

	const drawSpine = ({ book, i, tier, x, width, height, room, size, title, author }: Spine) => {
		const el = make(book.href ? 'a' : 'button', 'spine');
		if (el instanceof HTMLAnchorElement) {
			el.href = book.href!;
			el.draggable = false;
		} else el.type = 'button';
		el.dataset.i = String(i);
		el.dataset.status = book.status;
		el.tabIndex = i === Math.max(picked, 0) ? 0 : -1;
		const score = book.score === undefined ? '' : `, ${book.score} out of 10`;
		el.ariaLabel = `${book.title}, ${book.by}. ${book.name}${score}${book.href ? '' : '. No notes yet'}`;
		el.style.cssText = `left:${x}px;top:${(tier + 1) * geo.tier - geo.lip - height}px;width:${width}px;height:${height}px;--size:${size}rem;--fill:${book.fill * 100}%;${book.hatch}`;
		const words = make('span', 'words');
		words.style.height = `${room}px`;
		// Chinese, Japanese and Korean stand upright, as they do on real spines.
		words.toggleAttribute('data-upright', /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(title));
		const name = make('b', '', title);
		name.dir = 'auto';
		words.append(name);
		if (author) words.append(make('small', '', author));
		el.append(make('i', 'bp-hatch'), words, make('span', 'score', book.short));
		return el;
	};
	/** Only the books near the ones you see are on the page, so a shelf of a thousand slides like a shelf of ten. */
	const mount = (from: number, to: number) => {
		for (const spine of spines) {
			if (spine.el || spine.left + spine.width < from || spine.left > to) continue;
			spine.el = drawSpine(spine);
			const box = spine.bay.el!;
			const next = [...box.children].find((other) => Number((other as HTMLElement).dataset.i) > spine.i);
			box.insertBefore(spine.el, next ?? null);
		}
	};

	const drawShelf = (from = 0) => {
		const empty = shown.length === 0;
		for (const part of [ruler, inspect, key]) part.hidden = empty;
		shelf.toggleAttribute('data-empty', empty);
		picked = -1;
		inspect.style.minHeight = '';
		if (empty) {
			spines = [];
			run.style.width = '';
			const others = state.q.trim() && (state.status || state.topic || state.noted) ? books.filter((book) => fits(book, { ...none, q: state.q })).length : 0;
			const box = make('div', 'nothing');
			box.append(make('b', '', state.q.trim() ? `No book matches “${state.q.trim()}”${others ? ' with these filters' : ''}` : 'No book has all of these filters'));
			const choices = make('div', '');
			const offer = (text: string, act: () => void) => {
				const button = make('button', 'bp-button', text);
				button.type = 'button';
				button.addEventListener('click', act);
				choices.append(button);
			};
			if (others) offer(`Look in every book (${count(others)})`, () => refresh({ ...none, q: state.q }));
			offer('Show every book', clearAll);
			box.append(choices);
			run.replaceChildren(box);
			where.textContent = 'Nothing here';
			back.disabled = on.disabled = true;
			return;
		}
		pack();
		run.style.width = `${geo.full}px`;
		const boards = Array.from({ length: geo.tiers }, (_, tier) => {
			const board = make('i', 'board');
			board.style.cssText = `height:${geo.lip}px;bottom:${(geo.tiers - 1 - tier) * geo.tier}px`;
			return board;
		});
		const cases = bays.map((bay) => {
			const section = make('section', 'bay');
			section.ariaLabel = bay.name;
			section.style.width = `${bay.width}px`;
			const heading = make('h3', '', bay.name);
			heading.append(' ', make('small', '', count(bay.books.length)));
			bay.el = make('div', 'case');
			bay.el.style.height = `${geo.tier * geo.tiers}px`;
			section.append(heading, bay.el);
			return section;
		});
		const label = make('div', 'label');
		label.ariaHidden = 'true';
		run.replaceChildren(...boards, ...cases, label);
		stage.scrollLeft = from > 0 ? spines[Math.min(from, spines.length - 1)].left - geo.rem : 0;
		drawRuler();
		slid();
		pick(first());
	};
	const first = () => {
		const i = spines.findIndex(({ left, width }) => left + width * 0.6 > stage.scrollLeft);
		return i < 0 ? spines.length - 1 : i;
	};

	const drawRuler = () => {
		const all = geo.full <= stage.clientWidth + 2;
		shelf.toggleAttribute('data-fits', all);
		ruler.hidden = all;
		if (all) return;
		const width = inside.clientWidth;
		const scale = width / geo.full;
		const paths: Record<string, string> = { plain: '', best: '', rest: '' };
		for (const { book, left, width: its } of spines) {
			const kind = book.status === 'essential' ? 'best' : book.score === undefined || book.status === 'dnf' ? 'rest' : 'plain';
			paths[kind] += `M${((left + its / 2) * scale).toFixed(1)} 0V${(book.score === undefined ? 5 : 7 + book.score * 2.6).toFixed(1)}`;
		}
		for (const [kind, d] of Object.entries(paths)) $(`.scale .${kind}`).setAttribute('d', d);
		let free = -1;
		marks.replaceChildren(
			...bays.flatMap((bay) => {
				const name = bay.name.length > 14 ? bay.name.split(' ')[0] : bay.name;
				const x = bay.x * scale;
				const needs = name.length * 8 + 12;
				if (x < free || x + needs > width) return [];
				free = x + needs;
				const button = make('button', '', name);
				button.type = 'button';
				button.tabIndex = -1;
				button.dataset.x = String(bay.x);
				button.style.left = `${x.toFixed(1)}px`;
				return button;
			}),
		);
		geo.scale = scale;
		geo.track = width;
	};

	const slid = () => {
		if (spines.length === 0) return;
		const left = stage.scrollLeft;
		const width = stage.clientWidth;
		const from = first();
		let to = from;
		mount(left - width * 1.5, left + width * 2.5);
		for (let i = from; i < spines.length && spines[i].left < left + width + geo.rem * 6; i++) {
			if (spines[i].left + spines[i].width * 0.4 < left + width) to = i;
		}
		const every = from === 0 && to === shown.length - 1;
		where.textContent = `${every ? plural(shown.length, 'book') : `${count(from + 1)}–${count(to + 1)} of ${count(shown.length)}`} ${arrange[state.sort].says}`;
		back.disabled = left < 4;
		on.disabled = left + width > geo.full - 4;
		const most = geo.full - width;
		geo.window = Math.max(18, width * geo.scale);
		frame.style.width = `${geo.window}px`;
		frame.style.translate = `${most > 0 ? (left / most) * (geo.track - geo.window) : 0}px`;
		ruler.setAttribute('aria-valuenow', String(most > 0 ? Math.round((left / most) * 100) : 0));
		ruler.setAttribute('aria-valuetext', `${spines[from].bay.name}, book ${from + 1} of ${shown.length}`);
		state.at = from;
		if (!hovering && !run.contains(document.activeElement) && (picked < from || picked > to)) pick(from);
		else label();
	};

	/** The picked book's title, level, on the edge of the shelf under it. */
	const label = () => {
		const spine = spines[picked];
		const el = run.querySelector<HTMLElement>('.label');
		if (!spine || !el) return;
		const { rem, lip, tier, tiers } = geo;
		el.replaceChildren(make('b', '', spine.book.title), make('span', '', spine.book.by));
		el.style.bottom = `${(tiers - 1 - spine.tier) * tier + 1}px`;
		el.style.height = `${lip - 4}px`;
		el.style.maxWidth = `${stage.clientWidth - 1.2 * rem}px`;
		const width = el.offsetWidth;
		const middle = spine.left + spine.width / 2;
		const start = stage.scrollLeft + 0.6 * rem;
		const x = clamp(middle - width / 2, start, Math.max(start, stage.scrollLeft + stage.clientWidth - width - 0.6 * rem));
		el.style.left = `${x}px`;
		el.style.setProperty('--under', `${clamp(middle - x, 6, width - 6)}px`);
	};
	const pick = (i: number) => {
		const spine = spines[i];
		if (!spine) return;
		if (i !== picked) {
			const before = spines[picked]?.el;
			before?.removeAttribute('data-picked');
			if (before) before.tabIndex = -1;
			for (const el of run.querySelectorAll<HTMLElement>('.spine[tabindex="0"]')) el.tabIndex = -1;
			picked = i;
			const { book } = spine;
			const text = make('div', '');
			const title = make('p', 'title', book.title);
			title.dir = 'auto';
			if (book.subtitle) title.append(make('small', '', `: ${book.subtitle}`));
			text.append(make('p', 'facts', [...book.facts, book.score !== undefined && `${book.score}/10`].filter(Boolean).join(' · ')), title, make('p', 'by', book.by));
			if (book.take) text.append(make('p', 'take', book.take));
			const action = book.href ? make('a', 'bp-button main', book.action) : make('p', 'by', book.status === 'queued' ? 'Not read yet' : 'No notes yet');
			if (action instanceof HTMLAnchorElement) action.href = book.href!;
			inspect.replaceChildren(text, action);
			// It grows for a long title but never shrinks back, so nothing below jumps while you slide.
			if (inspect.offsetHeight > (parseFloat(inspect.style.minHeight) || 0)) inspect.style.minHeight = `${inspect.offsetHeight}px`;
		}
		if (spine.el) {
			spine.el.setAttribute('data-picked', '');
			spine.el.tabIndex = 0;
		}
		label();
	};

	/* ---------- Sliding: buttons, dragging with a mouse, and keys. Touch and trackpads just scroll. ---------- */
	let gliding = 0;
	const slideTo = (left: number) => {
		gliding++;
		const far = Math.abs(left - stage.scrollLeft) > stage.clientWidth * 3;
		stage.scrollTo({ left, behavior: far ? 'instant' : smooth() });
	};
	const turn = (way: number) => {
		const goal = stage.scrollLeft + way * stage.clientWidth * 0.88;
		if (goal <= 0) return slideTo(0);
		const spine = spines.find(({ left }) => left >= goal);
		slideTo(spine ? spine.left - geo.rem : geo.full);
	};
	back.addEventListener('click', () => turn(-1));
	on.addEventListener('click', () => turn(1));

	let waiting = 0;
	stage.addEventListener(
		'scroll',
		() => {
			cancelAnimationFrame(waiting);
			waiting = requestAnimationFrame(slid);
		},
		{ passive: true },
	);
	addEventListener('pagehide', keep);
	stage.addEventListener('wheel', () => gliding++, { passive: true });
	stage.addEventListener('dragstart', (e) => e.preventDefault());

	let grab: { x: number; left: number; speed: number; time: number; last: number; moved: boolean } | undefined;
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
		// Letting go of a book you dragged isn't a click on it.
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

	/** Picks one by hand, so it knocks. The tallest spine is a 10. */
	const touch = (i: number) => {
		if (i !== picked) play('spineTouched', Math.min(1, spines[i].height / Math.max(...spines.map(({ height }) => height))) ** 8);
		pick(i);
	};
	const spineAt = (e: Event) => (e.target as Element).closest<HTMLElement>('.spine');
	run.addEventListener('pointerover', (e) => {
		const spine = spineAt(e);
		if (!spine || e.pointerType !== 'mouse' || grab?.moved) return;
		hovering = true;
		touch(Number(spine.dataset.i));
	});
	stage.addEventListener('pointerleave', () => (hovering = false));
	run.addEventListener('focusin', (e) => {
		const spine = spineAt(e);
		if (spine?.matches(':focus-visible')) touch(Number(spine.dataset.i));
	});
	// Spines are narrow for a finger: the first tap takes a book off the shelf, the second opens it.
	run.addEventListener('click', (e) => {
		const spine = spineAt(e);
		if (!spine) return;
		const i = Number(spine.dataset.i);
		const byFinger = e.pointerType === 'touch' || e.pointerType === 'pen';
		if (byFinger && i !== picked) {
			e.preventDefault();
			play('bookTaken');
		}
		pick(i);
		if (byFinger && e.defaultPrevented) inspect.scrollIntoView({ block: 'nearest', behavior: smooth() });
	});
	const focusBook = (i: number) => {
		const spine = spines[i];
		mount(spine.left, spine.left + spine.width);
		spine.el!.focus({ preventScroll: true });
		touch(i);
		if (spine.left < stage.scrollLeft + 8) slideTo(spine.left - geo.rem);
		else if (spine.left + spine.width > stage.scrollLeft + stage.clientWidth - 8) slideTo(spine.left + spine.width + geo.rem - stage.clientWidth);
	};
	run.addEventListener('keydown', (e) => {
		const el = spineAt(e);
		if (!el || e.metaKey || e.ctrlKey || e.altKey) return;
		const here = spines[Number(el.dataset.i)];
		const middle = ({ left, width }: Spine) => left + width / 2;
		const beside = (way: number) => {
			for (let i = here.i + way; spines[i]; i += way) if (spines[i].tier === here.tier) return i;
			return here.i;
		};
		const across = (tier: number) =>
			spines
				.filter((spine) => spine.tier === tier)
				.reduce((best, spine) => (Math.abs(middle(spine) - middle(here)) < Math.abs(middle(best) - middle(here)) ? spine : best), spines.find((spine) => spine.tier === tier) ?? here).i;
		const moves: Record<string, () => number | undefined> = {
			ArrowRight: () => beside(1),
			ArrowLeft: () => beside(-1),
			// With one shelf, up and down still scroll the page.
			ArrowDown: () => (geo.tiers > 1 ? across(here.tier + 1) : undefined),
			ArrowUp: () => (geo.tiers > 1 ? across(here.tier - 1) : undefined),
			Home: () => 0,
			End: () => spines.length - 1,
		};
		const to = moves[e.key]?.();
		if (to === undefined) return;
		e.preventDefault();
		focusBook(to);
	});

	/* ---------- The ruler: press it, drag it, or use the arrow keys ---------- */
	let hold: number | undefined;
	const along = (e: PointerEvent) => e.clientX - inside.getBoundingClientRect().left;
	const say = (e: PointerEvent) => {
		const x = clamp(along(e), 0, geo.track);
		const spine = spines.find(({ left, width }) => left + width > x / geo.scale) ?? spines.at(-1)!;
		tag.hidden = false;
		tag.textContent = `${spine.bay.name} · ${spine.book.title}`;
		tag.style.left = `${clamp(x - tag.offsetWidth / 2, 0, geo.track - tag.offsetWidth)}px`;
	};
	const pull = (x: number) => {
		gliding++;
		const before = first();
		stage.scrollLeft = clamp((x - hold!) / (geo.track - geo.window), 0, 1) * (geo.full - stage.clientWidth);
		if (first() !== before) play('slid');
	};
	ruler.addEventListener('pointerdown', (e) => {
		if (e.button !== 0) return;
		const mark = (e.target as Element).closest<HTMLElement>('[data-x]');
		if (mark) return slideTo(Number(mark.dataset.x));
		const x = along(e);
		const start = frame.getBoundingClientRect().left - inside.getBoundingClientRect().left;
		hold = x >= start && x <= start + geo.window ? x - start : geo.window / 2;
		ruler.setPointerCapture(e.pointerId);
		pull(x);
	});
	ruler.addEventListener('pointermove', (e) => {
		if (hold !== undefined) pull(along(e));
		if (e.pointerType === 'mouse' || hold !== undefined) say(e);
	});
	for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
		ruler.addEventListener(type, () => {
			if (type !== 'pointerleave') hold = undefined;
			if (hold === undefined) tag.hidden = true;
		});
	}
	ruler.addEventListener('keydown', (e) => {
		const at = first();
		const to = { ArrowRight: at + geo.tiers, ArrowUp: at + geo.tiers, ArrowLeft: at - geo.tiers, ArrowDown: at - geo.tiers, Home: 0, End: spines.length - 1 }[e.key];
		if (to !== undefined) slideTo(spines[clamp(to, 0, spines.length - 1)].left - geo.rem);
		else if (e.key === 'PageDown' || e.key === 'PageUp') turn(e.key === 'PageDown' ? 1 : -1);
		else return;
		e.preventDefault();
	});

	/* ---------- The catalogue, a page at a time ---------- */
	const catalogue = $('.bp-catalogue');
	const pager = $('.bp-pager');
	const SIZE = { list: 25, cards: 12 };
	const look = () => (state.look === 'cards' ? 'cards' : 'list');
	const drawCatalogue = (way = 0) => {
		const size = SIZE[look()];
		const pages = Math.max(1, Math.ceil(shown.length / size));
		state.page = clamp(state.page, 1, pages);
		const from = (state.page - 1) * size;
		const parts: HTMLElement[] = [];
		let start = 0;
		for (const bay of bays) {
			const its = bay.books.slice(Math.max(0, from - start), Math.max(0, from + size - start));
			if (its.length > 0) {
				const heading = make('li', 'heading', bay.name);
				heading.append(make('small', '', `${count(bay.books.length)}${start < from ? ', continued' : ''}`));
				its.forEach(({ row }, i) => row.toggleAttribute('data-alone', i === its.length - 1 && i % 2 === 0));
				parts.push(heading, ...its.map(({ row }) => row));
			}
			start += bay.books.length;
		}
		list.replaceChildren(...parts);
		list.dataset.look = look();
		for (const button of library.querySelectorAll<HTMLElement>('[data-to-look]')) button.setAttribute('aria-pressed', String(button.dataset.toLook === look()));
		catalogue.hidden = shown.length === 0;
		pager.hidden = pages < 2;
		if (pages > 1) {
			$('[data-range]').textContent = `${count(from + 1)}–${count(Math.min(from + size, shown.length))} of ${count(shown.length)}`;
			$('[data-pages]').textContent = `Page ${state.page} of ${pages}`;
			$<HTMLButtonElement>('.bp-pager [data-way="back"]').disabled = state.page === 1;
			$<HTMLButtonElement>('.bp-pager [data-way="on"]').disabled = state.page === pages;
		}
		if (way && !calm.matches) list.animate([{ translate: `${way * 28}px`, opacity: 0.3 }, {}], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
	};
	for (const button of pager.querySelectorAll<HTMLElement>('[data-way]')) {
		button.addEventListener('click', () => {
			const way = button.dataset.way === 'on' ? 1 : -1;
			state.page += way;
			play('pageTurned');
			drawCatalogue(way);
			keep();
			catalogue.scrollIntoView({ block: 'start', behavior: smooth() });
		});
	}
	for (const button of library.querySelectorAll<HTMLElement>('[data-to-look]')) {
		button.addEventListener('click', () => {
			// The book at the top of this page stays on the page you get.
			const top = (state.page - 1) * SIZE[look()];
			state.look = button.dataset.toLook!;
			state.page = Math.floor(top / SIZE[look()]) + 1;
			drawCatalogue();
			keep();
		});
	}

	/* ---------- Everything together ---------- */
	const refresh = (change: Partial<typeof state>) => {
		Object.assign(state, { page: 1, at: 0 }, change);
		stand();
		drawFinder();
		drawShelf();
		drawCatalogue();
		keep();
	};
	const clearAll = () => refresh(none);
	for (const name of ['status', 'topic'] as const) {
		for (const button of finder.querySelectorAll<HTMLElement>(`button[data-${name}]`)) {
			button.addEventListener('click', () => refresh({ [name]: state[name] === button.dataset[name] ? '' : button.dataset[name] }));
		}
	}
	sorting.addEventListener('change', () => refresh({ sort: sorting.value as Sort }));
	noted.addEventListener('change', () => refresh({ noted: noted.checked }));
	clear.addEventListener('click', () => {
		clearAll();
		search.focus({ preventScroll: true });
	});
	let typing = 0;
	search.addEventListener('input', () => {
		clearTimeout(typing);
		typing = window.setTimeout(() => refresh({ q: search.value }), 90);
	});
	search.addEventListener('keydown', (e) => {
		if (e.key !== 'Enter' || e.isComposing) return;
		e.preventDefault();
		clearTimeout(typing);
		refresh({ q: search.value });
		if (shown.length === 1 && shown[0].href) location.href = shown[0].href;
		else if (shown.length > 0 && search.value.trim()) focusBook(0);
	});
	addEventListener('keydown', (e) => {
		if (e.key !== '/' || finder.hidden || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest('input, textarea, select')) return;
		e.preventDefault();
		search.focus();
		search.select();
	});

	stand();
	drawFinder();
	drawShelf(state.at);
	drawCatalogue();
	library.setAttribute('data-ready', '');
	// Titles are measured, so measure again once the real typeface is here.
	document.fonts.ready.then(() => drawShelf(state.at));
	new ResizeObserver(() => {
		if (Math.abs(stage.clientWidth - geo.width) > 1) drawShelf(state.at);
	}).observe(stage);
	addEventListener('resize', () => {
		// A phone's address bar coming and going isn't a new screen.
		if (Math.abs(innerHeight - geo.screen) > 140) drawShelf(state.at);
	});
}
