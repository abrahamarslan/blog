// What's in public/videos/ beside a video of your own: captions, a first picture and small ones for the ruler.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { type FileHandle, open } from 'node:fs/promises';
import { join } from 'node:path';
import { seconds } from './video-key';

const PUBLIC = join(process.cwd(), 'public');

export interface Line {
	from: number;
	to: number;
	text: string;
}
export interface Captions {
	lang: string;
	src: string;
}
export interface Beside {
	length?: number;
	ratio?: number;
	poster?: string;
	previews?: string;
	captions: Captions[];
	lines: Line[];
}

/** How long an .mp4 or .mov is, and its shape. Both are written in boxes inside boxes near its start or its end. */
async function measure(path: string) {
	const file = await open(path);
	const found: { length?: number; ratio?: number } = {};
	const at = async (position: number, length: number) => (await file.read(Buffer.alloc(length), 0, length, position)).buffer;
	const walk = async (from: number, to: number, file: FileHandle): Promise<void> => {
		for (let start = from; start + 8 <= to; ) {
			const head = await at(start, 16);
			const name = head.toString('latin1', 4, 8);
			const short = head.readUInt32BE(0);
			const size = short === 1 ? Number(head.readBigUInt64BE(8)) : short || to - start;
			if (size < 8) return;
			if (name === 'moov' || name === 'trak') await walk(start + 8, start + size, file);
			if (name === 'mvhd' || name === 'tkhd') {
				const box = await at(start + 8, Math.min(size - 8, 120));
				const long = box[0] === 1;
				if (name === 'mvhd') found.length = long ? Number(box.readBigUInt64BE(24)) / box.readUInt32BE(20) : box.readUInt32BE(16) / box.readUInt32BE(12);
				else {
					const matrix = long ? 52 : 40;
					const [w, h] = [box.readUInt32BE(matrix + 36), box.readUInt32BE(matrix + 40)];
					// A phone held upright films sideways and says to turn it.
					if (w && h) found.ratio = box.readInt32BE(matrix) === 0 ? h / w : w / h;
				}
			}
			start += size;
		}
	};
	try {
		await walk(0, (await file.stat()).size, file);
	} finally {
		await file.close();
	}
	return found;
}

/** A caption file's lines, without their styling. */
export function readLines(vtt: string): Line[] {
	const lines: Line[] = [];
	for (const block of vtt.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
		const [, from, to, words] = block.match(/([\d:]+)[.,]\d+\s+-->\s+([\d:]+)[.,]\d+[^\n]*\n([\s\S]+)/) ?? [];
		const text = words?.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
		// Automatic captions say each line again while the next one comes in.
		if (!text || lines.at(-1)?.text === text) continue;
		lines.push({ from: seconds(from) ?? 0, to: seconds(to) ?? 0, text });
	}
	return lines;
}

/** `address` is from the top of the site, such as /videos/clip.mp4. */
export async function beside(address: string, page: string): Promise<Beside> {
	const path = join(PUBLIC, decodeURIComponent(address));
	if (!existsSync(path)) throw new Error(`${page} shows ${address}, but there's no public${address}.`);
	return { ...(/\.(mp4|m4v|mov|m4a)$/i.test(path) ? await measure(path).catch(() => ({})) : {}), ...captionsFor(address.replace(/^\/videos\/|\.\w+$/g, '')) };
}
/** Files in public/videos/ with this name: name.vtt, name.ur.vtt, name.previews.vtt and name.jpg. */
export function captionsFor(name: string): Pick<Beside, 'captions' | 'lines' | 'poster' | 'previews'> {
	const all = existsSync(join(PUBLIC, 'videos')) ? readdirSync(join(PUBLIC, 'videos')) : [];
	const own = all.filter((file) => file.startsWith(`${name}.`)).map((file) => ({ rest: file.slice(name.length + 1), src: `/videos/${file}` }));
	const captions = own
		.flatMap(({ rest, src }) => {
			const lang = rest === 'vtt' ? 'en' : rest.match(/^([a-z]{2,3}(?:-[\w-]+)?)\.vtt$/i)?.[1];
			return lang ? [{ lang, src }] : [];
		})
		.sort((a, b) => Number(b.lang === 'en') - Number(a.lang === 'en'));
	return {
		captions,
		lines: captions[0] ? readLines(readFileSync(join(PUBLIC, captions[0].src), 'utf8')) : [],
		poster: own.find(({ rest }) => /^(webp|avif|jpe?g|png)$/i.test(rest))?.src,
		previews: own.find(({ rest }) => rest === 'previews.vtt')?.src,
	};
}
