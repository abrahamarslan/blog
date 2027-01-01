// A video that's playing: Video.js, and what this site adds to it. It shows the chapter and the words
// you're hearing, repeats a part, goes along in the corner, and starts the next one in a series.
import '@videojs/html/video/player';
import '@videojs/html/ui/container';
import '@videojs/html/ui/play-button';
import '@videojs/html/ui/seek-button';
import '@videojs/html/ui/mute-button';
import '@videojs/html/ui/volume-slider';
import '@videojs/html/ui/time-slider';
import '@videojs/html/ui/slider-track';
import '@videojs/html/ui/slider-buffer';
import '@videojs/html/ui/slider-fill';
import '@videojs/html/ui/slider-thumb';
import '@videojs/html/ui/slider-preview';
import '@videojs/html/ui/slider-value';
import '@videojs/html/ui/thumbnail';
import '@videojs/html/ui/playback-rate-button';
import '@videojs/html/ui/captions-button';
import '@videojs/html/ui/pip-button';
import '@videojs/html/ui/fullscreen-button';
import '@videojs/html/ui/hotkey';
import '@videojs/html/ui/status-announcer';
import { VIDEOS } from '../consts';
import { clock } from '../lib/video-key';
import { announce } from './copy';
import { tell } from './note';
import { CORNER, jump, remember } from './video-memory';

export interface Player {
	play: () => void;
	pause: () => void;
	seek: (time: number) => void;
	time: () => number;
}
interface Around {
	/** The other players on the page. */
	others: () => Player[];
	start: (figure: HTMLElement, at?: number) => void;
}

const ENGINES: Record<string, () => Promise<unknown>> = {
	youtube: () => import('@videojs/html/media/youtube-video'),
	stream: () => import('@videojs/html/media/hls-video'),
};
/** Chooses the marks as src/lib/videos.ts does, for a video whose length wasn't known until now. */
const STEPS = [1, 5, 10, 30, 60, 120, 300, 600, 1800, 3600];

