// The cutting mat on /wall/: the paper, the tools and the rulers. wall.ts sends what's drawn here.
import { type Drawing, HEIGHTS, type Ink, MOST, SQUARE, type Stroke, TOOLS, type Tool, WIDE, cleanDrawing, isDrawn } from '../lib/doodle';
import { Sheet, calm, onResize, watch, widthOf } from './ink';
import { inspect, rocket } from './inspector';
import { play } from './sound';

const pad = document.querySelector<HTMLElement>('.bp-mat')!;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => pad.querySelector<T>(selector)!;
const paper = $('.paper');
const [ring, hint, guide, plan, reading, dots] = ['.ring', '.hint', '.guide', '.plan', '.reading', '.inspector'].map((one) => $(one));
const form = $<HTMLFormElement>('form');
const nameBox = form.elements.namedItem('who') as HTMLInputElement;
const wordsBox = form.elements.namedItem('words') as HTMLInputElement;
const act = (name: string) => $<HTMLButtonElement>(`[data-act='${name}']`);

const DRAFT = 'wall-draft';
/** Already on the paper when you arrive. An empty sheet is hard to start on. Half of a thing turns the mirror on. */
const STARTERS: { say: string; half?: boolean; d: string[] }[] = [
	{ say: 'What’s this squiggle?', d: ['M290 390C330 230 450 230 450 350S340 470 365 335S540 210 610 330S700 440 750 310'] },
	{ say: 'Half a rocket. Draw one side.', half: true, d: ['M500 120C445 185 425 275 425 465L350 545L350 595L425 545L500 545', 'M500 290A42 42 0 1 0 500 374'] },
	{ say: 'What’s this loop?', d: ['M520 360C520 328 480 328 480 365C480 412 560 417 565 350C570 268 440 263 430 365C420 482 620 492 690 400'] },
	{ say: 'Half a robot. Draw one side.', half: true, d: ['M500 185L365 185L365 455L500 455', 'M365 290L325 290L325 360L365 360', 'M425 185L425 130', 'M420 385L500 385'] },
	{ say: 'A house needs people.', d: ['M330 560L330 330L500 190L670 330L670 560L330 560', 'M460 560L460 430L540 430L540 560'] },
];

const state = { tool: 'brush' as Tool, ink: 'ink' as Ink, size: 2 as Stroke['s'], mirror: false, straight: false, shift: false, starter: 0 };
let past: Drawing[] = [];
let future: Drawing[] = [];
let live: Stroke | undefined;
let pointer = -1;
/** On a phone the paper only takes a finger after a tap. Until then, a swipe scrolls the page. */
let awake = false;
let busy = false;
let message = '';
/** Where the keyboard's pen is. */
let pen: [number, number] | undefined;

const sheet = new Sheet(paper, { h: HEIGHTS[0], strokes: [] });
watch($('.tools'));

