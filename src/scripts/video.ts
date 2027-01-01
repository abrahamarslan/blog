// Videos, before anyone presses play. The player itself is in video-player.ts, with Video.js in it, and
// only comes when it's needed. Until then a video is a picture, a ruler and some links.
import { VIDEOS } from '../consts';
import { clock } from '../lib/video-key';
import { copy, report } from './copy';
import { CORNER, jump, saved } from './video-memory';
import type { Player } from './video-player';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const figures = [...document.querySelectorAll<HTMLElement>('.bp-video')];
const players = new Map<HTMLElement, Player>();
const part = <T extends HTMLElement>(figure: Element, name: string) => figure.querySelector<T>(name);

/** Where each one begins when it's pressed. */
const begins = new Map<HTMLElement, number>();
const setBegin = (figure: HTMLElement, time: number, word: string) => {
	begins.set(figure, time);
	const length = Number(figure.dataset.length);
	part(figure, '[data-go]')?.replaceChildren(time > 0 ? `${word} ${clock(time)}` : 'Play');
	part(figure, '[data-now]')!.textContent = clock(time);
	part(figure, '.ruler')!.style.setProperty('--media-slider-fill', length ? `${(time / length) * 100}%` : '0%');
	const over = part(figure, '.over');
	if (over) over.hidden = time === 0;
};

/* ---------- Starting ---------- */
let loading: Promise<typeof import('./video-player')> | undefined;
const load = () => (loading ??= import('./video-player').catch((error) => ((loading = undefined), Promise.reject(error))));

export const start = async (figure: HTMLElement, at?: number) => {
	show(figure);
	const awake = players.get(figure);
	if (awake) {
		if (at !== undefined) awake.seek(at);
		return awake.play();
	}
	if (figure.dataset.state === 'waking') return;
	const from = at ?? begins.get(figure) ?? 0;
	figure.dataset.state = 'waking';
	// A phone only lets a video start with sound during the tap itself, so this can't wait for the rest.
	const media = part<HTMLVideoElement>(figure, 'video');
	if (media) {
		media.controls = false;
		if (from > 0) jump(media, from);
		media.play().catch(() => {});
	}
	try {
		const { wake } = await load();
		const player = await wake(figure, from, { others: () => [...players.values()], start });
		players.set(figure, player);
	} catch {
		// Offline, perhaps. The browser's own controls still work, and so does the link.
		if (media) media.controls = true;
		figure.dataset.state = media ? 'plain' : 'failed';
		const trouble = part(figure, '.trouble');
		if (!media && trouble) {
			trouble.textContent = 'The player didn’t load. Check your connection and press play again.';
			trouble.hidden = false;
		}
	}
};

/* ---------- A series shows one at a time ---------- */
export const show = (figure: HTMLElement) => {
	const series = figure.closest('.bp-series');
	if (!series || !figure.hasAttribute('data-later')) return;
	for (const one of series.querySelectorAll<HTMLElement>('.bp-video')) {
		if (one !== figure) players.get(one)?.pause();
		one.toggleAttribute('data-later', one !== figure);
	}
	for (const button of series.querySelectorAll<HTMLElement>('[data-for]')) {
		if (button.dataset.for !== figure.id) button.removeAttribute('aria-current');
		else {
			button.setAttribute('aria-current', 'true');
			const track = button.parentElement!;
			track.scrollTo({ left: button.offsetLeft - (track.clientWidth - button.offsetWidth) / 2, behavior: still.matches ? 'instant' : 'smooth' });
		}
	}
};
for (const button of document.querySelectorAll<HTMLElement>('.bp-series [data-for]')) {
	const figure = document.getElementById(button.dataset.for!)!;
	button.addEventListener('click', () => start(figure));
	const done = saved()[figure.id];
	if (done && figure.dataset.length) button.style.setProperty('--seen', String(done / Number(figure.dataset.length)));
}

/** A file's first few KB, once it's almost on the screen. It starts sooner, and Safari can lose its length without them. */
const near = new IntersectionObserver(
	(entries) => {
		for (const { target, isIntersecting } of entries) {
			if (!isIntersecting) continue;
			near.unobserve(target);
			const video = target.querySelector('video');
			if (video?.preload === 'none') video.preload = 'metadata';
		}
	},
	{ rootMargin: '400px' },
);

