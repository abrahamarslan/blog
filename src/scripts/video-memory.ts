// What's used both before a video plays and while it does: where the reader stopped, kept in their
// browser, and going to a moment.
import { VIDEOS } from '../consts';

const KEY = 'video-at';
export const saved = (): Record<string, number> => {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
	} catch {
		return {};
	}
};
/** 0 forgets it. */
export const remember = (id: string, time: number) => {
	if (!VIDEOS.remember) return;
	const { [id]: _, ...rest } = saved();
	// The last forty are enough.
	const kept = Object.entries(rest).slice(-39);
	try {
		localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(time > 0 ? [...kept, [id, Math.floor(time)]] : kept)));
	} catch {
		// Storage is blocked, so it starts from the top next time.
	}
};

/** There's room beside the words. */
export const CORNER = '(width >= 80rem) and (height >= 36rem)';

/**
 * Goes to a moment as soon as the browser can. Safari forgets a jump made before it knows the length, and
 * right after that it says only the first instant can be reached, and stays there.
 */
const waiting = new WeakMap<HTMLMediaElement, () => void>();
const EVENTS = ['loadedmetadata', 'durationchange', 'progress', 'canplay', 'timeupdate'];
export const jump = (media: HTMLMediaElement, time: number) => {
	waiting.get(media)?.();
	const reaches = () => {
		const { seekable, readyState } = media;
		return readyState > 0 && seekable.length > 0 && seekable.end(seekable.length - 1) >= Math.min(time, (media.duration || time) - 0.5);
	};
	const stop = () => {
		for (const type of EVENTS) media.removeEventListener(type, go);
		waiting.delete(media);
	};
	const go = () => {
		if (!reaches()) return;
		stop();
		media.currentTime = time;
	};
	for (const type of EVENTS) media.addEventListener(type, go);
	waiting.set(media, stop);
	go();
};