/* ---------- The mat ---------- */
const svg = (body: string, h: number) => `<svg viewBox="0 0 ${WIDE} ${h}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
const rule = (el: HTMLElement, length: number) => {
	const upright = el.classList.contains('side');
	const count = length / SQUARE;
	const marks = Array.from({ length: count * 2 + 1 }, (_, i) => {
		const at = (i * SQUARE) / 2;
		const tall = i % 10 === 0 ? 10 : i % 2 === 0 ? 6 : 3.5;
		return upright ? `M10 ${at}h${-tall}` : `M${at} 10v${-tall}`;
	}).join('');
	const numbers = Array.from({ length: count / 5 + 1 }, (_, i) => `<span style="--at:${(i * 500) / count}%">${i * 5}</span>`).join('');
	el.innerHTML = `<svg viewBox="0 0 ${upright ? `10 ${length}` : `${length} 10`}" preserveAspectRatio="none"><path d="${marks}"/></svg>${numbers}<i></i>`;
};
const drawMat = () => {
	const { h } = sheet;
	for (const el of pad.querySelectorAll<HTMLElement>('.rule')) rule(el, el.classList.contains('side') ? h : WIDE);
	const every = (step: number) => {
		let d = '';
		for (let x = step; x < WIDE; x += step) d += `M${x} 0V${h}`;
		for (let y = step; y < h; y += step) d += `M0 ${y}H${WIDE}`;
		return d;
	};
	const [x, y, r] = [WIDE / 2, h - SQUARE, h * 0.36];
	const rays = Array.from({ length: 11 }, (_, i) => {
		const angle = ((i + 1) * Math.PI) / 12;
		return `M${x} ${y}L${(x - Math.cos(angle) * r).toFixed(1)} ${(y - Math.sin(angle) * r).toFixed(1)}`;
	}).join('');
	plan.innerHTML = svg(
		`<path class="fine" d="${every(SQUARE)}"/><path d="${every(SQUARE * 5)}"/><path class="dashed" d="M0 ${h}L${h} 0M${WIDE} ${h}L${WIDE - h} 0${rays}"/><path d="M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}M${x - r * 0.6} ${y}A${r * 0.6} ${r * 0.6} 0 0 1 ${x + r * 0.6} ${y}"/>`,
		h,
	);
};
/** Shows where you are on the rulers. */
const read = (at?: [number, number], instead?: string) => {
	pad.toggleAttribute('data-over', !!at);
	if (!at) return void (reading.textContent = '');
	const [x, y] = [Math.min(WIDE, Math.max(0, at[0])), Math.min(sheet.h, Math.max(0, at[1]))];
	pad.style.setProperty('--x', `${x / 10}%`);
	pad.style.setProperty('--y', `${(y / sheet.h) * 100}%`);
	reading.textContent = instead ?? `${(x / SQUARE).toFixed(1)} × ${(y / SQUARE).toFixed(1)} cm`;
};
const circle = (at?: [number, number]) => {
	ring.classList.toggle('on', !!at);
	if (!at) return;
	const eye = live?.t === 'eye' ? live.p : undefined;
	const width = eye ? eye[2] * 2 : widthOf(state.tool, state.size);
	const [x, y] = eye ?? at;
	ring.style.cssText = `left:${x / 10}%;top:${(y / sheet.h) * 100}%;width:max(8px,${width / 10}%)`;
};

/* ---------- Drawing ---------- */
const isStraight = () => (state.straight || state.shift) && state.tool !== 'eye';
const other = (stroke?: Stroke): Stroke | undefined => stroke && state.mirror ? { ...stroke, p: stroke.p.map((value, i) => (i % 3 === 0 ? WIDE - value : value)) } : undefined;
/** Leaves out the points that make no difference. */
const thin = (p: number[], most = 1.5) => {
	const points = Array.from({ length: p.length / 3 }, (_, i) => p.slice(i * 3, i * 3 + 3));
	const keep = new Set([0, points.length - 1]);
	const todo = [[0, points.length - 1]];
	while (todo.length) {
		const [a, b] = todo.pop()!;
		const [[x1, y1], [x2, y2]] = [points[a], points[b]];
		const [dx, dy] = [x2 - x1, y2 - y1];
		const square = dx * dx + dy * dy;
		let [far, where] = [most, 0];
		for (let i = a + 1; i < b; i++) {
			const [x, y] = points[i];
			const t = square ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / square)) : 0;
			const away = Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
			if (away > far) [far, where] = [away, i];
		}
		if (where) {
			keep.add(where);
			todo.push([a, where], [where, b]);
		}
	}
	return points.filter((_, i) => keep.has(i)).flat();
};
let force = 0.7;
let stamp = 0;
let frame = 0;
const refresh = () => {
	frame ||= requestAnimationFrame(() => {
		frame = 0;
		if (!live) return;
		const both = [live, other(live)];
		if (live.t === 'eye') sheet.showEyes([...sheet.strokes, ...both.filter((one) => !!one)]);
		else sheet.show(...both);
	});
};
const down = (x: number, y: number, e?: PointerEvent) => {
	force = e?.pointerType === 'pen' ? e.pressure : 0.7;
	stamp = e?.timeStamp ?? 0;
	const eye = state.tool === 'eye';
	live = { t: state.tool, c: state.ink, s: state.size, p: [x, y, eye ? Math.round(widthOf('eye', state.size) / 2) : Math.round(force * 100)] };
	if (eye) play('eyeStuck');
	message = '';
	hint.hidden = true;
	pad.toggleAttribute('data-down', true);
	refresh();
};
let angle = NaN;
const move = (x: number, y: number, e?: PointerEvent) => {
	const { t, p } = live!;
	if (t === 'eye') {
		const r = Math.hypot(x - p[0], y - p[1]);
		if (r > 14) p[2] = Math.round(Math.min(220, r));
		return refresh();
	}
	if (isStraight()) {
		// In steps of 15 degrees, as with a set square.
		const step = Math.PI / 12;
		const turn = Math.round(Math.atan2(y - p[1], x - p[0]) / step) * step;
		const length = Math.hypot(x - p[0], y - p[1]);
		const end: [number, number] = [Math.round(p[0] + Math.cos(turn) * length), Math.round(p[1] + Math.sin(turn) * length)];
		const degrees = (Math.round((-turn * 180) / Math.PI) + 360) % 360;
		if (degrees !== angle) play('slid');
		angle = degrees;
		live!.p = [p[0], p[1], 75, ...end, 75];
		const r = Math.min(110, Math.max(40, length * 0.45));
		guide.innerHTML = svg(`<circle cx="${p[0]}" cy="${p[1]}" r="${r}"/><path d="M${p[0] - r} ${p[1]}h${r * 2}M${p[0]} ${p[1]}L${end}"/>`, sheet.h);
		read(end, `${degrees}°, ${(length / SQUARE).toFixed(1)} cm`);
		return refresh();
	}
	const far = Math.hypot(x - p.at(-3)!, y - p.at(-2)!);
	if (far < 3 || p.length > 9000) return;
	if (e?.pointerType === 'pen') force = e.pressure;
	else if (e) {
		// A mouse has no pressure, so a slow line is a heavy one.
		const speed = far / Math.max(1, e.timeStamp - stamp);
		force += (Math.min(1, Math.max(0.22, 1.08 - speed / 3.4)) - force) * 0.22;
		stamp = e.timeStamp;
	}
	p.push(x, y, Math.round(force * 100));
	refresh();
};
const up = () => {
	const stroke = live!;
	live = undefined;
	pointer = -1;
	angle = NaN;
	guide.replaceChildren();
	pad.removeAttribute('data-down');
	if (stroke.t !== 'eye' && stroke.p.length > 9) stroke.p = thin(stroke.p);
	const both = [stroke, other(stroke)].filter((one) => !!one);
	const next = [...sheet.strokes, ...both];
	if (next.length > MOST.strokes || next.reduce((sum, { p }) => sum + p.length, 0) > MOST.numbers) {
		sheet.show();
		sheet.showEyes(sheet.strokes);
		return say('The paper is full. Undo a stroke to add another.');
	}
	commit(next);
	if (stroke.t === 'eye') sheet.showEyes(next, stroke);
};

/* ---------- Going back and forth ---------- */
export const drawing = (): Drawing => ({ h: sheet.h, strokes: sheet.strokes });
const commit = (strokes: Stroke[]) => {
	past.push(drawing());
	future = [];
	go({ h: sheet.h, strokes });
};
const go = ({ h, strokes }: Drawing) => {
	if (h === sheet.h) sheet.set(strokes);
	else {
		sheet.h = h;
		sheet.strokes = strokes;
		sheet.resize();
		drawMat();
	}
	sync();
	save();
};
const step = (from: Drawing[], to: Drawing[]) => {
	if (!from.length || live || busy) return;
	play('chosen');
	to.push(drawing());
	message = '';
	go(from.pop()!);
};
const undo = () => step(past, future);
const redo = () => step(future, past);
const save = () => {
	try {
		if (isDrawn(sheet.strokes)) localStorage.setItem(DRAFT, JSON.stringify({ h: sheet.h, strokes: sheet.strokes, who: nameBox.value, words: wordsBox.value }));
		else localStorage.removeItem(DRAFT);
	} catch {
		// Storage is blocked or full: the drawing lasts as long as the page.
	}
};
const setMirror = (on: boolean) => {
	state.mirror = on;
	pad.toggleAttribute('data-mirror', on);
	act('mirror').setAttribute('aria-pressed', String(on));
};
/** A new sheet, with or without something on it. */
const fresh = (started: boolean) => {
	past = [];
	future = [];
	message = '';
	sheet.h = paper.clientWidth < 460 ? HEIGHTS[1] : HEIGHTS[0];
	const { d, half } = STARTERS[state.starter];
	const drop = (sheet.h - HEIGHTS[0]) / 2;
	sheet.strokes = started
		? d.map((one): Stroke => {
				const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
				path.setAttribute('d', one);
				const length = path.getTotalLength();
				const count = Math.max(4, Math.round(length / 14));
				const p = Array.from({ length: count + 1 }, (_, i) => {
					const { x, y } = path.getPointAtLength((length * i) / count);
					return [Math.round(x), Math.round(y + drop), 70];
				}).flat();
				return { t: 'start', c: 'ink', s: 2, p };
			})
		: [];
	setMirror(started && !!half);
	sheet.resize();
	drawMat();
	sync();
	save();
};

/* ---------- What's chosen, and what the hint says ---------- */
const coarse = matchMedia('(pointer: coarse)');
export const say = (text?: string) => {
	if (text !== undefined) message = text;
	const drawn = isDrawn(sheet.strokes);
	const tap = coarse.matches && !awake;
	const started = sheet.strokes.length > 0;
	const words = message || (drawn ? (tap ? 'Tap the paper to go on' : '') : `${started ? STARTERS[state.starter].say : 'Draw anything.'}${tap ? ' Tap the paper to start.' : ''}`);
	const line = hint.querySelector('p')!;
	if (line.textContent !== words) line.textContent = words;
	hint.hidden = !words;
	act('another').hidden = drawn;
	act('blank').hidden = drawn || !started;
};
const sync = () => {
	const mark = (selector: string, value: string) => {
		for (const one of pad.querySelectorAll<HTMLElement>(`[data-${selector}]`)) {
			const on = one.dataset[selector] === value;
			one.setAttribute('aria-checked', String(on));
			one.tabIndex = on ? 0 : -1;
		}
	};
	mark('tool', state.tool);
	mark('ink', state.ink);
	mark('size', String(state.size));
	pad.dataset.holding = state.ink;
	act('undo').disabled = !past.length;
	act('redo').disabled = !future.length;
	act('clear').disabled = !isDrawn(sheet.strokes);
	say();
};
const pick = (choice: Partial<typeof state>) => {
	// Reaching for an ink means wanting to draw with it.
	if (choice.ink && state.tool === 'eraser') state.tool = 'brush';
	Object.assign(state, choice);
	play('chosen');
	sync();
};
const straighten = () => act('straight').setAttribute('aria-pressed', String(state.straight || state.shift));

const acts: Record<string, () => void> = {
	undo,
	redo,
	straight() {
		state.straight = !state.straight;
		straighten();
	},
	mirror: () => setMirror(!state.mirror),
	grid() {
		const plain = pad.toggleAttribute('data-plain');
		act('grid').setAttribute('aria-pressed', String(!plain));
	},
	clear() {
		if (live || busy) return;
		play('sheetCleared');
		commit([]);
		pad.classList.remove('worried');
		say('All gone. Undo brings it back.');
		// The button can't be pressed now, and focus would be lost with it.
		act('undo').focus({ preventScroll: true });
	},
	another() {
		state.starter = (state.starter + 1) % STARTERS.length;
		play('pageTurned');
		fresh(true);
	},
	blank() {
		play('pageTurned');
		fresh(false);
	},
};
pad.addEventListener('click', ({ target }) => {
	const button = (target as Element).closest<HTMLElement>('button');
	if (!button) return;
	const { act, tool, ink, size } = button.dataset;
	if (act) acts[act]?.();
	if (tool) pick({ tool: tool as Tool });
	if (ink) pick({ ink: ink as Ink });
	if (size) pick({ size: Number(size) as Stroke['s'] });
});
// The eyes on the paper know what that button does.
act('clear').addEventListener('pointerenter', () => pad.classList.add('worried'));
act('clear').addEventListener('pointerleave', () => pad.classList.remove('worried'));
form.addEventListener('input', save);

/* ---------- The hand ---------- */
const at = ({ clientX, clientY }: { clientX: number; clientY: number }): [number, number] => {
	const { left, top, width, height } = paper.getBoundingClientRect();
	return [Math.round(((clientX - left) / width) * WIDE), Math.round(((clientY - top) / height) * sheet.h)];
};
const onButton = (e: Event) => !!(e.target as Element).closest('button');
let lastPen = -Infinity;
paper.addEventListener('pointerdown', (e) => {
	if (e.pointerType === 'pen') lastPen = e.timeStamp;
	if (e.button || live || busy || onButton(e)) return;
	// A palm resting beside a stylus isn't drawing.
	if (e.pointerType === 'touch' && (!awake || !e.isPrimary || e.timeStamp - lastPen < 400)) return;
	e.preventDefault();
	paper.focus({ preventScroll: true });
	paper.setPointerCapture(e.pointerId);
	pointer = e.pointerId;
	down(...at(e), e);
});
paper.addEventListener('click', (e) => {
	if (awake || onButton(e)) return;
	awake = true;
	paper.classList.add('awake');
	say();
});
paper.addEventListener('pointermove', (e) => {
	const point = at(e);
	if (live && e.pointerId !== pointer) return;
	if (e.pointerType !== 'touch' || live) {
		read(point);
		circle(point);
	}
	if (!live) return;
	const batch = e.getCoalescedEvents?.() ?? [];
	for (const one of batch.length ? batch : [e]) move(...at(one), one);
});
const lift = (e: PointerEvent) => {
	if (live && e.pointerId === pointer) up();
	if (e.pointerType === 'touch') {
		circle();
		read();
	}
};
paper.addEventListener('pointerup', lift);
paper.addEventListener('pointercancel', lift);
paper.addEventListener('pointerleave', () => {
	if (live) return;
	circle();
	read();
});
// iOS starts its magnifier on a long press, even here.
paper.addEventListener('touchstart', (e) => awake && !onButton(e) && e.cancelable && e.preventDefault(), { passive: false });
const sleep = () => {
	if (!awake || live) return;
	awake = false;
	paper.classList.remove('awake');
	say();
};
document.addEventListener('pointerdown', (e) => !pad.contains(e.target as Node) && sleep());
new IntersectionObserver(([entry]) => !entry.isIntersecting && sleep()).observe(paper);

/* ---------- The keyboard ---------- */
const shift = ({ key, type }: KeyboardEvent) => {
	if (key !== 'Shift') return;
	state.shift = type === 'keydown';
	straighten();
};
addEventListener('keydown', shift);
addEventListener('keyup', shift);
addEventListener('blur', () => {
	state.shift = false;
	straighten();
});
const WAYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
pad.addEventListener('keydown', (e) => {
	const target = e.target as HTMLElement;
	if (target.matches('input') || !dots.hidden) return;
	const key = e.key.toLowerCase();
	const command = e.ctrlKey || e.metaKey;
	const way = WAYS[e.key];
	let done = true;
	if (command && key === 'z') (e.shiftKey ? redo : undo)();
	else if (command && key === 'y') redo();
	else if (command || e.altKey) done = false;
	else if (way && target.role === 'radio') {
		// Within a group, the arrows choose, as they do for any radio button.
		const all = [...target.closest('[role=radiogroup]')!.querySelectorAll<HTMLElement>('[role=radio]')];
		const next = all[(all.indexOf(target) + (way[0] || way[1]) + all.length) % all.length];
		next.focus();
		next.click();
	} else if (way && target === paper) {
		const by = e.shiftKey ? 50 : 12;
		pen ??= [WIDE / 2, sheet.h / 2];
		pen = [Math.min(WIDE, Math.max(0, pen[0] + way[0] * by)), Math.min(sheet.h, Math.max(0, pen[1] + way[1] * by))];
		read(pen);
		if (live) move(...pen);
		circle(pen);
	} else if (key === ' ' && target === paper) {
		pen ??= [WIDE / 2, sheet.h / 2];
		if (live) up();
		else if (!busy) {
			down(...pen);
			if (state.tool === 'eye') up();
		}
		circle(pen);
	} else if (!e.shiftKey && TOOLS[Number(key) - 1]) pick({ tool: TOOLS[Number(key) - 1] });
	else if (key === 'g' && !e.shiftKey) acts.grid();
	else if (key === 'm' && !e.shiftKey) acts.mirror();
	else if (key === '[' || key === ']') pick({ size: Math.min(3, Math.max(1, state.size + (key === ']' ? 1 : -1))) as Stroke['s'] });
	else done = false;
	if (done) e.preventDefault();
});
paper.addEventListener('blur', () => {
	if (live && pointer === -1) up();
	circle();
	read();
});

/* ---------- The site inspector ---------- */
const visit = (remark: string) =>
	new Promise<string>((answer) => {
		dots.querySelector('p')!.textContent = remark;
		dots.hidden = false;
		play('drawingDone');
		dots.querySelector('button')!.focus({ preventScroll: true });
		const leave = (choice: string) => {
			stop.abort();
			dots.hidden = true;
			answer(choice);
		};
		const stop = new AbortController();
		dots.addEventListener('click', ({ target }) => {
			const choice = (target as Element).closest<HTMLElement>('[data-answer]')?.dataset.answer;
			if (choice) leave(choice);
		}, { signal: stop.signal });
		dots.addEventListener('keydown', (e) => {
			if (e.key !== 'Escape') return;
			e.stopPropagation();
			leave('');
		}, { signal: stop.signal });
	});
/** Whether it can go. The answer is no when there's nothing on the paper, or the inspector had it changed. */
export const passes = async () => {
	if (!isDrawn(sheet.strokes)) {
		say('Draw something first. One line is enough.');
		paper.scrollIntoView({ block: 'center', behavior: calm.matches ? 'instant' : 'smooth' });
		return false;
	}
	const found = inspect(sheet.strokes);
	if (!found) return true;
	const choice = await visit(found.remark);
	if (choice === 'send') return true;
	if (choice === 'rocket') {
		commit([...sheet.strokes, ...rocket(found.box).map((one) => ({ ...one }))]);
		play('eyeStuck');
		say('That’s better. Ready when you are.');
	}
	if (choice === 'clear') acts.clear();
	else paper.focus({ preventScroll: true });
	return false;
};

/* ---------- For wall.ts ---------- */
export const hold = (on: boolean) => {
	busy = on;
	pad.toggleAttribute('data-busy', on);
};
export const nextSheet = () => {
	wordsBox.value = '';
	state.starter = (state.starter + 1) % STARTERS.length;
	fresh(true);
};
export const load = (from: Drawing) => {
	if (busy || live) return;
	past.push(drawing());
	future = [];
	setMirror(false);
	message = '';
	go(from);
	pad.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth', block: 'start' });
	paper.focus({ preventScroll: true });
};

/* ---------- Setting up ---------- */
let kept: (Drawing & { who?: unknown; words?: unknown }) | undefined;
try {
	const found = JSON.parse(localStorage.getItem(DRAFT) ?? 'null');
	const clean = cleanDrawing(found);
	if (clean) kept = { ...clean, who: found.who, words: found.words };
} catch {
	// Nothing was kept, or it can't be read.
}
if (kept) {
	sheet.h = kept.h;
	sheet.strokes = kept.strokes;
	nameBox.value ||= String(kept.who ?? '').slice(0, MOST.name);
	wordsBox.value ||= String(kept.words ?? '').slice(0, MOST.words);
	sheet.resize();
	drawMat();
	sync();
} else fresh(true);
let width = paper.clientWidth;
onResize(paper, () => {
	if (!paper.clientWidth || paper.clientWidth === width) return;
	const turned = paper.clientWidth < 460 !== width < 460;
	width = paper.clientWidth;
	if (live) up();
	// The paper only changes its shape while there's nothing on it to lose.
	if (turned && !isDrawn(sheet.strokes) && !past.length) fresh(sheet.strokes.length > 0);
	else sheet.resize();
});
pad.toggleAttribute('data-ready', true);