for (const figure of figures) {
	const cover = part<HTMLAnchorElement>(figure, '.cover');
	const video = part<HTMLVideoElement>(figure, 'video');
	// They come back if the player can't be loaded.
	if (video) {
		near.observe(figure);
		video.controls = false;
		if (!figure.dataset.length) {
			const known = () => {
				if (!Number.isFinite(video.duration) || figure.dataset.length) return;
				figure.dataset.length = String(Math.round(video.duration));
				figure.style.setProperty('--length', String(video.duration));
				for (const el of figure.querySelectorAll('[data-long]')) el.textContent = clock(video.duration);
				if (video.videoWidth) figure.style.setProperty('--ratio', String(video.videoWidth / video.videoHeight));
			};
			if (video.readyState > 0) known();
			else video.addEventListener('loadedmetadata', known, { once: true });
		}
	}
	const own = Number(figure.dataset.start ?? 0);
	const last = saved()[figure.id];
	if (VIDEOS.remember && last > 0) setBegin(figure, last, 'Continue from');
	else if (own) setBegin(figure, own, 'Play from');

	// The pointer arrives a moment before the press.
	figure.addEventListener('pointerenter', () => load().catch(() => {}), { once: true });
	figure.addEventListener('focusin', () => load().catch(() => {}), { once: true });
	cover?.addEventListener('click', (e) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		start(figure);
	});
	part(figure, '.over')?.addEventListener('click', () => {
		setBegin(figure, 0, '');
		start(figure, 0);
	});

	const asleep = () => !players.has(figure) && figure.dataset.state !== 'waking';
	const press = part(figure, '.play')!;
	// Once one video has been played, the others' buttons work too, so this one has to be first.
	const first = (e: Event) => {
		if (!asleep()) return;
		e.preventDefault();
		e.stopImmediatePropagation();
		start(figure);
	};
	press.addEventListener('click', first, true);
	part(figure, 'media-container')!.addEventListener('keydown', (e) => (e.key === ' ' || (e.key === 'Enter' && e.target === press) || e.key === 'k') && e.target !== cover && !e.ctrlKey && !e.metaKey && !e.altKey && first(e), true);
	// Anything else that starts it, such as a key on the keyboard.
	part(figure, 'video, youtube-video, hls-video')!.addEventListener('play', () => asleep() && start(figure));
	part(figure, '.ruler')!.addEventListener('click', (e) => {
		const length = Number(figure.dataset.length);
		if (!asleep() || !length) return;
		const box = part(figure, '.ruler')!.getBoundingClientRect();
		start(figure, Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * length);
	});
	const button = part(figure, '.copies')!;
	button.addEventListener('click', async () => {
		const time = Math.floor(players.get(figure)?.time() ?? 0);
		delete button.dataset.label;
		report(button, await copy(`${location.origin}${location.pathname}#${figure.id}${time > 3 ? `@${time}` : ''}`));
	});
}

/* ---------- Links to a moment: chapters, notes, what's said, and words in the text ---------- */
const moment = (hash: string) => {
	const [, id, time] = decodeURIComponent(hash).match(/^#(.+)@(\d+)$/) ?? [];
	const figure = id && document.getElementById(id);
	return figure ? { figure, time: Number(time) } : undefined;
};
document.addEventListener('click', (e) => {
	if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
	const link = e.target.closest<HTMLAnchorElement>('a[href^="#"]');
	const line = link ? undefined : e.target.closest<HTMLElement>('.said-all [data-t]');
	// Selecting words isn't pressing them.
	if (line && getSelection()?.isCollapsed === false) return;
	const to = link ? moment(link.hash) : line && { figure: line.closest<HTMLElement>('.bp-video')!, time: Number(line.dataset.t) };
	if (!to) return;
	e.preventDefault();
	start(to.figure, to.time);
	// On a wide screen it comes along in the corner. Otherwise the page goes to it, and Back returns.
	const box = (part(to.figure, '.stage') ?? to.figure).getBoundingClientRect();
	const seen = box.bottom > 80 && box.top < innerHeight - 80;
	if (seen || (part(to.figure, '.stage') && VIDEOS.corner && matchMedia(CORNER).matches)) return;
	history.pushState(null, '', link?.hash ?? `#${to.figure.id}@${to.time}`);
	to.figure.scrollIntoView({ block: 'start', behavior: still.matches ? 'instant' : 'smooth' });
});

/** An address that was shared. It waits there, because a page that starts talking on its own is rude. */
const arrive = () => {
	const to = moment(location.hash);
	if (!to) return;
	show(to.figure);
	if (players.has(to.figure)) players.get(to.figure)!.seek(to.time);
	else setBegin(to.figure, to.time, 'Play from');
	to.figure.scrollIntoView({ block: 'start', behavior: 'instant' });
};
arrive();
addEventListener('hashchange', arrive);

/* ---------- The silent ones, which play while they're on the screen ---------- */
const loops = [...document.querySelectorAll<HTMLElement>('.bp-loop')];
if (loops.length > 0) {
	const saves = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
	const watch = new IntersectionObserver(
		(entries) => {
			for (const { target, isIntersecting } of entries) {
				const video = target.querySelector('video')!;
				if (!isIntersecting) video.pause();
				else if (!target.hasAttribute('data-held')) video.play().catch(() => {});
			}
		},
		{ threshold: 0.35 },
	);
	for (const figure of loops) {
		const video = figure.querySelector('video')!;
		const button = figure.querySelector('button')!;
		video.muted = true;
		button.hidden = false;
		// Someone who asked for less motion, or less data, presses it first.
		figure.toggleAttribute('data-held', still.matches || Boolean(saves));
		const say = () => {
			button.setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
			figure.toggleAttribute('data-paused', video.paused);
		};
		say();
		video.addEventListener('play', say);
		video.addEventListener('pause', say);
		const toggle = () => {
			figure.toggleAttribute('data-held', !video.paused);
			if (video.paused) video.play().catch(() => {});
			else video.pause();
		};
		button.addEventListener('click', toggle);
		video.addEventListener('click', toggle);
		watch.observe(figure);
	}
}
