// Slides and PDFs on a page. The browser does the sliding, so a finger, a trackpad, the arrows and the
// ruler all move the same row. The pages of a PDF are drawn by deck-pdf.ts, which only comes when it's used.
import { NONE } from '../lib/deck-html';
import { along } from './along';
import { announce, copy } from './copy';
import { tell } from './note';

export type Pages = Awaited<ReturnType<typeof import('./deck-pdf')['openPdf']>>;
interface Stroke {
	t: 'pen' | 'mark' | 'box';
	p: [number, number][];
}
type Tool = Stroke['t'] | 'rub';
type Ink = Record<string, Stroke[]>;

const part = <T extends HTMLElement>(of: Element, name: string) => of.querySelector<T>(name)!;
const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));
const ZOOMS = [1, 1.5, 2, 3];

/* ---------- Kept in this browser ---------- */
const recall = (key: string): Ink => {
	try {
		return (JSON.parse(localStorage.getItem(key) ?? '{}') as Ink | null) ?? {};
	} catch {
		return {};
	}
};
const keep = (key: string, ink: Ink) => {
	try {
		if (Object.keys(ink).length > 0) localStorage.setItem(key, JSON.stringify(ink));
		else localStorage.removeItem(key);
		return true;
	} catch {
		return false;
	}
};

const drawn = (strokes: Stroke[] = []) =>
	strokes
		.map(({ t, p }) => {
			if (t !== 'box') return `<path class="${t}" d="M${p.map((at) => at.join(' ')).join('L')}${p.length === 1 ? 'h.1' : ''}"/>`;
			const [[x, y], [to, down]] = [p[0], p[1] ?? p[0]];
			return `<rect class="pen" x="${Math.min(x, to)}" y="${Math.min(y, down)}" width="${Math.abs(to - x)}" height="${Math.abs(down - y)}"/>`;
		})
		.join('');
/** Whether a stroke goes near a point, in thousandths of the page's width. */
const near = ({ t, p }: Stroke, x: number, y: number) => {
	const [[ax, ay], [bx, by]] = [p[0], p[1] ?? p[0]];
	const line = t === 'box' ? [[ax, ay], [bx, ay], [bx, by], [ax, by], [ax, ay]] : p;
	return line.some(([a, b], i) => {
		if (i === 0) return Math.hypot(a - x, b - y) < 16;
		const [c, d] = line[i - 1];
		const long = (a - c) ** 2 + (b - d) ** 2;
		const k = long ? clamp(((x - c) * (a - c) + (y - d) * (b - d)) / long, 0, 1) : 0;
		return Math.hypot(c + k * (a - c) - x, d + k * (b - d) - y) < 16;
	});
};

/** A slide with too much on it is set smaller, until it fits. */
const fit = (slide: HTMLElement) => {
	const inside = slide.querySelector<HTMLElement>('.in');
	if (!inside || slide.clientHeight === 0) return;
	inside.style.zoom = '';
	for (let size = 0.95; size > 0.4 && (inside.scrollHeight > inside.clientHeight + 1 || inside.scrollWidth > inside.clientWidth + 1); size -= 0.05) inside.style.zoom = String(size);
};

export interface Deck {
	root: HTMLElement;
	go: (n: number, slowly?: boolean) => void;
	readonly n: number;
	readonly count: number;
}
const decks = new Map<Element, Deck>();
export const deckOf = (root: Element | null) => (root ? decks.get(root) : undefined);

