// The viewer: one picture on the whole screen, with everything that's known about it at the side.
import { IMAGES } from '../consts';
import { type Icon, icon } from '../lib/icons';
import { KINDS, type Picture, describe, escape, picturePath } from '../lib/picture';
import { bringToLife, loadGlobe, showGlobe } from './about-picture';
import { copy, report } from './copy';
import { bind, layer } from './hotkeys';
import { tell } from './note';
import { play as sound } from './sound';
import aboutCss from '../styles/about-picture.css?inline';
import css from '../styles/viewer.css?inline';
import { wear } from './wear';

wear(aboutCss + css);

/** `loose` is a picture that's only in a post, and its caption there. */
export type Shown = Picture & { loose?: string };
export interface Options {
	all?: Picture[];
	/** The page underneath. */
	home?: string;
	/** What it grows out of. */
	from?: HTMLElement;
	find?: (picture: Shown, i: number) => HTMLElement | undefined;
	/** Start on the large map, or on one of the marks. */
	map?: boolean;
	mark?: number;
	/** Opened by Forward, so it's in the history already. */
	again?: boolean;
	/** After it has closed. */
	closed?: () => void;
}
type Point = [number, number];

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(width < 56rem) and (height >= 30rem)');
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

const button = (act: string, sign: Icon, label: string, className = '') => `<button type="button" class="${className}" data-act="${act}" aria-label="${label}" title="${label}">${icon(sign, 20)}</button>`;
const d = document.createElement('dialog');
d.className = 'viewer';
d.ariaLabel = 'Picture';
d.tabIndex = -1;
d.innerHTML = `<div class="bar"><p role="status"></p>${button('out', 'minus', 'Farther', 'step')}<button type="button" class="percent" data-act="flip" aria-label="Switch between the whole picture and a close look"></button>${button('in', 'plus', 'Closer', 'step')}${button('play', 'play', 'Play as a slideshow')}<button type="button" class="wide" data-act="link">Copy link</button>${button('close', 'close', 'Close')}</div>
<div class="stage"><div class="pic"><img class="now" alt="" draggable="false"><img class="before" alt="" draggable="false" hidden><canvas class="veil" hidden></canvas></div><svg class="lines" aria-hidden="true"></svg><div class="marks"></div><div class="split" role="slider" tabindex="0" aria-label="How much of the earlier picture shows" aria-valuemin="0" aria-valuemax="100" hidden><i>${icon('split')}</i></div>${button('back', 'left', 'Previous picture', 'go back')}${button('on', 'right', 'Next picture', 'go on')}<div class="tools" role="group" aria-label="Tools"></div><div class="walk" hidden></div><div class="time" hidden></div></div>
<aside aria-label="About this picture"><button type="button" class="grip" data-act="panel" aria-expanded="false"><span>Details</span>${icon('up')}</button><div class="bp-about"></div></aside>`;
document.body.append(d);
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => d.querySelector<T>(selector)!;
const [stage, pic, img, before, veil, marks, split, tools, walk, time, side, about] = [
	$('.stage'), $('.pic'), $<HTMLImageElement>('.now'), $<HTMLImageElement>('.before'), $<HTMLCanvasElement>('.veil'), $('.marks'), $('.split'), $('.tools'), $('.walk'), $('.time'), $('aside'), $('.bp-about'),
];
const lines = d.querySelector('.lines')!;
const status = $('.bar p');

let list: Shown[] = [];
let i = 0;
let picture!: Shown;
let options: Options = {};
/** Whether there's an entry in the history to go back from. */
let pushed = false;
let title = '';
let quiet = () => {};
let globe: Awaited<ReturnType<typeof loadGlobe>> | undefined;

const mode = { marks: false, compare: false, measure: false, point: false };
let lit = -1;
let stop = -1;
let cut = 50;
let rules: [Point, Point][] = [];
/** Goes up with each picture, so what arrives late for an earlier one is dropped. */
let turn = 0;

/* ---------- Where the picture is ---------- */
let [width, height, wide, tall] = [1, 1, 4, 3];
let [fit, scale, x, y] = [1, 1, 0, 0];
const toScreen = ([a, b]: Point): Point => [width / 2 + x + (a - wide / 2) * scale, height / 2 + y + (b - tall / 2) * scale];
/** From the middle of the stage. */
const toPicture = ([a, b]: Point): Point => [(a - x) / scale + wide / 2, (b - y) / scale + tall / 2];
const isWhole = () => scale <= fit * 1.01;
const most = () => Math.max(3, fit * 6);
/** The tools stand under the picture, so it moves up a little for them. */
const lift = () => (tools.childElementCount && !tools.hidden ? 29 : 0);