export async function wake(figure: HTMLElement, from: number, { others, start }: Around): Promise<Player> {
	const part = <T extends HTMLElement>(name: string) => figure.querySelector<T>(name);
	const all = (name: string) => [...figure.querySelectorAll<HTMLElement>(name)];
	const kind = figure.dataset.kind!;
	const root = part<HTMLElement & { store: Store }>('video-player')!;
	const stage = part('.stage');
	const cover = part('.cover');
	const ruler = part('.ruler')!;
	const media = part<HTMLMediaElement>('youtube-video, hls-video, video')!;
	const isYouTube = kind === 'youtube';
	if (isYouTube && from > 0) media.setAttribute('src', `${media.getAttribute('src')!.replace(/&t=\w+/, '')}&t=${Math.floor(from)}s`);
	const speed = part<HTMLElement & { rates: readonly number[] }>('.speed')!;
	speed.rates = VIDEOS.speeds;
	await ENGINES[kind]?.();
	const { store } = root;

	const next = part('.next')!;
	const rest = part('.rest')!;

	/* ---------- Trouble ---------- */
	const trouble = part('.trouble');
	const fail = (words: string) => {
		figure.dataset.state = 'failed';
		if (!trouble) return tell(words);
		trouble.textContent = `${words} `;
		const link = document.createElement('a');
		link.href = part<HTMLAnchorElement>('.view')?.href ?? media.getAttribute('src')!;
		link.textContent = isYouTube ? 'Watch it on YouTube' : 'Open the file';
		trouble.append(link);
		trouble.hidden = false;
	};
	const recover = () => {
		if (figure.dataset.state !== 'awake') figure.dataset.state = 'awake';
		if (rest.inert && next.hidden) rest.inert = false;
		if (trouble) trouble.hidden = true;
	};

	/* ---------- Its length ---------- */
	let length = Number(figure.dataset.length ?? 0);
	const measure = (duration: number) => {
		if (!Number.isFinite(duration) || duration <= 0 || Math.abs(duration - length) < 1.5) return;
		length = duration;
		figure.dataset.length = String(Math.round(duration));
		figure.style.setProperty('--length', String(duration));
		for (const el of all('[data-long]')) el.textContent = clock(duration);
		const marks = part('.marks')!;
		for (const old of marks.querySelectorAll('i')) old.remove();
		const step = STEPS.find((step) => duration / step <= 15) ?? 7200;
		for (let t = step; t < duration; t += step) {
			const mark = document.createElement('i');
			mark.style.setProperty('--t', String(t));
			marks.prepend(mark);
		}
	};

	/* ---------- Where it is: the chapter, the note and the words ---------- */
	const chapters = all('.chapters [data-t]');
	const notes = all('.bp-mine [data-t]');
	const words = all('.said-all [data-t]');
	const timeOf = (el: HTMLElement) => Number(el.dataset.t);
	const lastBefore = (list: HTMLElement[], time: number) => list.findLast((el) => timeOf(el) <= time + 0.2);
	const now = part('[data-now]')!;
	const saidNow = part('[data-said]')!;
	const nameOf = (chapter?: HTMLElement) => chapter?.querySelector('span')?.textContent ?? '';
	const said = part('.said-all');
	const scroller = said?.querySelector('ol');
	const peek = part('.bp-mine .peek');
	const firstPeek = peek?.textContent;
	/** Someone who's reading ahead isn't pulled back. */
	let reading = 0;
	for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) scroller?.addEventListener(type, () => (reading = Date.now()), { passive: true });
	const mark = (list: HTMLElement[], current?: HTMLElement) => {
		if (current?.hasAttribute('data-on')) return false;
		for (const el of list) el.toggleAttribute('data-on', el === current);
		return Boolean(current);
	};
	const follow = (time: number) => {
		const text = clock(time);
		if (now.textContent !== text) now.textContent = text;
		const chapter = lastBefore(chapters, time);
		if (mark(chapters, chapter)) {
			saidNow.textContent = nameOf(chapter);
			const track = chapter!.parentElement!;
			if (!track.matches(':hover, :focus-within')) track.scrollTo({ left: chapter!.offsetLeft - (track.clientWidth - chapter!.offsetWidth) / 2, behavior: 'smooth' });
		}
		// A note is about its moment, not about everything after it.
		const note = lastBefore(notes, time);
		const near = note && time - timeOf(note) < 12 ? note : undefined;
		mark(notes, near);
		if (peek) {
			const says = near?.querySelector('span')?.textContent ?? firstPeek!;
			if (peek.textContent !== says) peek.textContent = says;
			peek.toggleAttribute('data-on', Boolean(near));
		}
		const line = lastBefore(words, time);
		if (mark(words, line) && said!.hasAttribute('open') && Date.now() - reading > 5000) {
			const box = line!.getBoundingClientRect();
			const frame = scroller!.getBoundingClientRect();
			if (box.top < frame.top + 8 || box.bottom > frame.bottom - 40) scroller!.scrollBy({ top: box.top - frame.top - frame.height / 3, behavior: 'smooth' });
		}
	};
	// On the ruler, the chapter under the pointer.
	const under = part('[data-chapter]')!;
	ruler.addEventListener('pointermove', (e) => {
		const box = ruler.getBoundingClientRect();
		const at = ((e.clientX - box.left) / box.width) * length;
		const name = nameOf(lastBefore(chapters, at));
		if (under.textContent !== name) under.textContent = name;
	});

	/* ---------- Repeating a part: press where it starts, press where it ends, press to stop ---------- */
	const repeat = part('.repeat')!;
	const band = part('.again')!;
	let one: number | undefined;
	let two: number | undefined;
	const drawBand = () => {
		const end = two ?? store.currentTime;
		ruler.toggleAttribute('data-repeats', one !== undefined);
		repeat.toggleAttribute('data-on', one !== undefined);
		if (one === undefined || !length) return;
		band.toggleAttribute('data-late', one / length > 0.5);
		band.style.setProperty('--from', String(one / length));
		band.style.setProperty('--to', String(Math.max(one, end) / length));
		band.firstElementChild!.textContent = clock(Math.max(0, end - one));
	};
	const nameRepeat = (label: string) => repeat.setAttribute('aria-label', label);
	repeat.addEventListener('click', () => {
		if (one === undefined) {
			one = store.currentTime;
			nameRepeat('Repeat up to here');
			tell(`Repeats from ${clock(one)}. Press it again where the part ends.`);
		} else if (two === undefined && store.currentTime - one >= 1) {
			two = store.currentTime;
			nameRepeat('Stop repeating');
			tell(`Repeats ${clock(one)} to ${clock(two)}. Press it again to stop.`);
			seek(one);
		} else {
			one = two = undefined;
			nameRepeat('Repeat a part');
			tell('It plays on.');
		}
		drawBand();
	});

	/* ---------- In the corner ---------- */
	const screen = part('.screen')!;
	const aside = part('.aside');
	const wide = matchMedia(CORNER);
	let seen = true;
	let away = false;
	const place = () => {
		if (!aside) return;
		const goes = VIDEOS.corner && !seen && !away && wide.matches && !document.fullscreenElement && figure.dataset.state === 'awake' && (!store.paused || screen.hasAttribute('data-corner'));
		screen.toggleAttribute('data-corner', goes);
		aside.hidden = !goes;
	};
	if (stage) {
		new IntersectionObserver(
			([entry]) => {
				seen = entry.isIntersecting;
				if (seen) away = false;
				place();
			},
			{ threshold: 0.15 },
		).observe(stage);
		wide.addEventListener('change', place);
	}
	part('[data-back]')?.addEventListener('click', () => {
		figure.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
		part('.play')!.focus({ preventScroll: true });
	});
	part('[data-away]')?.addEventListener('click', () => {
		away = true;
		store.pause();
		place();
	});

	/* ---------- The next in a series ---------- */
	const later = figure.nextElementSibling?.matches('.bp-video') ? (figure.nextElementSibling as HTMLElement) : undefined;
	let count = 0;
	const stay = () => {
		clearInterval(count);
		next.hidden = true;
		rest.hidden = false;
	};
	const offer = () => {
		if (!later) return;
		stay();
		const title = later.querySelector('header b')?.textContent ?? 'the next one';
		let left = VIDEOS.next;
		const line = document.createElement('span');
		const go = document.createElement('button');
		const no = document.createElement('button');
		go.type = no.type = 'button';
		go.textContent = 'Play it';
		no.textContent = 'Stay';
		const say = () => (line.textContent = left > 0 ? `Next in ${left}: ${title}` : `Next: ${title}`);
		const leave = () => {
			stay();
			start(later);
		};
		say();
		go.addEventListener('click', leave);
		no.addEventListener('click', stay);
		next.replaceChildren(line, ...(left > 0 ? [no] : []), go);
		next.hidden = false;
		rest.hidden = true;
		announce(left > 0 ? `Next in ${left} seconds: ${title}` : `Next: ${title}`);
		if (left > 0) {
			count = window.setInterval(() => {
				// It waits while nobody's looking.
				if (document.hidden) return;
				left--;
				if (left > 0) say();
				else leave();
			}, 1000);
		}
	};

	/* ---------- Everything that changes ---------- */
	const seek = (time: number) => {
		if (two !== undefined && one !== undefined && (time < one - 0.5 || time > two + 0.5)) {
			one = two = undefined;
			nameRepeat('Repeat a part');
			drawBand();
		}
		if (isYouTube) store.seek(time);
		else jump(media, time);
		follow(time);
	};
	const player: Player = { play: () => void store.play().catch(() => {}), pause: () => store.pause(), seek, time: () => store.currentTime };
	let wasPaused = true;
	let wasEnded = false;
	let wasError: unknown;
	let keptAt = -10;
	const button = document.querySelector<HTMLElement>(`[data-for="${CSS.escape(figure.id)}"]`);
	const update = () => {
		const { currentTime: time, paused, ended, started, duration, error } = store;
		measure(duration);
		if (started || time > 0) {
			if (!error) recover();
			follow(time);
		}
		if (error !== wasError) {
			wasError = error;
			if (error) fail(isYouTube ? 'YouTube won’t play this one here.' : 'This one didn’t load.');
		}
		if (one !== undefined) {
			if (two !== undefined && time >= two && !store.seeking) store.seek(one);
			if (two === undefined) drawBand();
		}
		if (paused !== wasPaused) {
			wasPaused = paused;
			if (!paused) {
				stay();
				for (const other of others()) if (other !== player) other.pause();
			}
			place();
		}
		if (ended !== wasEnded) {
			wasEnded = ended;
			if (ended) offer();
		}
		if (length > 0 && started && (Math.abs(time - keptAt) > 5 || ended)) {
			keptAt = time;
			// The first and last moments aren't worth coming back to.
			remember(figure.id, !figure.hasAttribute('data-list') && time > 15 && time < length - 15 ? time : 0);
			button?.style.setProperty('--seen', String(ended ? 1 : time / length));
		}
	};
	store.subscribe(update);

	if (!isYouTube) {
		// YouTube's own picture answers a press by itself.
		media.addEventListener('click', () => (store.paused ? player.play() : player.pause()));
		if (kind !== 'sound') media.addEventListener('dblclick', () => part('.full')?.click());
	}

	for (const other of others()) other.pause();
	if (kind === 'stream' && from > 0) jump(media, from);
	if (store.paused) player.play();
	update();
	if (cover?.contains(document.activeElement) || document.activeElement === document.body) part('.play')!.focus({ preventScroll: true });
	// Some phones only let YouTube start from its own button, so it's uncovered either way.
	const uncover = () => figure.dataset.state === 'waking' && recover();
	media.addEventListener('loadedmetadata', () => setTimeout(uncover, 1500), { once: true });
	setTimeout(() => {
		if (figure.dataset.state === 'waking' && !store.started) fail(isYouTube ? 'YouTube isn’t answering. Something may be blocking it.' : 'This one isn’t loading.');
	}, 12000);
	return player;
}

/** The parts of Video.js's store used here. */
interface Store {
	paused: boolean;
	ended: boolean;
	started: boolean;
	seeking: boolean;
	currentTime: number;
	duration: number;
	error: unknown;
	play: () => Promise<void>;
	pause: () => void;
	seek: (time: number) => Promise<number>;
	subscribe: (changed: () => void) => () => void;
}