export function start(root: HTMLElement) {
	const { id = '', thing = 'slide', pdf } = root.dataset;
	const stage = part(root, '.stage');
	const pages = [...stage.querySelectorAll<HTMLElement>(':scope > ol > li')];
	const papers = pages.map((page) => part(page, '.pg'));
	const bar = root.querySelector<HTMLElement>('.bp-along');
	const menu = part(root, '.menu');
	const pens = part(root, '.pens');
	const finder = part<HTMLFormElement>(root, '.find');
	const button = (act: string) => root.querySelector<HTMLButtonElement>(`[data-do='${act}']`);
	const press = (act: string, on: boolean) => button(act)?.setAttribute('aria-pressed', String(on));
	let now = 0;
	let tool: Tool | '' = '';
	let zoom = 1;
	const inGrid = () => root.hasAttribute('data-grid');

	/* ---------- Where you are ---------- */
	const note = root.querySelector<HTMLElement>('.bp-mine:not(.read)');
	const turned = (to: number) => {
		now = to;
		const { name = '', note: said } = pages[now].dataset;
		part(root, '[data-n]').textContent = String(now + 1);
		part(root, '[data-called]').textContent = name;
		if (note) {
			part(note, '.peek').textContent = said ?? '';
			part(note, '.note p').textContent = said ?? NONE;
			note.toggleAttribute('data-none', !said);
		}
		pages.forEach((page, i) => {
			// Tab stays on the page you can see.
			page.inert = !inGrid() && i !== now;
			page.toggleAttribute('data-now', i === now);
		});
		if (pdf && now > 0) void wake();
		root.dispatchEvent(new CustomEvent('turned', { detail: now + 1, bubbles: true }));
	};
	const row = bar
		? along({
				stage,
				bar,
				stops: () => pages.map((page) => page.offsetLeft - pages[0].offsetLeft),
				on: () => !inGrid(),
				drags: () => !tool && zoom === 1,
				called: (i) => pages[i].dataset.name!,
				turned,
			})
		: undefined;
	if (!row) turned(0);
	const go = (n: number, slowly = false) => {
		grid(false);
		row?.go(n - 1, slowly);
	};

	/* ---------- A PDF ---------- */
	let opening: Promise<Pages | undefined> | undefined;
	const wake = () => {
		if (!pdf) return Promise.resolve(undefined);
		opening ??= import('./deck-pdf')
			.then(({ openPdf }) => openPdf(pdf, papers))
			.catch((error) => {
				console.error(error);
				opening = undefined;
				root.setAttribute('data-failed', '');
				tell('The PDF didn’t open. Check your connection, or open it from More.');
				return undefined;
			});
		return opening;
	};
	if (pdf) for (const kind of ['pointerenter', 'pointerdown', 'focusin']) root.addEventListener(kind, () => void wake(), { once: true });

	/* ---------- All of them at once ---------- */
	const grid = (on: boolean) => {
		if (on === inGrid()) return;
		if (on) pick('');
		if (on && zoom > 1) enlarge(1);
		const was = now;
		root.toggleAttribute('data-grid', on);
		press('all', on);
		for (const page of pages) page.inert = !on && page !== pages[was];
		if (on) {
			void wake();
			stage.scrollTo({ top: pages[was].offsetTop - 16, behavior: 'instant' });
		} else row?.go(was, false);
	};
	for (const [i, page] of pages.entries()) {
		part(page, '.pick').addEventListener('click', (e) => {
			e.preventDefault();
			now = i;
			go(i + 1);
			stage.focus({ preventScroll: true });
			root.scrollIntoView({ block: 'nearest', behavior: 'instant' });
		});
	}

	/* ---------- Bigger, for the small print of a PDF ---------- */
	const enlarge = (to: number) => {
		zoom = to;
		root.toggleAttribute('data-zoomed', zoom > 1);
		root.style.setProperty('--zoom', String(zoom));
		const next = ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length];
		const word = button('zoom')?.querySelector('span');
		if (word) word.textContent = next === 1 ? 'Fit' : 'Bigger';
		button('zoom')?.classList.toggle('on', zoom > 1);
		const page = pages[now];
		page.scrollLeft = (page.scrollWidth - page.clientWidth) / 2;
		void wake().then((pages) => pages?.again());
	};

	/* ---------- Drawing. Points are thousandths of the page's width, so they fit every size. ---------- */
	const key = `tb-ink:${id}`;
	let ink = recall(key);
	const inkOn = (i: number) => {
		const sheet = papers[i].querySelector('.ink')!;
		sheet.innerHTML = drawn(ink[i + 1]);
		bar?.querySelectorAll('i')[i]?.toggleAttribute('data-ink', Boolean(ink[i + 1]?.length));
	};
	papers.forEach((_, i) => inkOn(i));
	const pick = (to: Tool | '') => {
		tool = to;
		root.toggleAttribute('data-drawing', Boolean(tool));
		pens.hidden = !tool;
		press('draw', Boolean(tool));
		for (const pen of pens.querySelectorAll<HTMLElement>('[data-pen]')) pen.setAttribute('aria-pressed', String(pen.dataset.pen === tool));
	};
	const kept = (i: number) => {
		if (!ink[i + 1]?.length) delete ink[i + 1];
		inkOn(i);
		if (!keep(key, ink)) tell('This browser has no room to keep it, so it goes when you leave.');
	};
	let stroke: Stroke | 'rub' | undefined;
	let on = 0;
	const point = ({ clientX, clientY }: { clientX: number; clientY: number }): [number, number] => {
		const box = papers[on].getBoundingClientRect();
		return [((clientX - box.left) / box.width) * 1000, ((clientY - box.top) / box.width) * 1000].map((n) => Math.round(n * 10) / 10) as [number, number];
	};
	const rub = (e: PointerEvent) => {
		const [x, y] = point(e);
		ink[on + 1] = (ink[on + 1] ?? []).filter((one) => !near(one, x, y));
		inkOn(on);
	};
	stage.addEventListener(
		'pointerdown',
		(e) => {
			if (!tool || e.button !== 0 || !e.isPrimary) return;
			on = papers.findIndex((paper) => paper.contains(e.target as Node));
			if (on < 0) return;
			e.preventDefault();
			stage.setPointerCapture(e.pointerId);
			if (tool === 'rub') {
				stroke = 'rub';
				rub(e);
				return;
			}
			stroke = { t: tool, p: [point(e)] };
			(ink[on + 1] ??= []).push(stroke);
			inkOn(on);
		},
		{ capture: true },
	);
	stage.addEventListener('pointermove', (e) => {
		if (!stroke) return;
		if (stroke === 'rub') return rub(e);
		if (stroke.t === 'box') stroke.p[1] = point(e);
		else {
			for (const one of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
				const to = point(one);
				const from = stroke.p.at(-1)!;
				if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 2) stroke.p.push(to);
			}
		}
		inkOn(on);
	});
	const lift = () => {
		if (!stroke) return;
		if (stroke !== 'rub' && stroke.t === 'box' && !stroke.p[1]) ink[on + 1].pop();
		stroke = undefined;
		kept(on);
	};
	stage.addEventListener('pointerup', lift);
	stage.addEventListener('pointercancel', lift);

	/* ---------- Finding a word ---------- */
	const field = part<HTMLInputElement>(finder, 'input');
	const found = part(finder, '[role=status]');
	let hits: number[] = [];
	let texts: string[] | undefined;
	let asked = '';
	const lit = () => {
		if (!('highlights' in CSS)) return;
		CSS.highlights.delete('bp-found');
		if (asked.length < 2) return;
		const ranges: Range[] = [];
		for (const paper of papers) {
			const walk = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
			for (let text = walk.nextNode() as Text | null; text; text = walk.nextNode() as Text | null) {
				const words = text.data.toLowerCase();
				for (let at = words.indexOf(asked); at >= 0; at = words.indexOf(asked, at + asked.length)) {
					const range = new Range();
					range.setStart(text, at);
					range.setEnd(text, at + asked.length);
					ranges.push(range);
				}
			}
		}
		if (ranges.length > 0) CSS.highlights.set('bp-found', new Highlight(...ranges));
	};
	const find = async () => {
		asked = field.value.trim().toLowerCase();
		const mine = asked;
		if (asked.length < 2) hits = [];
		else {
			texts ??= pdf ? await (await wake())?.texts() : pages.map((page) => `${papers[pages.indexOf(page)].textContent} ${page.dataset.note ?? ''}`.toLowerCase());
			if (mine !== asked || !texts) return;
			hits = texts.flatMap((text, i) => (text.includes(asked) ? [i] : []));
		}
		bar?.querySelectorAll('i').forEach((mark, i) => mark.toggleAttribute('data-hit', hits.includes(i)));
		found.textContent = asked.length < 2 ? '' : hits.length === 0 ? 'Not found' : `On ${hits.length} ${thing}${hits.length === 1 ? '' : 's'}`;
		if (hits.length > 0 && !hits.includes(now)) go((hits.find((i) => i > now) ?? hits[0]) + 1);
		lit();
	};
	const hop = (way: 1 | -1) => {
		if (hits.length === 0) return;
		const to = way > 0 ? (hits.find((i) => i > now) ?? hits[0]) : (hits.findLast((i) => i < now) ?? hits.at(-1)!);
		go(to + 1);
	};
	field.addEventListener('input', () => void find());
	finder.addEventListener('submit', (e) => {
		e.preventDefault();
		hop(1);
	});
	root.addEventListener('drawnpage', lit);

	/* ---------- Full screen. Where a browser can't, as on an iPhone, it fills the window. ---------- */
	let quiet = 0;
	const stir = () => {
		if (!root.hasAttribute('data-full')) return;
		root.removeAttribute('data-quiet');
		clearTimeout(quiet);
		quiet = window.setTimeout(() => root.toggleAttribute('data-quiet', !part(root, '.where').matches(':focus-within:has(:focus-visible), :hover')), 2600);
	};
	const show = async (full: boolean) => {
		if (full === root.hasAttribute('data-full')) return;
		if (full) {
			grid(false);
			pick('');
			if (zoom > 1) enlarge(1);
		}
		const was = now;
		root.toggleAttribute('data-full', full);
		document.documentElement.toggleAttribute('data-deck-full', full);
		if (full) {
			try {
				await root.requestFullscreen();
				// A phone held upright turns the slide on its side, where it's allowed.
				if (Number(root.style.getPropertyValue('--r')) > 1) await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.('landscape');
			} catch {
				// It fills the window instead, or stays upright.
			}
			if (matchMedia('(hover: hover)').matches) tell('A click or an arrow key goes on. Esc leaves.');
			stir();
		} else {
			clearTimeout(quiet);
			for (const name of ['data-quiet', 'data-dark', 'data-pointer']) root.removeAttribute(name);
			if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
		}
		stage.focus({ preventScroll: true });
		row?.go(was, false);
		if (!full) root.scrollIntoView({ block: 'nearest', behavior: 'instant' });
	};
	document.addEventListener('fullscreenchange', () => {
		if (!document.fullscreenElement && root.hasAttribute('data-full')) void show(false);
	});
	root.addEventListener('pointermove', (e) => {
		root.style.setProperty('--x', `${e.clientX}px`);
		root.style.setProperty('--y', `${e.clientY}px`);
		if (e.pointerType === 'mouse') stir();
	});
	let touch = false;
	stage.addEventListener('pointerdown', ({ pointerType }) => (touch = pointerType === 'touch'));
	stage.addEventListener('click', ({ clientX, target }) => {
		if (!root.hasAttribute('data-full') || (target as Element).closest('a')) return;
		if (touch) {
			if (root.hasAttribute('data-quiet')) stir();
			else root.setAttribute('data-quiet', '');
		} else if (!getSelection()?.toString()) row?.go(now + (clientX > innerWidth / 3 ? 1 : -1), true);
	});

	/* ---------- Saving: through the printer, so the words stay words ---------- */
	const save = () => {
		const box = document.createElement('div');
		const css = document.createElement('style');
		const title = document.title;
		box.className = 'bp-deck-print';
		css.textContent = `@page{size:${thing === 'page' ? '210mm 297mm' : '320mm 180mm'};margin:0}`;
		for (const paper of papers) box.append(paper.cloneNode(true));
		document.head.append(css);
		document.body.append(box);
		document.documentElement.toggleAttribute('data-deck-prints', true);
		document.title = root.dataset.name!;
		addEventListener(
			'afterprint',
			() => {
				box.remove();
				css.remove();
				document.documentElement.removeAttribute('data-deck-prints');
				document.title = title;
			},
			{ once: true },
		);
		print();
	};

	/* ---------- What the buttons do ---------- */
	const more = (open: boolean) => {
		menu.hidden = !open;
		button('more')!.setAttribute('aria-expanded', String(open));
		if (open) menu.querySelector<HTMLElement>('button, a')!.focus({ preventScroll: true });
	};
	const acts: Record<string, () => unknown> = {
		all: () => grid(!inGrid()),
		find() {
			finder.hidden = !finder.hidden;
			button('find')!.setAttribute('aria-expanded', String(!finder.hidden));
			if (finder.hidden) {
				finder.reset();
				void find();
			} else field.focus();
		},
		zoom() {
			grid(false);
			enlarge(ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length]);
		},
		draw() {
			if (root.querySelector('.ink[data-turned]')) return tell('Turn it back up to draw on it.');
			grid(false);
			if (zoom > 1) enlarge(1);
			pick(tool ? '' : 'pen');
		},
		show: () => show(!root.hasAttribute('data-full')),
		more: () => more(Boolean(menu.hidden)),
		async link() {
			const url = new URL(location.href);
			url.hash = pages[now].id;
			tell((await copy(url.href)) ? 'Link copied.' : 'Your browser blocked copying.');
		},
		save,
		async turn() {
			pick('');
			(await wake())?.turn();
		},
		dim() {
			press('dim', root.toggleAttribute('data-dim'));
		},
		async rehearse() {
			const { rehearse } = await import('./rehearse');
			rehearse(deck, papers, pages);
		},
		'hit-back': () => hop(-1),
		undo() {
			if (!ink[now + 1]?.length) return tell('Nothing is drawn here.');
			ink[now + 1].pop();
			kept(now);
		},
		clear() {
			if (!ink[now + 1]?.length) return tell('Nothing is drawn here.');
			const [was, at] = [ink[now + 1], now];
			delete ink[at + 1];
			kept(at);
			// The same button puts it back, until something else is drawn.
			const label = button('clear')!.querySelector('span')!;
			label.textContent = 'Put back';
			back = () => {
				ink[at + 1] = [...was, ...(ink[at + 1] ?? [])];
				kept(at);
			};
			clearTimeout(forget);
			forget = window.setTimeout(() => {
				back = undefined;
				label.textContent = 'Clear';
			}, 6000);
		},
	};
	let back: (() => void) | undefined;
	let forget = 0;
	root.addEventListener('click', (e) => {
		const pressed = (e.target as Element).closest<HTMLElement>('[data-do], [data-pen]');
		if (!pressed) return;
		const { do: act, pen } = pressed.dataset;
		if (pen) return pick(tool === pen ? '' : (pen as Tool));
		if (act === 'clear' && back) {
			back();
			back = undefined;
			clearTimeout(forget);
			pressed.querySelector('span')!.textContent = 'Clear';
			return;
		}
		if (menu.contains(pressed)) {
			more(false);
			button('more')!.focus({ preventScroll: true });
		}
		void acts[act!]?.();
	});
	document.addEventListener('pointerdown', ({ target }) => {
		if (!menu.hidden && !menu.contains(target as Node) && !button('more')!.contains(target as Node)) more(false);
	});

	/* ---------- Keys, while the slides are in use ---------- */
	const KEYS: Record<string, string> = { f: 'show', g: 'all', d: 'draw', '/': 'find' };
	root.addEventListener('keydown', (e) => {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const full = root.hasAttribute('data-full');
		const target = e.target as HTMLElement;
		const done = () => {
			e.preventDefault();
			e.stopPropagation();
		};
		if (e.key === 'Escape') {
			if (!menu.hidden) {
				more(false);
				button('more')!.focus();
			} else if (tool) pick('');
			else if (!finder.hidden) {
				acts.find();
				stage.focus({ preventScroll: true });
			} else if (inGrid()) grid(false);
			else if (full) void show(false);
			else return;
			return done();
		}
		if (target.matches('input')) return;
		if (menu.contains(target)) {
			if (!/^Arrow(Up|Down)$/.test(e.key)) return;
			const all = [...menu.children] as HTMLElement[];
			all[(all.indexOf(target) + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
			return done();
		}
		const letter = e.key.length === 1 ? e.key.toLowerCase() : e.key;
		if (!e.shiftKey && KEYS[letter] && button(KEYS[letter])) {
			void acts[KEYS[letter]]();
			return done();
		}
		if (full && (letter === 'b' || letter === '.')) return root.toggleAttribute('data-dark'), done();
		if (full && letter === 'l') return root.toggleAttribute('data-pointer'), done();
		const onStage = target === stage || (full && !target.matches('[role=slider], button'));
		if (!onStage || inGrid() || zoom > 1) return;
		const to = { ArrowRight: now + 1, PageDown: now + 1, ArrowLeft: now - 1, PageUp: now - 1, Home: 0, End: pages.length - 1, ...(full && { ArrowDown: now + 1, ArrowUp: now - 1, Enter: now + 1, ' ': now + (e.shiftKey ? -1 : 1) }) }[e.key];
		if (to === undefined) return;
		row?.go(to, false);
		done();
	});

	/* ---------- Pointing at the ruler shows what's there ---------- */
	const scale = bar?.querySelector<HTMLElement>('.scale');
	if (scale && matchMedia('(hover: hover)').matches) {
		const peek = document.createElement('div');
		peek.className = 'over';
		peek.hidden = true;
		peek.ariaHidden = 'true';
		const line = part(scale, 'span');
		let at = -1;
		scale.addEventListener('pointermove', (e) => {
			if (e.pointerType !== 'mouse') return;
			const box = line.getBoundingClientRect();
			const to = clamp(Math.round(((e.clientX - box.left) / box.width) * (pages.length - 1)), 0, pages.length - 1);
			peek.hidden = false;
			peek.style.left = `${clamp(((to / (pages.length - 1)) * box.width), 72, Math.max(72, box.width - 72))}px`;
			if (to === at) return;
			at = to;
			const small = papers[to].cloneNode(true) as HTMLElement;
			// A copied canvas is empty.
			papers[to].querySelectorAll('canvas').forEach((canvas, i) => small.querySelectorAll('canvas')[i].getContext('2d')?.drawImage(canvas, 0, 0));
			const name = document.createElement('p');
			name.textContent = `${to + 1}. ${pages[to].dataset.name}`;
			peek.style.setProperty('--r', pages[to].style.getPropertyValue('--r'));
			peek.replaceChildren(small, name);
		});
		scale.addEventListener('pointerleave', () => (peek.hidden = true));
		line.append(peek);
	}

	/* ---------- Ready ---------- */
	const refit = () => papers.forEach((paper) => paper.firstElementChild && fit(paper.firstElementChild as HTMLElement));
	if (!pdf) {
		// Once it can be seen: the paper beside the slides starts out hidden.
		const seen = new ResizeObserver(() => {
			if (stage.clientWidth === 0) return;
			seen.disconnect();
			void document.fonts.ready.then(refit);
		});
		seen.observe(stage);
	}
	const deck: Deck = {
		root,
		go,
		get n() {
			return now + 1;
		},
		count: pages.length,
	};
	decks.set(root, deck);
	/** A link to one slide, such as #offline-3. */
	const arrive = () => {
		const at = pages.findIndex((page) => `#${page.id}` === decodeURIComponent(location.hash));
		if (at < 0) return;
		go(at + 1);
		root.scrollIntoView({ block: 'nearest', behavior: 'instant' });
		if (at > 0) announce(`${thing} ${at + 1}, ${pages[at].dataset.name}`);
	};
	addEventListener('hashchange', arrive);
	arrive();
	root.setAttribute('data-ready', '');
}
for (const root of document.querySelectorAll<HTMLElement>('.bp-deck')) start(root);
