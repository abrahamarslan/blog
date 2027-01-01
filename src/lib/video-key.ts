/** What's kept about a video on YouTube, in src/data/videos.json, under its number or its list's. */
export interface KeptVideo {
	title: string;
	by: string;
	/** The channel's page. */
	home?: string;
	/** In seconds. YouTube doesn't say how long a list is. */
	length?: number;
	/** The day it was published, such as 2014-11-10. */
	date?: string;
	/** Its width divided by its height. */
	ratio: number;
	/** In assets/videos/. */
	poster?: { file: string; w: number; h: number };
	/** The day it was found to be gone from YouTube. */
	gone?: string;
}
export type Kept = Record<string, KeptVideo | { failed: string }>;

/** "1:05", "1:02:05", "65", "65s" or "1m5s", in seconds. */
export function seconds(time: string) {
	const text = time.trim();
	if (/^\d+(:[0-5]?\d){1,2}$/.test(text)) return text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
	const [whole, h, m, s] = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/) ?? [];
	return whole ? Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0) : undefined;
}
/** 65 is "1:05", and 3725 is "1:02:05". */
export function clock(time: number) {
	const t = Math.max(0, Math.floor(time));
	const [h, m, s] = [Math.floor(t / 3600), Math.floor(t / 60) % 60, String(t % 60).padStart(2, '0')];
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export interface OnYouTube {
	/** The name it's kept under. */
	key: string;
	list: boolean;
	short: boolean;
	start: number;
}
/** The video or the list in a YouTube address, whichever of its many forms was copied. */
export function youTube(address: string): OnYouTube | undefined {
	let url: URL;
	try {
		url = new URL(address.replaceAll('&amp;', '&'));
	} catch {
		return;
	}
	const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
	if (!['youtu.be', 'youtube.com', 'youtube-nocookie.com'].includes(host)) return;
	const [first, second] = url.pathname.split('/').filter(Boolean);
	const id = host === 'youtu.be' ? first : first === 'watch' ? url.searchParams.get('v') : /^(embed|shorts|live|v)$/.test(first) ? second : undefined;
	const list = url.searchParams.get('list');
	const start = seconds(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '') ?? 0;
	if (id && /^[\w-]{11}$/.test(id)) return { key: id, list: false, short: first === 'shorts', start };
	return first === 'playlist' && list && /^[\w-]{12,}$/.test(list) ? { key: list, list: true, short: false, start: 0 } : undefined;
}
export const watchUrl = ({ key, list }: Pick<OnYouTube, 'key' | 'list'>, at = 0) => (list ? `https://www.youtube.com/playlist?list=${key}` : `https://www.youtube.com/watch?v=${key}${at ? `&t=${Math.floor(at)}s` : ''}`);