const paint = (ease = false) => {
	stage.toggleAttribute('data-ease', ease && !calm.matches);
	if (!drag?.swipe && stop < 0) {
		const [far, down] = [Math.max(0, (wide * scale - width) / 2), Math.max(0, (tall * scale - height) / 2)];
		x = clamp(x, -far, far);
		y = isWhole() ? -lift() : clamp(y, -down - lift(), down);
	}
	pic.style.cssText = `width:${wide}px;height:${tall}px;transform:translate(calc(-50% + ${x.toFixed(2)}px),calc(-50% + ${y.toFixed(2)}px)) scale(${scale.toFixed(5)})`;
	$('.percent').textContent = isWhole() ? 'Fit' : `${Math.round(scale * 100)}%`;

	for (const el of marks.children as HTMLCollectionOf<HTMLElement>) {
		const mark = picture.marks[Number(el.dataset.i)];
		let [a, b] = toScreen([(mark.x / 100) * wide, (mark.y / 100) * tall]);
		const [halfW, halfH] = [((mark.w ?? 0) / 200) * wide * scale, ((mark.h ?? 0) / 200) * tall * scale];
		if (el.matches('.area')) {
			el.style.width = `${halfW * 2}px`;
			el.style.height = `${halfH * 2}px`;
		} else if (el.matches('.tip')) {
			const { offsetWidth, offsetHeight } = el;
			const above = b - Math.max(halfH, 22) - offsetHeight - 10;
			b = above >= 6 ? above : Math.min(b + Math.max(halfH, mark.who ? 34 : 0) + 28, height - offsetHeight - 8);
			a = clamp(a - offsetWidth / 2, 8, Math.max(8, width - offsetWidth - 8));
		} else if (mark.who) b += halfH || 34;
		else if (halfW) [a, b] = [a - halfW, b - halfH];
		el.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px)`;
	}
	if (mode.compare) {
		const [left, top] = toScreen([(cut / 100) * wide, 0]);
		const bottom = toScreen([0, tall])[1];
		split.style.cssText = `transform:translateX(${left.toFixed(1)}px);top:${Math.max(0, top)}px;height:${Math.max(44, Math.min(height, bottom) - Math.max(0, top))}px`;
		before.style.clipPath = `inset(0 ${100 - cut}% 0 0)`;
		split.ariaValueNow = String(Math.round(cut));
	}
	lines.innerHTML = rules
		.map(([from, to]) => {
			const [[a, b], [c, e]] = [toScreen(from), toScreen(to)];
			const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
			const { scale: per } = picture;
			const text = per ? `${(long * per.perPixel).toLocaleString('en', { maximumFractionDigits: 1 })} ${per.unit}` : `${Math.round(long).toLocaleString('en')} px`;
			const u = Math.hypot(c - a, e - b) || 1;
			const [p, q] = [(-(e - b) / u) * 7, ((c - a) / u) * 7];
			const room = text.length * 8.2 + 14;
			return `<path d="M${a} ${b}L${c} ${e}M${a - p} ${b - q}L${a + p} ${b + q}M${c - p} ${e - q}L${c + p} ${e + q}"/><rect x="${(a + c - room) / 2}" y="${(b + e) / 2 - 12}" width="${room}" height="24"/><text x="${(a + c) / 2}" y="${(b + e) / 2 + 5}">${escape(text)}</text>`;
		})
		.join('');
};
const measure = (fresh = false) => {
	const whole = isWhole();
	[width, height] = [stage.clientWidth, stage.clientHeight];
	const edge = Math.min(width, height) * 0.04;
	fit = Math.max(0.01, Math.min((width - edge * 2) / wide, (height - edge * 2 - lift() * 2) / tall, picture.kind === 'photo' ? 1 : 1.5));
	if (fresh || whole || scale < fit) [scale, x, y] = [fit, 0, 0];
	if (stop >= 0) lookAt(stop);
	else paint();
};
const wholePicture = (ease = false) => {
	[scale, x, y] = [fit, 0, 0];
	paint(ease);
};
/** Around a point, counted from the middle, which stays where it is. */
const zoom = (to: number, [a, b]: Point = [0, 0], ease = true) => {
	const next = clamp(to, fit, most());
	const k = next / scale;
	[x, y, scale] = [a - (a - x) * k, b - (b - y) * k, next];
	paint(ease);
};
const flip = (at?: Point) => (isWhole() ? zoom(Math.max(1, fit * 2.5), at) : wholePicture(true));

/* ---------- Marks, and walking from one to the next ---------- */
/** Drawing a control again must not lose the keyboard's place. */
const steady = (draw: () => void) => {
	const had = document.activeElement as HTMLElement | null;
	const key = had && d.contains(had) ? ['tool', 'mark', 'i', 'go'].find((name) => had.dataset[name] !== undefined) : undefined;
	const value = key && had!.dataset[key];
	draw();
	if (d.open && !d.contains(document.activeElement)) (d.querySelector<HTMLElement>(key ? `button[data-${key}="${value}"], a[data-${key}="${value}"]` : 'none') ?? d).focus({ preventScroll: true });
};
const drawMarks = () => {
	marks.innerHTML = mode.marks
		? picture.marks
				.map(({ who, name, sign, text, w, h }, n) => {
					const on = n === lit;
					const spoken = text?.replace(/<[^>]+>/g, '');
					return `${on && w && h ? `<i class="area" data-i="${n}"></i>` : ''}<button type="button" class="mark" data-i="${n}"${who ? ' data-who' : ''}${on ? ' data-lit' : ''} aria-label="${escape(name)}${spoken ? `. ${spoken.replaceAll('"', '&quot;')}` : ''}"><b>${escape(sign)}</b></button>${on && stop < 0 ? `<div class="tip" data-i="${n}"><b dir="auto">${escape(name)}</b>${text ? `<span dir="auto">${text}</span>` : ''}</div>` : ''}`;
				})
				.join('')
		: '';
	for (const row of about.querySelectorAll<HTMLElement>('[data-mark]')) row.ariaPressed = String(Number(row.dataset.mark) === lit);
	paint();
};
const light = (n: number) => {
	if (n === lit) return;
	steady(() => {
		lit = n;
		if (n >= 0 && !mode.marks) {
			mode.marks = true;
			drawTools();
		}
		drawMarks();
	});
};
const lookAt = (n: number) => {
	const { x: a, y: b, w = 22, h = 22 } = picture.marks[n];
	scale = clamp(Math.min((width * 0.62) / ((w / 100) * wide), ((height - 150) * 0.7) / ((h / 100) * tall)), fit, Math.max(2.5, fit * 4));
	[x, y] = [-((a / 100) * wide - wide / 2) * scale, -((b / 100) * tall - tall / 2) * scale - 50];
	paint(true);
};
const walkTo = (n: number) => {
	play(false);
	steady(() => {
		const mark = picture.marks[n];
		stop = lit = mark ? n : -1;
		tools.hidden = Boolean(mark);
		walk.hidden = !mark;
		if (!mark) {
			drawMarks();
			return wholePicture(true);
		}
		mode.marks = true;
		if (mode.compare) compare(false);
		panel(false);
		drawMarks();
		const last = n === picture.marks.length - 1;
		walk.innerHTML = `<div role="status"><small>${n + 1} of ${picture.marks.length}</small><b dir="auto">${escape(mark.name)}</b>${mark.text ? `<p dir="auto">${mark.text}</p>` : ''}</div><div>${n > 0 ? `<button type="button" data-walk="${n - 1}" aria-label="Back">${icon('left', 20)}</button>` : ''}<button type="button" class="main" data-walk="${n + 1}">${last ? 'Finish' : 'Next'}</button></div>`;
		lookAt(n);
		walk.querySelector<HTMLElement>('.main')!.focus({ preventScroll: true });
	});
};

