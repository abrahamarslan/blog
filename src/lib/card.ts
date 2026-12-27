import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import satori from 'satori';
import sharp from 'sharp';

/** The size every site expects for the picture beside a shared link. */
export const CARD = { width: 1200, height: 630 };
const { width, height } = CARD;

// The drafting blue and its companions from tokens.css. A card has no light or dark.
const BLUE = '#0f2c82';
const PALE = '#b9caff';
const WHITE = '#ffffff';
const AMBER = '#ffb52e';

const require = createRequire(import.meta.url);
const font = (file: string) => readFile(require.resolve(`@fontsource/${file}.woff`));
const fonts = Promise.all([
	font('bricolage-grotesque/files/bricolage-grotesque-latin-400-normal'),
	font('bricolage-grotesque/files/bricolage-grotesque-latin-700-normal'),
	font('jetbrains-mono/files/jetbrains-mono-latin-400-normal'),
]);

const lines = (step: number, opacity: number) => {
	const path = [];
	for (let x = step; x < width; x += step) path.push(`M${x + 0.5} 0V${height}`);
	for (let y = step; y < height; y += step) path.push(`M0 ${y + 0.5}H${width}`);
	return `<path d="${path.join('')}" stroke="#fff" stroke-opacity="${opacity}"/>`;
};

// Squared paper, a hairline frame whose corners overrun, and the mark between its construction lines.
const sheet = `
	<rect width="${width}" height="${height}" fill="${BLUE}"/>
	${lines(30, 0.045)}${lines(120, 0.07)}
	<path d="M30 48.5H1170M30 581.5H1170M48.5 30V600M1151.5 30V600" stroke="${PALE}" stroke-opacity=".6"/>
	<g transform="translate(84 460)">
		<path d="M-14 .5H86M-14 87.5H86M.5 -14V102M72.5 -14V102" stroke="${PALE}" stroke-opacity=".55"/>
		<g transform="scale(.75)">
			<path fill="${PALE}" d="M36 52H96V90A26 26 0 0 1 70 116H36V104H70A14 14 0 0 0 84 90V64H36Z"/>
			<path fill="${WHITE}" d="M30 0H42V116H30V36H0V24H30Z"/>
		</g>
	</g>
	<rect x="1092" y="84" width="24" height="24" fill="${AMBER}"/>`;

const text = (children: string, style: object) => ({ type: 'div', props: { style, children } });

interface Card {
	/** The small line at the top, such as "DWG TB-001 · REV A". */
	label: string;
	title: string;
	description: string;
	/** Bottom right, beside the mark. */
	note: string;
}

/** Draws the card as a PNG. */
export async function drawCard({ label, title, description, note }: Card) {
	const [regular, bold, mono] = await fonts;
	const size = title.length <= 28 ? 88 : title.length <= 52 ? 74 : title.length <= 80 ? 60 : 50;
	const code = { fontFamily: 'JetBrains Mono', fontSize: 24, letterSpacing: 1, color: PALE };
	const words = await satori(
		{
			type: 'div',
			props: {
				style: { display: 'flex', flexDirection: 'column', width, height, padding: '80px 84px', fontFamily: 'Bricolage Grotesque' },
				children: [
					text(label, code),
					text(title, {
						marginTop: 40,
						maxWidth: 980,
						color: WHITE,
						fontSize: size,
						fontWeight: 700,
						letterSpacing: size * -0.02,
						lineHeight: 1.08,
						lineClamp: 3,
						display: 'block',
						textWrap: 'balance',
					}),
					text(description, {
						marginTop: 22,
						maxWidth: 900,
						color: PALE,
						fontSize: 31,
						lineHeight: 1.35,
						lineClamp: 2,
						display: 'block',
					}),
					text('techblueprint.org', { ...code, position: 'absolute', left: 196, bottom: 82, color: WHITE }),
					text(note, { ...code, position: 'absolute', right: 84, bottom: 82 }),
				],
			},
		} as Parameters<typeof satori>[0],
		{
			width,
			height,
			fonts: [
				{ name: 'Bricolage Grotesque', data: regular, weight: 400 },
				{ name: 'Bricolage Grotesque', data: bold, weight: 700 },
				{ name: 'JetBrains Mono', data: mono, weight: 400 },
			],
		},
	);
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${sheet}${words}</svg>`;
	return sharp(Buffer.from(svg)).png({ palette: true, quality: 95 }).toBuffer();
}
