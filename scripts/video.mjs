// Gets a video of your own ready for a post:  npm run video -- recording.mov --title "How a page splits"
// It makes a smaller copy that starts at once, a first picture, and small pictures for the ruler, all in
// public/videos/. Your original stays as it was. It needs ffmpeg.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { parseArgs, promisify } from 'node:util';

const run = promisify(execFile);
const { values, positionals } = parseArgs({ allowPositionals: true, options: { title: { type: 'string' }, at: { type: 'string' }, loop: { type: 'boolean' } } });
const [file] = positionals;
const stop = (words) => {
	console.error(words);
	process.exit(1);
};
if (positionals.length !== 1) stop('Say which video: npm run video -- recording.mov --title "How a page splits"');
const exists = (path) => stat(path).then(() => true, () => false);
if (!(await exists(file))) stop(`There's no ${file}.`);

const words = basename(file, extname(file)).replace(/[-_\s]+/g, ' ').trim();
const title = values.title ?? words[0].toUpperCase() + words.slice(1);
const slug = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const to = (ending) => join('public/videos', `${slug}${ending}`);
if (await exists(to('.mp4'))) stop(`${to('.mp4')} is already there. Give this one another --title.`);

const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).catch((error) => stop(error.code === 'ENOENT' ? 'This needs ffmpeg. Install it from ffmpeg.org first.' : `${file} couldn't be read.`));
const length = Number(probe.stdout);
const ffmpeg = (...args) => run('ffmpeg', ['-v', 'error', '-nostdin', '-n', ...args], { maxBuffer: 1e8 });
await mkdir('public/videos', { recursive: true });
const folder = await mkdtemp(join(tmpdir(), 'video-'));
try {
	// Even numbers, at most 1080 on the short side, and with the index first so it can start before it's all here.
	const size = "scale='if(gt(iw,ih),-2,min(1080,iw))':'if(gt(iw,ih),min(1080,ih),-2)',scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p";
	const sound = values.loop ? ['-an'] : ['-c:a', 'aac', '-b:a', '128k'];
	await ffmpeg('-i', file, '-map', '0:v:0', ...(values.loop ? [] : ['-map', '0:a:0?']), '-map_metadata', '-1', '-vf', size, '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', ...sound, '-movflags', '+faststart', to('.mp4'));
	await ffmpeg('-ss', values.at ?? String(Math.min(1, length / 4)), '-i', to('.mp4'), '-frames:v', '1', '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libwebp', '-quality', '76', to('.webp'));
	if (!values.loop && length >= 20) {
		// At most a hundred, ten in a row.
		const every = Math.max(2, Math.ceil(length / 100));
		const count = Math.ceil(length / every);
		await ffmpeg('-i', to('.mp4'), '-frames:v', '1', '-vf', `fps=1/${every},scale=160:-2,tile=10x${Math.ceil(count / 10)}`, '-c:v', 'libwebp', '-quality', '60', to('.previews.webp'));
		await ffmpeg('-i', to('.mp4'), '-frames:v', '1', '-vf', 'scale=160:-2', join(folder, 'one.png'));
		const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(folder, 'one.png')]);
		const [w, h] = stdout.trim().split(',').map(Number);
		const clock = (t) => new Date(t * 1000).toISOString().slice(11, 23);
		const cues = Array.from({ length: count }, (_, i) => `${clock(i * every)} --> ${clock(Math.min(length, (i + 1) * every))}\n/videos/${slug}.previews.webp#xywh=${(i % 10) * w},${Math.floor(i / 10) * h},${w},${h}`);
		await writeFile(to('.previews.vtt'), `WEBVTT\n\n${cues.join('\n\n')}\n`);
	}
} catch (error) {
	stop(`ffmpeg stopped: ${error.stderr || error.message}`);
} finally {
	await rm(folder, { recursive: true, force: true });
}
const { size } = await stat(to('.mp4'));
const mb = size / 1e6;
console.log(`${to('.mp4')} is ready, ${mb.toFixed(1)} MB. Put this on a line of its own:\n\n[${values.loop ? 'loop' : 'video'}](/videos/${slug}.mp4 "${title.replaceAll('"', '\\"')}")\n`);
if (!values.loop) console.log(`Captions go in ${to('.vtt')}, and what's said shows under the video.`);
if (mb > 25) console.log('That’s large for this repo. YouTube, or a host for files, would suit it better.');
