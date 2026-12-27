// Adds pictures to the gallery:  npm run picture -- photo.jpg another.png --title "Canal at dusk"
// It makes a smaller copy with nothing hidden inside, and a file to describe it in. Your original stays
// as it was. The camera's exact location is never written down: it's shown here, rounded, to copy if you want.
import { copyFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { parseArgs } from 'node:util';
import exifr from 'exifr';
import sharp from 'sharp';

const LONGEST = 3200;
const { values, positionals } = parseArgs({ allowPositionals: true, options: { title: { type: 'string' } } });
if (positionals.length === 0) {
	console.error('Say which pictures: npm run picture -- photo.jpg --title "Canal at dusk"');
	process.exit(1);
}
const exists = (path) => stat(path).then(() => true, () => false);
const quote = (text) => JSON.stringify(text);

for (const file of positionals) {
	if (!(await exists(file))) {
		console.error(`There's no ${file}.`);
		process.exitCode = 1;
		continue;
	}
	const type = extname(file).toLowerCase();
	const words = basename(file, extname(file)).replace(/[-_\s]+/g, ' ').trim();
	const title = (positionals.length === 1 && values.title) || words[0].toUpperCase() + words.slice(1);
	const slug = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
	const isDrawing = type === '.svg';
	const isPng = type === '.png';
	const picture = `${slug}${isDrawing ? '.svg' : isPng ? '.png' : '.jpg'}`;
	const [to, page] = [`assets/images/${picture}`, `src/content/images/${slug}.md`];
	if ((await exists(to)) || (await exists(page))) {
		console.error(`${slug} is already in the gallery. Give this one another --title.`);
		process.exitCode = 1;
		continue;
	}

	let exif = {};
	try {
		if (isDrawing) await copyFile(file, to);
		else {
			exif = (await exifr.parse(file, { gps: true, reviveValues: false }).catch(() => undefined)) ?? {};
			const small = sharp(file).rotate().resize(LONGEST, LONGEST, { fit: 'inside', withoutEnlargement: true });
			// Sharp leaves the metadata out unless it's asked to keep it.
			await (isPng ? small.png({ compressionLevel: 9 }) : small.jpeg({ quality: 88, mozjpeg: true })).toFile(to);
		}
	} catch (error) {
		console.error(/\.hei[cf]$/.test(type) ? `${file} is in Apple's own format. Export it as a JPEG first.` : `${file} couldn't be read: ${error.message}`);
		process.exitCode = 1;
		continue;
	}

	const [, day, time] = String(exif.DateTimeOriginal ?? '').match(/^(\d{4}:\d\d:\d\d) (\d\d:\d\d)/) ?? [];
	const zone = exif.OffsetTimeOriginal ?? exif.OffsetTime ?? '';
	const maker = String(exif.Make ?? '').split(' ')[0];
	const model = String(exif.Model ?? '').trim();
	const shutter = exif.ExposureTime && (exif.ExposureTime < 1 ? `1/${Math.round(1 / exif.ExposureTime)}` : String(exif.ExposureTime));
	const camera = [
		model && `name: ${quote(model.toLowerCase().includes(maker.toLowerCase()) ? model : `${maker} ${model}`)}`,
		exif.LensModel && `lens: ${quote(String(exif.LensModel).trim())}`,
		(exif.FocalLengthIn35mmFormat ?? exif.FocalLength) && `focal: ${Math.round(exif.FocalLengthIn35mmFormat ?? exif.FocalLength)}`,
		exif.FNumber && `aperture: ${Math.round(exif.FNumber * 10) / 10}`,
		shutter && `shutter: ${quote(shutter)}`,
		exif.ISO && `iso: ${exif.ISO}`,
	].filter(Boolean);
	const lines = [
		'---',
		`image: ${quote(picture)}`,
		`title: ${quote(title)}`,
		"# What's in it, for people who can't see it. Then take out `draft`.",
		"alt: ''",
		'draft: true',
		"caption: ''",
		`kind: ${isDrawing ? 'diagram' : isPng ? 'screenshot' : 'photo'}`,
		'tags: []',
		day && `taken: ${quote(`${day.replaceAll(':', '-')}T${time}${zone}`)}`,
		...(camera.length > 0 ? ['camera:', ...camera.map((fact) => `  ${fact}`)] : []),
		exif.GPSImgDirection && exif.GPSImgDirection >= 0 && `facing: ${Math.round(exif.GPSImgDirection)}`,
		'---',
		'',
	].filter((line) => line !== undefined && line !== false && line !== 0);
	await writeFile(page, lines.join('\n'));

	console.log(`\n${title}\n  Describe it in  ${page}\n  Show it with    ![[${slug}]]`);
	if (exif.latitude !== undefined) console.log(`  It knows where it was taken. To put it on the globe, add this, which is right to about a kilometer:\n    at: [${exif.latitude.toFixed(2)}, ${exif.longitude.toFixed(2)}]`);
	if (day && !zone) console.log("  Its time zone isn't known. Add one to `taken`, such as +05:00, to see where the sun was.");
}
