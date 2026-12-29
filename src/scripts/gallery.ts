// The wall: every picture at its own proportions, in rows that slide together, with a ruler colored by
// what's on it. The page already lists every picture, so without this script it's still a complete list.
import type { Picture } from '../lib/picture';
import { KINDS, dateOf, escape, picturePath } from '../lib/picture';
import { tagPath } from '../lib/tag-path';
import { make } from './copy';
import { draggable } from './drag';
import { bind } from './hotkeys';
import { loadPictures, openPicture, setOrder } from './pictures';
import { play } from './sound';

const gallery = document.querySelector<HTMLElement>('.bp-gallery');
if (gallery) {
	loadPictures().then(
		(pictures) => start(gallery, pictures),
		// Offline, perhaps. The index below still has everything.
		() => gallery.setAttribute('data-plain', ''),
	);
}

function start(gallery: HTMLElement, pictures: Picture[]) {
	const $ = <T extends HTMLElement = HTMLElement>(selector: string) => gallery.querySelector<T>(selector)!;
	const calm = matchMedia('(prefers-reduced-motion: reduce)');
	const smooth = () => (calm.matches ? 'instant' : 'smooth');
	const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
	const count = (n: number) => n.toLocaleString('en');
	const plural = (n: number) => `${count(n)} image${n === 1 ? '' : 's'}`;
	const PER_PAGE = Number(gallery.dataset.perPage);

	const plain = (text: string) =>
		text
			.normalize('NFD')
			.replace(/\p{M}/gu, '')
			.toLowerCase()
			.replace(/[’']/g, '')
			.replace(/[^\p{L}\p{N}]+/gu, ' ')
			.trim();
	const list = $('.bp-thumbs');
	const rows = new Map([...list.children].map((row) => [row.querySelector('a')!.dataset.picture!, row]));
	const all = pictures.map((picture) => ({
		...picture,
		ratio: picture.w / picture.h,
		words: plain([picture.title, picture.alt, picture.caption?.replace(/<[^>]+>/g, ' '), picture.set, picture.place, picture.date, dateOf(picture.date), KINDS[picture.kind].one, picture.credit?.name, ...picture.tags, ...picture.marks.map(({ name }) => name)].filter(Boolean).join(' ')),
	}));
	type Entry = (typeof all)[number];

	/* ---------- What's chosen, kept while you read a post and come back ---------- */
	type Sort = 'date' | 'set' | 'kind' | 'title';
	const none = { q: '', kind: '', set: '', tags: [] as string[], used: false };
	const state = { ...none, sort: 'date' as Sort, page: 1, at: 0 };
	try {
		Object.assign(state, JSON.parse(sessionStorage.getItem('images') ?? '{}'));
	} catch {
		// Storage is blocked or holds something old: start fresh.
	}
	const asked = new URLSearchParams(location.search).get('tag')?.toLowerCase();
	if (asked) Object.assign(state, none, { tags: [asked], page: 1, at: 0 });
	const known = new Set(all.flatMap(({ tags }) => tags));
	state.tags = state.tags.filter((tag) => known.has(tag));
	if (!all.some(({ kind }) => kind === state.kind)) state.kind = '';
	if (!all.some(({ set }) => set === state.set)) state.set = '';
	const keep = () => {
		try {
			sessionStorage.setItem('images', JSON.stringify(state));
		} catch {
			// Then it only lasts until you leave the page.
		}
	};
	const fits = (picture: Entry, { q, kind, set, tags, used }: typeof none) =>
		(!kind || picture.kind === kind) &&
		(!set || picture.set === set) &&
		tags.every((tag) => picture.tags.includes(tag)) &&
		(!used || picture.used.length > 0) &&
		q
			.split(/\s+/)
			.filter(Boolean)
			// With a # it's that hashtag, or one that starts that way.
			.every((word) => (/^#./.test(word) ? picture.tags.some((tag) => tag.startsWith(word.slice(1).toLowerCase())) : plain(word).split(' ').every((part) => picture.words.includes(part))));

	/* ---------- Arranging ---------- */
	interface Bay {
		key: string;
		name: string;
		pictures: Entry[];
		x: number;
		width: number;
	}
	const byDate = (a: Entry, b: Entry) => all.indexOf(a) - all.indexOf(b);
	const letter = ({ title }: Entry) => plain(title)[0]?.toUpperCase() ?? '';
	const arrange: Record<Sort, { bay: (picture: Entry) => [string, string]; sort: (a: Entry, b: Entry) => number }> = {
		date: { bay: ({ date }) => (date ? [`1${9999 - Number(date.slice(0, 4))}`, date.slice(0, 4)] : ['2', 'Undated']), sort: byDate },
		set: { bay: ({ set }) => (set ? [`1${plain(set)}`, set] : ['2', 'On its own']), sort: byDate },
		kind: { bay: ({ kind }) => [String(Object.keys(KINDS).indexOf(kind)), KINDS[kind].many], sort: byDate },
		title: { bay: (picture) => (/[A-Z]/.test(letter(picture)) ? [letter(picture), letter(picture)] : ['~', 'Other']), sort: (a, b) => a.title.localeCompare(b.title) },
	};
	if (!(state.sort in arrange)) state.sort = 'date';
	let bays: Bay[] = [];
	let shown: Entry[] = [];
	const hang = () => {
		const { bay, sort } = arrange[state.sort];
		const found = new Map<string, Bay>();
		for (const picture of all) {
			if (!fits(picture, state)) continue;
			const [key, name] = bay(picture);
			if (!found.has(key)) found.set(key, { key, name, pictures: [], x: 0, width: 0 });
			found.get(key)!.pictures.push(picture);
		}
		bays = [...found.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
		for (const { pictures } of bays) pictures.sort(sort);
		shown = bays.flatMap(({ pictures }) => pictures);
	};
	setOrder(() => shown.map(({ slug }) => slug));

	/* ---------- The finder ---------- */
	const finder = $('.bp-finder');
	const search = $<HTMLInputElement>('.find input');
	const sorting = $<HTMLSelectElement>('[data-sort]');
	const used = gallery.querySelector<HTMLInputElement>('[data-used]');
	const clear = $('[data-clear]');
	const isFiltered = () => Boolean(state.q.trim() || state.kind || state.set || state.tags.length || state.used);
	const drawFinder = () => {
		for (const button of finder.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')) {
			const { kind, set, tag } = button.dataset;
			const chosen = tag !== undefined ? state.tags.includes(tag) : kind !== undefined ? state.kind === kind : state.set === set;
			const would: Partial<typeof none> = tag !== undefined ? { tags: chosen ? state.tags : [...state.tags, tag] } : kind !== undefined ? { kind } : { set };
			const n = all.filter((picture) => fits(picture, { ...state, ...would })).length;
			button.ariaPressed = String(chosen);
			// Never the one you're standing on, or there'd be no way back.
			button.disabled = n === 0 && !chosen;
			const number = button.querySelector('[data-n]');
			if (number) number.textContent = count(n);
		}
		clear.hidden = !isFiltered();
		if (search.value !== state.q) search.value = state.q;
		sorting.value = state.sort;
		if (used) used.checked = state.used;
		$('[data-result]').textContent = isFiltered() ? `${count(shown.length)} of ${plural(all.length)}` : plural(all.length);
	};

	/* ---------- The wall ---------- */
	const wall = $('.bp-wall');
	const stage = $('.stage');
	const run = $('.run');
	const where = $('[data-where]');
	const [back, on] = ['back', 'on'].map((way) => $<HTMLButtonElement>(`.bar [data-way="${way}"]`));
	const inspect = $('.inspect');
	const ruler = $('.scale');
	const inside = $('.scale > div');
	const frame = $('.scale .window');
	const tag = $('.scale .tag');
	const marks = $('.scale .marks');
	const ticks = inside.querySelector('svg')!;

	interface Hung {
		picture: Entry;
		i: number;
		bay: Bay;
		row: number;
		left: number;
		top: number;
		width: number;
		el?: HTMLElement;
	}
	let hung: Hung[] = [];
	let picked = -1;
	let hovering = false;
	const geo = { width: 0, full: 0, rem: 16, rows: 1, row: 0, screen: 0, scale: 1, track: 0, window: 0 };

	const pack = () => {
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		const width = stage.clientWidth;
		const gap = 0.6 * rem;
		const head = 2.4 * rem;
		const free = innerHeight - 170 - head;
		const wideOf = ({ ratio }: Entry, tall: number) => clamp(tall * ratio, 4.5 * rem, width * 0.92);
		const long = (tall: number) => shown.reduce((sum, picture) => sum + wideOf(picture, tall) + gap, 0);
		// As many rows as the pictures need and the screen shows whole. A phone on its side gets one.
		const low = 9.5 * rem;
		const high = clamp(width * 0.42, low, 16 * rem);
		const most = clamp(Math.floor(free / (low + gap)), 1, innerHeight >= 1100 || width < 40 * rem ? 3 : 2);
		const wanted = clamp(Math.round(long(Math.min(high, 12 * rem)) / (width * 1.6)), 1, most);
		const tall = Math.round(wanted > 1 ? clamp(free / wanted - gap, low, high) : clamp(innerHeight * 0.5, low, width < 40 * rem ? Math.max(high, width * 0.62) : 21 * rem));
		Object.assign(geo, { width, rem, rows: wanted, row: tall, screen: innerHeight });
		hung = [];
		let start = 0;
		for (const bay of bays) {
			const ends = Array<number>(wanted).fill(rem);
			bay.x = start;
			for (const picture of bay.pictures) {
				const row = ends.indexOf(Math.min(...ends));
				const its = Math.round(wideOf(picture, tall));
				hung.push({ picture, i: hung.length, bay, row, left: start + ends[row], top: head + row * (tall + gap), width: its });
				ends[row] += its + gap;
			}
			bay.width = Math.ceil(Math.max(Math.max(...ends) + rem - gap, Math.min(width - rem, (bay.name.length * 0.62 + 4.4) * rem)));
			start += bay.width;
		}
		geo.full = Math.max(start, width);
		run.style.width = `${geo.full}px`;
		run.style.height = `${head + wanted * (tall + gap) + gap * 0.7}px`;
		run.style.setProperty('--seen', `${width - rem / 2}px`);
	};
	/** Only what's near the view is on the page, in order, for the Tab key and for screen readers. */
	const mount = (from: number, to: number) => {
		for (const its of hung) {
			if (its.el || its.left + its.width < from || its.left > to) continue;
			const { slug, title, alt, kind, thumb, mat, color } = its.picture;
			const el = make('a', 'pic');
			el.href = picturePath(slug);
			el.draggable = false;
			el.tabIndex = its.i === picked ? 0 : -1;
			Object.assign(el.dataset, { picture: slug, i: String(its.i), kind });
			el.toggleAttribute('data-picked', its.i === picked);
			el.ariaLabel = `${title}. ${KINDS[kind].one}. ${alt === title ? '' : alt}`;
			el.style.cssText = `left:${its.left}px;top:${its.top}px;width:${its.width}px;height:${geo.row}px`;
			el.style.backgroundColor = mat ?? color;
			const img = Object.assign(new Image(), { alt: '', decoding: 'async', draggable: false });
			img.onload = () => el.setAttribute('data-in', '');
			img.onerror = () => img.remove();
			img.src = thumb;
			const name = make('span', '', title);
			name.dir = 'auto';
			el.append(img, name);
			its.el = el;
			run.insertBefore(el, hung.slice(its.i + 1).find((other) => other.el)?.el ?? null);
		}
	};
	const drawWall = (from = 0) => {
		picked = -1;
		inspect.style.minHeight = '';
		const empty = shown.length === 0;
		wall.toggleAttribute('data-empty', empty);
		inspect.hidden = empty;
		if (empty) {
			hung = [];
			ruler.hidden = true;
			run.style.width = run.style.height = '';
			const box = make('div', 'nothing');
			const elsewhere = all.filter((picture) => fits(picture, { ...none, q: state.q })).length;
			box.append(make('b', '', state.q.trim() ? `No image matches “${state.q.trim()}”${elsewhere ? ' with these filters' : ''}` : 'No image has all of these filters'));
			const choices = make('div', '');
			const offer = (text: string, act: () => void) => {
				const button = make('button', 'bp-button', text);
				button.type = 'button';
				button.addEventListener('click', act);
				choices.append(button);
			};
			if (elsewhere) offer(`Look in every image (${count(elsewhere)})`, () => refresh({ ...none, q: state.q }));
			offer('Show every image', clearAll);
			box.append(choices);
			run.replaceChildren(box);
			where.textContent = 'Nothing here';
			return;
		}
		pack();
		run.replaceChildren(
			...bays.map((bay) => {
				const section = make('div', 'bay');
				section.style.cssText = `left:${bay.x}px;width:${bay.width}px`;
				const heading = make('h3', '', bay.name);
				heading.dir = 'auto';
				heading.append(' ', make('small', 'bp-count', count(bay.pictures.length)));
				section.append(heading);
				return section;
			}),
		);
		stage.scrollLeft = from > 0 ? hung[Math.min(from, hung.length - 1)].left - geo.rem : 0;
		drawRuler();
		slid();
		pick(first());
	};
	const first = () => {
		const i = hung.findIndex(({ left, width }) => left + width * 0.6 > stage.scrollLeft);
		return i < 0 ? hung.length - 1 : i;
	};
	/* Each mark on the ruler has the color of its picture. */
	const drawRuler = () => {
		const every = geo.full <= stage.clientWidth + 2;
		wall.toggleAttribute('data-fits', every);
		ruler.hidden = every;
		if (every) return;
		geo.track = inside.clientWidth;
		geo.scale = geo.track / geo.full;
		const { scale, rows, rem } = geo;
		ticks.innerHTML = hung
			.map(({ picture: { kind, color, mat }, left, width }) => {
				const tall = kind === 'photo' ? 30 : kind === 'saved' ? 14 : 22;
				return `<rect x="${((left + width * 0.15) * scale).toFixed(1)}" width="${Math.max(1.6, (width * 0.7 * scale) / rows).toFixed(1)}" height="${tall}" style="fill:${kind === 'diagram' && mat ? 'var(--link)' : escape(color)}"/>`;
			})
			.join('');
		let free = -1;
		marks.replaceChildren(
			...bays.flatMap((bay) => {
				const name = bay.name.length > 14 ? bay.name.split(' ')[0] : bay.name;
				const x = bay.x * scale;
				const needs = name.length * 0.5 * rem + 12;
				if (x < free || x + needs > geo.track) return [];
				free = x + needs;
				const button = make('button', '', name);
				button.type = 'button';
				button.tabIndex = -1;
				button.dataset.x = String(bay.x);
				button.style.left = `${x.toFixed(1)}px`;
				return button;
			}),
		);
	};
	const slid = () => {
		if (hung.length === 0) return;
		const left = stage.scrollLeft;
		const width = stage.clientWidth;
		const from = first();
		let to = from;
		mount(left - width, left + width * 2);
		for (let i = from; i < hung.length && hung[i].left < left + width * 1.9; i++) if (hung[i].left + hung[i].width * 0.4 < left + width) to = i;
		where.textContent = from === 0 && to === hung.length - 1 ? plural(hung.length) : `${count(from + 1)}–${count(to + 1)} of ${count(hung.length)}`;
		back.disabled = left < 4;
		on.disabled = left + width > geo.full - 4;
		const most = geo.full - width;
		geo.window = Math.max(18, width * geo.scale);
		frame.style.width = `${geo.window}px`;
		frame.style.translate = `${most > 0 ? (left / most) * (geo.track - geo.window) : 0}px`;
		ruler.ariaValueNow = String(most > 0 ? Math.round((left / most) * 100) : 0);
		ruler.setAttribute('aria-valuetext', `${hung[from].bay.name}, image ${from + 1} of ${hung.length}`);
		state.at = from;
		if (!hovering && !run.contains(document.activeElement) && (picked < from || picked > to)) pick(from);
	};
	const pick = (i: number) => {
		const its = hung[i];
		if (!its) return;
		const before = hung[picked]?.el;
		before?.removeAttribute('data-picked');
		if (before) before.tabIndex = -1;
		if (its.el) {
			its.el.setAttribute('data-picked', '');
			its.el.tabIndex = 0;
		}
		if (i === picked) return;
		picked = i;
		const { slug, title, kind, date, place, set, caption, tags, credit } = its.picture;
		const text = make('div', '');
		const facts = make('p', 'facts bp-facts');
		facts.append(...[KINDS[kind].one, dateOf(date), place, !place?.includes(set ?? '') && set].filter(Boolean).map((fact) => make('span', '', String(fact))));
		const name = make('p', 'title', title);
		name.dir = 'auto';
		text.append(facts, name);
		if (caption) {
			const words = make('p', 'take');
			words.dir = 'auto';
			words.innerHTML = caption;
			text.append(words);
		} else if (tags.length > 0) {
			const words = make('p', 'take');
			words.innerHTML = tags.map((its) => `<a class="bp-link bp-hash" href="${tagPath(its)}">#${escape(its)}</a>`).join(' ');
			text.append(words);
		}
		if (credit) text.append(make('p', 'by', `By ${credit.name}`));
		const open = make('a', 'bp-button main', 'Open');
		open.href = picturePath(slug);
		open.dataset.picture = slug;
		inspect.replaceChildren(text, open);
		// It grows for a long caption but never shrinks back, so nothing below jumps while you slide.
		if (inspect.offsetHeight > (parseFloat(inspect.style.minHeight) || 0)) inspect.style.minHeight = `${inspect.offsetHeight}px`;
	};

	/* ---------- Sliding ---------- */
	const hand = draggable(stage);
	const slideTo = (left: number) => {
		hand.stop();
		const far = Math.abs(left - stage.scrollLeft) > stage.clientWidth * 3;
		stage.scrollTo({ left, behavior: far ? 'instant' : smooth() });
	};
	const turn = (way: number) => {
		const goal = stage.scrollLeft + way * stage.clientWidth * 0.85;
		if (goal <= 0) return slideTo(0);
		const its = hung.find(({ left }) => left >= goal);
		slideTo(its ? its.left - geo.rem : geo.full);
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
	const picAt = (e: Event) => (e.target as Element).closest<HTMLElement>('.pic');
	run.addEventListener('pointerover', (e) => {
		const its = picAt(e);
		if (!its || e.pointerType !== 'mouse' || hand.moved) return;
		hovering = true;
		pick(Number(its.dataset.i));
	});
	stage.addEventListener('pointerleave', () => (hovering = false));
	run.addEventListener('focusin', (e) => {
		const its = picAt(e);
		if (its) pick(Number(its.dataset.i));
	});
	const focusOn = (i: number) => {
		const its = hung[i];
		mount(its.left, its.left + its.width);
		its.el!.focus({ preventScroll: true });
		if (its.left < stage.scrollLeft + 8) slideTo(its.left - geo.rem);
		else if (its.left + its.width > stage.scrollLeft + stage.clientWidth - 8) slideTo(its.left + its.width + geo.rem - stage.clientWidth);
	};
	run.addEventListener('keydown', (e) => {
		const el = picAt(e);
		if (!el || e.metaKey || e.ctrlKey || e.altKey) return;
		const here = hung[Number(el.dataset.i)];
		const middle = ({ left, width }: Hung) => left + width / 2;
		const beside = (way: number) => {
			for (let i = here.i + way; hung[i]; i += way) if (hung[i].row === here.row) return i;
			return here.i;
		};
		const across = (row: number) => {
			if (geo.rows < 2) return;
			const its = hung.filter((other) => other.row === row);
			return its.length > 0 ? its.reduce((best, other) => (Math.abs(middle(other) - middle(here)) < Math.abs(middle(best) - middle(here)) ? other : best)).i : here.i;
		};
		const moves: Record<string, () => number | undefined> = {
			ArrowRight: () => beside(1),
			ArrowLeft: () => beside(-1),
			// With one row, up and down still scroll the page.
			ArrowDown: () => across(here.row + 1),
			ArrowUp: () => across(here.row - 1),
			Home: () => 0,
			End: () => hung.length - 1,
		};
		const to = moves[e.key]?.();
		if (to === undefined) return;
		e.preventDefault();
		focusOn(to);
	});

	/* ---------- The ruler: press it, drag it, or use the arrow keys ---------- */
	let hold: number | undefined;
	const along = (e: PointerEvent) => e.clientX - inside.getBoundingClientRect().left;
	const say = (e: PointerEvent) => {
		const x = clamp(along(e), 0, geo.track);
		const its = hung.find(({ left, width }) => left + width > x / geo.scale) ?? hung.at(-1)!;
		tag.hidden = false;
		tag.textContent = `${its.bay.name}: ${its.picture.title}`;
		tag.style.left = `${clamp(x - tag.offsetWidth / 2, 0, geo.track - tag.offsetWidth)}px`;
	};
	const pull = (x: number) => {
		hand.stop();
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
		const to = { ArrowRight: at + geo.rows, ArrowUp: at + geo.rows, ArrowLeft: at - geo.rows, ArrowDown: at - geo.rows, Home: 0, End: hung.length - 1 }[e.key];
		if (to !== undefined) slideTo(hung[clamp(to, 0, hung.length - 1)].left - geo.rem);
		else if (e.key === 'PageDown' || e.key === 'PageUp') turn(e.key === 'PageDown' ? 1 : -1);
		else return;
		e.preventDefault();
	});

	/* ---------- The index, a page at a time ---------- */
	const index = $('.bp-image-index');
	const pager = $('.bp-pager');
	const drawIndex = (way = 0) => {
		const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
		state.page = clamp(state.page, 1, pages);
		const from = (state.page - 1) * PER_PAGE;
		list.replaceChildren(...shown.slice(from, from + PER_PAGE).flatMap(({ slug }) => rows.get(slug) ?? []));
		index.hidden = shown.length === 0;
		pager.hidden = pages < 2;
		if (pages > 1) {
			$('[data-range]').textContent = `${count(from + 1)}–${count(Math.min(from + PER_PAGE, shown.length))} of ${count(shown.length)}`;
			$('[data-pages]').textContent = `Page ${state.page} of ${pages}`;
			$<HTMLButtonElement>('[data-turn="-1"]').disabled = state.page === 1;
			$<HTMLButtonElement>('[data-turn="1"]').disabled = state.page === pages;
		}
		if (way && !calm.matches) list.animate([{ translate: `${way * 28}px`, opacity: 0.3 }, {}], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
	};
	for (const button of pager.querySelectorAll<HTMLElement>('[data-turn]')) {
		button.addEventListener('click', () => {
			const way = Number(button.dataset.turn);
			state.page += way;
			play('pageTurned');
			drawIndex(way);
			keep();
			index.scrollIntoView({ block: 'start', behavior: smooth() });
		});
	}

	/* ---------- Everything together ---------- */
	const refresh = (change: Partial<typeof state>) => {
		Object.assign(state, { page: 1, at: 0 }, change);
		hang();
		drawFinder();
		drawWall();
		drawIndex();
		keep();
		// A link to one hashtag stays true to what's shown.
		const only = state.tags.length === 1 ? `?tag=${encodeURIComponent(state.tags[0])}` : '';
		if (location.search !== only) {
			try {
				history.replaceState(history.state, '', location.pathname + only);
			} catch {
				// Opened as a file.
			}
		}
	};
	const clearAll = () => refresh(none);
	finder.addEventListener('click', (e) => {
		const button = (e.target as Element).closest<HTMLElement>('button[aria-pressed]');
		if (!button) return;
		const { kind, set, tag } = button.dataset;
		if (tag !== undefined) refresh({ tags: state.tags.includes(tag) ? state.tags.filter((other) => other !== tag) : [...state.tags, tag] });
		else if (kind !== undefined) refresh({ kind: state.kind === kind ? '' : kind });
		else if (set !== undefined) refresh({ set: state.set === set ? '' : set });
	});
	sorting.addEventListener('change', () => refresh({ sort: sorting.value as Sort }));
	used?.addEventListener('change', () => refresh({ used: used.checked }));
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
		if (shown.length > 0 && search.value.trim()) focusOn(0);
	});
	bind(
		'searchImages',
		() => {
			search.focus();
			search.select();
		},
		() => !finder.hidden,
	);
	// The large map starts at the newest place on the wall.
	gallery.querySelector('[data-map]')?.addEventListener('click', () => {
		const its = shown.find(({ at }) => at) ?? all.find(({ at }) => at)!;
		openPicture(its.slug, { map: true }).catch(() => (location.href = picturePath(its.slug)));
	});

	hang();
	drawFinder();
	drawWall(state.at);
	drawIndex();
	gallery.setAttribute('data-ready', '');
	new ResizeObserver(() => {
		if (stage.clientWidth && Math.abs(stage.clientWidth - geo.width) > 1) drawWall(state.at);
	}).observe(stage);
	addEventListener('resize', () => {
		// A phone's address bar coming and going isn't a new screen.
		if (Math.abs(innerHeight - geo.screen) > 140) drawWall(state.at);
	});
}