/* ---------- Tools ---------- */
const compare = (on: boolean) => {
	mode.compare = on;
	split.hidden = before.hidden = !on;
	if (on) before.src = picture.before!;
	paint();
};
const drawTools = () => {
	const { marks: all, before: earlier, kind, scale: per, slug } = picture;
	const offers: ([keyof typeof mode | 'walk', Icon, string] | false | undefined)[] = [
		all.length > 0 && ['marks', all.some(({ who }) => who) ? 'people' : 'tags', all.length === 1 ? '1 tag' : `${all.length} tags`],
		all.length > 1 && ['walk', 'walk', 'Walk through'],
		Boolean(earlier) && ['compare', 'compare', 'Before and after'],
		(per || kind === 'diagram' || (kind === 'screenshot' && Boolean(slug))) && ['measure', 'ruler', 'Measure'],
		// Only while writing, on your own computer.
		import.meta.env.DEV && Boolean(slug) && ['point', 'point', 'Copy a mark'],
	];
	tools.innerHTML = offers.map((offer) => (offer ? `<button type="button" data-tool="${offer[0]}"${offer[0] === 'walk' ? '' : ` aria-pressed="${mode[offer[0] as keyof typeof mode]}"`}>${icon(offer[1])}${offer[2]}</button>` : '')).join('');
	stage.toggleAttribute('data-ruling', mode.measure || mode.point);
};
const useTool = (tool: string) => {
	play(false);
	if (tool === 'walk') return walkTo(0);
	steady(() => {
		const name = tool as keyof typeof mode;
		const on = !mode[name];
		mode[name] = on;
		if (name === 'marks') {
			lit = -1;
			drawMarks();
		} else if (name === 'compare') compare(on);
		else {
			mode[name === 'measure' ? 'point' : 'measure'] = false;
			rules = [];
			paint();
			if (on) tell(name === 'point' ? 'Click a spot, or drag a box around it' : picture.scale ? 'Drag across the drawing to measure it' : 'Drag to measure in pixels');
		}
		drawTools();
	});
};

/* A color you point at stays, and the rest of the picture goes dark. */
let pixels: ImageData | undefined;
const pickOut = (hex = '') => {
	veil.hidden = !hex;
	if (!hex) return;
	try {
		if (!pixels) {
			const k = Math.min(1, 420 / Math.max(wide, tall));
			const pen = Object.assign(document.createElement('canvas'), { width: Math.ceil(wide * k), height: Math.ceil(tall * k) }).getContext('2d')!;
			pen.drawImage(img, 0, 0, pen.canvas.width, pen.canvas.height);
			pixels = pen.getImageData(0, 0, pen.canvas.width, pen.canvas.height);
		}
	} catch {
		veil.hidden = true;
		return;
	}
	const { width, height, data } = pixels;
	const [r, g, b] = [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
	const out = new ImageData(width, height);
	for (let n = 0; n < data.length; n += 4) out.data.set([8, 14, 36, clamp((Math.hypot(data[n] - r, data[n + 1] - g, data[n + 2] - b) - 42) * 6, 0, 205)], n);
	Object.assign(veil, { width, height });
	veil.getContext('2d')!.putImageData(out, 0, 0);
};
const chosenColor = () => about.querySelector<HTMLElement>('[data-hex][aria-pressed="true"]')?.dataset.hex;

/* ---------- Slideshow ---------- */
let playing = false;
let timer = 0;
let drift: Animation | undefined;
const rest = () => {
	clearTimeout(timer);
	drift?.cancel();
	drift = undefined;
	time.hidden = true;
};
const play = (on: boolean) => {
	if (on === playing) return;
	playing = on;
	const its = $('[data-act="play"]');
	its.innerHTML = icon(on ? 'pause' : 'play', 20);
	its.ariaLabel = its.title = on ? 'Pause' : 'Play as a slideshow';
	rest();
	if (!on) return;
	mapOff();
	if (stop >= 0) walkTo(-1);
	playing = true;
	mode.marks = false;
	lit = -1;
	steady(drawTools);
	drawMarks();
	wholePicture(true);
	wait();
};
const wait = () => {
	rest();
	if (!playing) return;
	time.style.animationDuration = `${IMAGES.slideshow}s`;
	time.hidden = false;
	if (!calm.matches) drift = pic.animate([{ scale: 1 }, { scale: 1.045 }], { duration: IMAGES.slideshow * 1000 + 300, fill: 'forwards' });
	timer = window.setTimeout(() => (document.hidden ? wait() : show((i + 1) % list.length)), IMAGES.slideshow * 1000);
};

/* ---------- The panel ---------- */
const panel = (up: boolean) => {
	side.toggleAttribute('data-up', up);
	const grip = $('.grip');
	grip.ariaExpanded = String(up);
	grip.querySelector('span')!.textContent = up ? 'Close details' : 'Details';
	about.toggleAttribute('inert', !up && narrow.matches);
	if (!up) side.scrollTop = 0;
};
narrow.addEventListener('change', () => panel(false));
const mapOff = () => {
	if (globe?.isFull()) globe.expand(false, true);
};
const hooks = {
	go: (slug: string) => goTo(slug),
	full: (on: boolean) => {
		play(false);
		const place = about.querySelector<HTMLElement>('.globe-place');
		(on ? stage : place)?.append(globe!.el);
		if (on) panel(false);
	},
	color: pickOut,
};
const describeIt = () => {
	quiet();
	quiet = () => {};
	side.scrollTop = 0;
	if (picture.loose !== undefined) {
		about.innerHTML = `<h2 class="title" dir="auto">${picture.loose || escape(picture.alt || 'Picture')}</h2>${picture.loose && picture.alt ? `<p class="caption" dir="auto">${escape(picture.alt)}</p>` : ''}`;
		mapOff();
		return;
	}
	about.innerHTML = describe(picture, options.all!, { here: options.home });
	quiet = bringToLife(about, picture, options.all!, hooks);
	// On the large map, the globe turns to the next place instead of going away.
	if (globe?.isFull()) {
		if (picture.at) showGlobe(picture, options.all!, hooks, stage);
		else mapOff();
	}
	if (!calm.matches) [...about.children].slice(0, 8).forEach((part, n) => part.animate([{ opacity: 0, translate: '0 8px' }, {}], { duration: 340, delay: n * 35, easing: EASE, fill: 'backwards' }));
};
const toggleMap = async () => {
	if (!picture.at || !IMAGES.globe) return;
	const mine = turn;
	try {
		globe = await loadGlobe();
		const place = about.querySelector<HTMLElement>('.globe-place')!;
		if (mine !== turn || !d.open) return;
		if (!place.contains(globe.el) && !globe.isFull()) await showGlobe(picture, options.all!, hooks, place);
		globe.expand(!globe.isFull());
	} catch {
		tell('The map didn’t load. Try again.');
	}
};

/* ---------- From one picture to another ---------- */
const address = (way: 'pushState' | 'replaceState') => {
	document.title = picture.slug ? `${picture.title} | ${title.split(' | ').at(-1)}` : title;
	if (!picture.slug || (way === 'replaceState' && !pushed)) return;
	try {
		history[way]({ picture: picture.slug }, '', picturePath(picture.slug));
		pushed = true;
	} catch {
		// Opened as a file: it works without an address of its own.
	}
};
const show = (n: number) =>
	steady(() => {
		const way = d.open && picture ? Math.sign(n - i) : 0;
		const mine = ++turn;
		rest();
		for (const old of stage.querySelectorAll('.old')) old.remove();
		if (way && !calm.matches) {
			const old = pic.cloneNode(true) as HTMLElement;
			old.classList.add('old');
			old.querySelector('canvas')?.remove();
			pic.after(old);
			old.animate([{ opacity: 1 }, { opacity: 0, translate: `${-way * 70}px 0` }], { duration: 240, fill: 'forwards' }).onfinish = () => old.remove();
		}
		stage.querySelector('.lost')?.remove();
		i = clamp(n, 0, list.length - 1);
		picture = list[i];
		[lit, stop, cut, rules, pixels] = [-1, -1, 50, [], undefined];
		Object.assign(mode, { marks: picture.marks.length > 0 && !playing, compare: Boolean(picture.before), measure: false, point: false });
		marks.replaceChildren();
		tools.hidden = false;
		walk.hidden = veil.hidden = true;
		pic.hidden = false;
		[wide, tall] = [picture.w || 1200, picture.h || 800];
		img.alt = picture.alt;
		pic.style.background = '';
		img.style.background = before.style.background = picture.mat ?? picture.color;
		// The small one is here already, or soon. The sharp one takes its place.
		img.src = picture.thumb;
		const sharp = new Image();
		sharp.src = picture.src;
		sharp.onload = async () => {
			await sharp.decode().catch(() => {});
			if (mine !== turn) return;
			img.src = picture.src;
			if (!picture.w || !picture.h) {
				[wide, tall] = [sharp.naturalWidth, sharp.naturalHeight];
				measure(true);
			}
			wait();
		};
		sharp.onerror = () => {
			if (mine !== turn) return;
			pic.hidden = split.hidden = true;
			mode.compare = mode.marks = false;
			tools.replaceChildren();
			drawMarks();
			stage.insertAdjacentHTML('beforeend', `<div class="lost">${icon('broken', 20)}<b>This picture didn’t load</b><span>${escape(picture.alt)}</span></div>`);
			wait();
		};
		drawTools();
		describeIt();
		compare(mode.compare);
		drawMarks();
		measure(true);
		if (way && !calm.matches) pic.animate([{ opacity: 0, translate: `${way * 70}px 0` }, {}], { duration: 300, easing: EASE });
		for (const near of [list[i + 1], list[i - 1]]) if (near) new Image().src = near.src;

		status.textContent = list.length > 1 ? `${(i + 1).toLocaleString('en')} of ${list.length.toLocaleString('en')}` : picture.loose === undefined ? KINDS[picture.kind].one : '';
		$<HTMLButtonElement>('.go.back').disabled = i === 0;
		$<HTMLButtonElement>('.go.on').disabled = i === list.length - 1;
		$('[data-act="play"]').hidden = list.length < 2;
		$('[data-act="link"]').hidden = !picture.slug;
		if (way) {
			if (!playing) sound('pictureTurned');
			address('replaceState');
		}
	});
const goTo = (slug: string) => {
	let to = list.findIndex((other) => other.slug === slug);
	if (to < 0) {
		list = options.all!;
		to = list.findIndex((other) => other.slug === slug);
	}
	if (to >= 0) show(to);
};
const step = (way: number) => {
	if (stop >= 0) return walkTo(Math.max(0, stop + way));
	play(false);
	if (list[i + way]) show(i + way);
	else wholePicture(true);
};

/* ---------- Opening and closing ---------- */
/** It grows out of the small one you chose. */
const grow = (from: DOMRect) => {
	if (calm.matches || !from.width) return;
	const box = stage.getBoundingClientRect();
	const k = Math.min(from.width / (wide * scale), from.height / (tall * scale));
	const [a, b] = [from.left + from.width / 2 - box.left - width / 2, from.top + from.height / 2 - box.top - height / 2];
	stage.setAttribute('data-growing', '');
	// `scale` works before `transform`, so the picture's own place shrinks with it.
	const away = pic.animate([{ translate: `${a - k * x}px ${b - k * y}px`, scale: k }, { translate: '0 0', scale: 1 }], { duration: 380, easing: EASE });
	d.animate([{ backgroundColor: 'transparent' }, {}], 220);
	away.onfinish = away.oncancel = () => stage.removeAttribute('data-growing');
};
const settle = (from: DOMRect, src: string, to?: HTMLElement) => {
	const goal = to?.querySelector('img')?.getBoundingClientRect() ?? to?.getBoundingClientRect();
	if (calm.matches || !goal?.width || goal.right < 0 || goal.left > innerWidth || goal.bottom < 0 || goal.top > innerHeight) return;
	const ghost = Object.assign(new Image(), { src, alt: '', className: 'viewer-ghost' });
	ghost.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px`;
	document.body.append(ghost);
	const end = `translate(${goal.left + goal.width / 2 - from.left - from.width / 2}px,${goal.top + goal.height / 2 - from.top - from.height / 2}px) scale(${Math.min(goal.width / from.width, goal.height / from.height)})`;
	const move = ghost.animate([{}, { transform: end, opacity: 1, offset: 0.85 }, { transform: end, opacity: 0 }], { duration: 340, easing: EASE });
	move.onfinish = move.oncancel = () => ghost.remove();
};

let shown = false;
const cleanUp = () => {
	shown = false;
	turn++;
	play(false);
	rest();
	mapOff();
	quiet();
	quiet = () => {};
	document.title = title;
	document.documentElement.removeAttribute('data-viewing');
};
/** Closes it without touching the history. */
export const hide = () => {
	if (!shown) return;
	const from = pic.getBoundingClientRect();
	const src = pic.hidden ? '' : img.currentSrc || img.src;
	const to = options.find?.(picture, i);
	pushed = false;
	cleanUp();
	d.close();
	sound('pictureClosed');
	if (to) {
		to.focus({ preventScroll: true });
		// If you went on to another one, the page follows.
		const { top, bottom } = to.getBoundingClientRect();
		if (bottom < 60 || top > innerHeight - 60) to.scrollIntoView({ block: 'center', behavior: 'instant' });
		if (src) settle(from, src, to);
	}
	options.closed?.();
};
const close = () => (pushed ? history.back() : hide());
/** One thing at a time: the map, the walk, and then the viewer. */
const stepBack = () => {
	if (globe?.isFull()) globe.expand(false);
	else if (stop >= 0) walkTo(-1);
	else close();
};

export const open = (pictures: Shown[], at: number, given: Options) => {
	const from = shown ? undefined : given.from?.querySelector('img')?.getBoundingClientRect();
	list = pictures;
	options = given;
	if (!shown) {
		title = document.title;
		shown = true;
		document.documentElement.setAttribute('data-viewing', '');
		d.showModal();
		sound('pictureOpened');
		i = at;
	}
	panel(false);
	show(at);
	pushed = Boolean(given.again);
	if (given.again) address('replaceState');
	else address('pushState');
	if (from) grow(from);
	$('[data-act="close"]').focus({ preventScroll: true });
	if (given.mark !== undefined) light(given.mark);
	if (given.map) toggleMap();
};

d.addEventListener('cancel', (e) => {
	e.preventDefault();
	stepBack();
});
// A browser may close it on its own, after a second Escape for one.
d.addEventListener('close', () => {
	if (!shown) return;
	const back = pushed;
	pushed = false;
	cleanUp();
	if (back) history.back();
	options.closed?.();
});

/* ---------- Clicks and keys ---------- */
const acts: Record<string, (el: HTMLElement) => void> = {
	close: () => {
		mapOff();
		close();
	},
	play: () => play(!playing),
	in: () => zoom(scale * 1.5),
	out: () => zoom(scale / 1.5),
	flip: () => flip(),
	back: () => step(-1),
	on: () => step(1),
	panel: () => panel(!side.hasAttribute('data-up')),
	link: async (el) => report(el, await copy(new URL(picturePath(picture.slug), location.href).href)),
};
d.addEventListener('click', (e) => {
	const hit = (selector: string) => (e.target as Element).closest<HTMLElement>(selector);
	const act = hit('[data-act]');
	const own = act && !hit('.globe') && acts[act.dataset.act!];
	const tool = hit('[data-tool]');
	const to = hit('[data-walk]');
	const mark = hit('.mark');
	const row = hit('[data-mark]');
	const go = hit('[data-go]');
	if (own) own(act);
	else if (tool) useTool(tool.dataset.tool!);
	else if (to) walkTo(Number(to.dataset.walk));
	else if (mark) {
		const n = Number(mark.dataset.i);
		// A mouse lit it on the way here, so its click doesn't put it out.
		if (stop >= 0) walkTo(n);
		else light(lit === n && (e as PointerEvent).pointerType !== 'mouse' ? -1 : n);
	} else if (row) {
		const n = Number(row.dataset.mark);
		if (narrow.matches) panel(false);
		light(lit === n && (e as PointerEvent).pointerType !== 'mouse' ? -1 : n);
	} else if (go && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
		e.preventDefault();
		play(false);
		if (narrow.matches) panel(false);
		goTo(go.dataset.go!);
	}
});
const byMouse = (el: HTMLElement, type: 'pointerover' | 'pointerout', act: (at: Element, to: Element | null) => void) =>
	el.addEventListener(type, (e) => {
		if (e.pointerType === 'mouse') act(e.target as Element, e.relatedTarget as Element | null);
	});
byMouse(about, 'pointerover', (at) => {
	const [row, color] = [at.closest<HTMLElement>('[data-mark]'), at.closest<HTMLElement>('[data-hex]')];
	if (row) light(Number(row.dataset.mark));
	if (color) pickOut(color.dataset.hex);
});
byMouse(about, 'pointerout', (at, to) => {
	if (at.closest('[data-mark]') && !to?.closest('[data-mark]')) light(-1);
	if (at.closest('[data-hex]') && !to?.closest('[data-hex]')) pickOut(chosenColor());
});
byMouse(marks, 'pointerover', (at) => {
	const mark = at.closest<HTMLElement>('.mark');
	if (mark && stop < 0) light(Number(mark.dataset.i));
});

d.addEventListener('keydown', (e) => {
	if (e.key === 'Escape') {
		e.preventDefault();
		e.stopPropagation();
		return stepBack();
	}
	if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).matches('input')) return;
	if (e.target === split) {
		const to = { ArrowLeft: cut - 5, ArrowRight: cut + 5, Home: 0, End: 100 }[e.key];
		if (to !== undefined) {
			e.preventDefault();
			cut = clamp(to, 0, 100);
			return paint();
		}
	}
	const keys: Record<string, () => void> = {
		ArrowLeft: () => step(-1),
		ArrowRight: () => step(1),
		Home: () => show(0),
		End: () => show(list.length - 1),
		'+': () => zoom(scale * 1.5),
		'=': () => zoom(scale * 1.5),
		'-': () => zoom(scale / 1.5),
		'0': () => wholePicture(true),
	};
	if (!keys[e.key]) return;
	e.preventDefault();
	keys[e.key]();
});
// Escape is dealt with above, and nothing underneath should answer it too.
layer({ order: 100, isOpen: () => d.open, close: () => {} });
const marked = () => shown && picture.marks.length > 0;
bind('pictureTags', () => useTool('marks'), marked);
bind('pictureWalk', () => walkTo(stop < 0 ? 0 : -1), () => shown && picture.marks.length > 1);
bind('picturePlay', () => play(!playing), () => shown && list.length > 1);
bind('pictureMap', toggleMap, () => shown && Boolean(picture.at) && IMAGES.globe);

/* ---------- Hands ----------
   One finger or the mouse moves the picture when it's close, and turns to the next one when it isn't.
   Two fingers pinch, and the wheel zooms. */
interface Drag {
	at?: Point;
	from: Point;
	swipe?: boolean;
	rule?: boolean;
	pinch?: { gap: number; middle: Point; scale: number };
}
let drag: Drag | undefined;
let tapped = 0;
const fingers = new Map<number, Point>();
const middleOf = (e: { clientX: number; clientY: number }): Point => {
	const box = stage.getBoundingClientRect();
	return [e.clientX - box.left - width / 2, e.clientY - box.top - height / 2];
};
const pinchOf = () => {
	const [a, b] = [...fingers.values()];
	return { gap: Math.hypot(a[0] - b[0], a[1] - b[1]), middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point };
};
stage.addEventListener('pointerdown', (e) => {
	if (e.button || (e.target as Element).closest('button, .tip, .walk, .tools, .globe, .split, .lost')) return;
	play(false);
	stage.setPointerCapture(e.pointerId);
	const at = middleOf(e);
	fingers.set(e.pointerId, at);
	if (fingers.size === 2) {
		if (drag?.rule) rules.pop();
		drag = { from: [x, y], pinch: { ...pinchOf(), scale } };
	} else if (fingers.size === 1) {
		if (mode.measure || mode.point) {
			drag = { from: [x, y], at, rule: true };
			rules = mode.point ? [] : rules.slice(-5);
			rules.push([toPicture(at), toPicture(at)]);
		} else drag = { from: [x, y], at, swipe: isWhole() && stop < 0 };
		stage.setAttribute('data-moving', '');
	}
});
stage.addEventListener('pointermove', (e) => {
	if (!fingers.has(e.pointerId) || !drag) return;
	const at = middleOf(e);
	fingers.set(e.pointerId, at);
	if (drag.pinch && fingers.size === 2) {
		const { gap, middle } = pinchOf();
		const next = clamp((drag.pinch.scale * gap) / drag.pinch.gap, fit, most());
		const k = next / drag.pinch.scale;
		[scale, x, y] = [next, middle[0] - (drag.pinch.middle[0] - drag.from[0]) * k, middle[1] - (drag.pinch.middle[1] - drag.from[1]) * k];
	} else if (drag.rule) {
		const [from] = rules.at(-1)!;
		const to = toPicture(at);
		// Shift keeps it level or upright.
		if (e.shiftKey && mode.measure) to[Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 1 : 0] = from[Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 1 : 0];
		rules[rules.length - 1] = [from, to];
	} else if (drag.at) {
		const [a, b] = [at[0] - drag.at[0], at[1] - drag.at[1]];
		x = drag.from[0] + a;
		y = drag.from[1] + (drag.swipe ? (e.pointerType === 'mouse' ? 0 : Math.max(0, b)) : b);
	} else return;
	paint();
});
const round = (n: number) => Math.round(clamp(n, 0, 100) * 10) / 10;
const copyMark = async ([a, b]: [Point, Point]) => {
	const [left, right, top, bottom] = [Math.min(a[0], b[0]) / wide, Math.max(a[0], b[0]) / wide, Math.min(a[1], b[1]) / tall, Math.max(a[1], b[1]) / tall].map((n) => round(n * 100));
	const box = (right - left) * wide * scale > 600 || (bottom - top) * tall * scale > 600 ? `, w: ${round(right - left)}, h: ${round(bottom - top)}` : '';
	const text = `  - { x: ${round((left + right) / 2)}, y: ${round((top + bottom) / 2)}${box}, title: '', text: '' }`;
	tell((await copy(text)) ? 'Copied. Paste it under marks: in the picture’s file' : 'Your browser blocked copying');
};
const lifted = (e: PointerEvent) => {
	if (!fingers.delete(e.pointerId)) return;
	const was = drag;
	if (fingers.size > 0) {
		drag = { from: [x, y], at: [...fingers.values()][0] };
		return;
	}
	drag = undefined;
	stage.removeAttribute('data-moving');
	if (was?.rule) {
		const [from, to] = rules.at(-1)!;
		if (mode.point && e.type === 'pointerup') copyMark([from, to]);
		if (mode.point || Math.hypot(from[0] - to[0], from[1] - to[1]) * scale < 6) rules.pop();
		return paint();
	}
	if (!was?.at) return paint(true);
	const at = middleOf(e);
	const [a, b] = [at[0] - was.at[0], at[1] - was.at[1]];
	if (Math.abs(a) < 8 && Math.abs(b) < 8) {
		[x, y] = was.from;
		if (lit >= 0 && stop < 0) light(-1);
		const again = e.timeStamp - tapped < 320;
		tapped = again ? 0 : e.timeStamp;
		return again ? flip(at) : paint();
	}
	if (!was.swipe) return paint(true);
	if (e.type === 'pointerup' && Math.abs(a) > Math.max(50, width * 0.12) && Math.abs(a) > Math.abs(b)) return step(a < 0 ? 1 : -1);
	if (e.type === 'pointerup' && b > 110 && e.pointerType !== 'mouse') return close();
	wholePicture(true);
};
stage.addEventListener('pointerup', lifted);
stage.addEventListener('pointercancel', lifted);
stage.addEventListener('dragstart', (e) => e.preventDefault());
stage.addEventListener(
	'wheel',
	(e) => {
		if ((e.target as Element).closest('.globe, .walk')) return;
		e.preventDefault();
		if (stop >= 0) return;
		play(false);
		zoom(scale * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 18 : 1), -60, 60) * (e.ctrlKey ? 0.012 : 0.006)), middleOf(e), false);
	},
	{ passive: false },
);
let splitting = false;
split.addEventListener('pointerdown', (e) => {
	splitting = true;
	split.setPointerCapture(e.pointerId);
});
split.addEventListener('pointermove', (e) => {
	if (!splitting) return;
	cut = clamp((toPicture(middleOf(e))[0] / wide) * 100, 0, 100);
	paint();
});
for (const type of ['pointerup', 'pointercancel'] as const) split.addEventListener(type, () => (splitting = false));

/* On a phone the panel is pulled up from below. */
let pulled: number | undefined;
side.addEventListener(
	'touchstart',
	(e) => (pulled = side.scrollTop <= 0 && !(e.target as Element).closest('.globe, input, .strip') ? e.touches[0].clientY : undefined),
	{ passive: true },
);
side.addEventListener(
	'touchend',
	(e) => {
		if (pulled === undefined || !narrow.matches) return;
		const by = e.changedTouches[0].clientY - pulled;
		const up = side.hasAttribute('data-up');
		if (by < -40 && !up) panel(true);
		else if (by > 70 && up && side.scrollTop <= 0) panel(false);
	},
	{ passive: true },
);
new ResizeObserver(() => {
	if (shown) measure();
}).observe(stage);
