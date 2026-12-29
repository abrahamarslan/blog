// Checks the site against its own design rules: `npm run design`, and part of `npm run check`.
// The rules are in src/styles/tokens.css. A measurement that belongs to a drawing, such as the distance
// from a spine's top to its title or the size of its letters, can opt out with /* drawing */ at the end of its line.
import { readFileSync, readdirSync } from 'node:fs';

const STEPS = ['0', '0.5', '1', '2', '3', '4', '6', '8', '12', '16'];
const rules = [
	{
		find: /(?<![\w-])(?:(?:padding|margin)(?:-[a-z-]+)?|(?:row-|column-)?gap)\s*:[^;{}]*?[\d.]rem/,
		say: 'Use a step from the scale, such as var(--s-4), for padding, margin and gap.',
	},
	{
		find: /(?<![\w-])border(?:-[a-z-]+)?\s*:[^;{}]*?(?<![\d.])(?!(?:0|1|1\.5|3)px)[\d.]+px/,
		say: 'A border is 1px, 1.5px or 3px.',
	},
	{ find: /(?<![\w-])border-radius\s*:(?!\s*(?:0\b|50%))/, say: 'Corners are square. Only points and people are round (50%).' },
	{ find: /(?<![\w-])min-height\s*:\s*(?:2\.[3-9]\d*|3\.\d+)rem/, say: 'Anything you press is var(--control) tall, or var(--bar) for a row of buttons.' },
	{ find: /(?<![\w-])font(?:-size)?\s*:(?!.*var\(--rem\))[^;/]*\d(?:rem|px|pt)\b/, say: 'Use one of the six text sizes, such as var(--t-small).' },
	{ find: /(?<![\w-])font(?:-weight)?\s*:\s*(?:italic\s+)?(?:[12358]00|9\d\d)\b|(?<![\w-])font-(?:medium|light|black)\b/, say: 'Weights are 400, 600 and 700.' },
	{ find: /(?<![\w-])text-(?:\[[\d.]+(?:rem|px)\]|xs|sm|base|lg|[2-9]?xl)(?![\w-])/, say: 'Use one of the six text sizes, such as text-(length:--t-small).', only: '.astro' },
	{
		find: new RegExp(String.raw`(?<![\w-])-?(?:[pm][trblxy]?|gap(?:-[xy])?|space-[xy])-(?!(?:${STEPS.join('|').replaceAll('.', '\\.')})(?![\d.]))[\d.]+`),
		say: `Use one of these steps: ${STEPS.join(', ')}.`,
		only: '.astro',
	},
];

const root = new URL('../src/', import.meta.url);
let wrong = 0;
for (const file of readdirSync(root, { recursive: true }).sort()) {
	if (!/\.(css|astro)$/.test(file)) continue;
	readFileSync(new URL(file, root), 'utf8')
		.split('\n')
		.forEach((line, i) => {
			if (line.includes('/* drawing */')) return;
			for (const { find, say, only } of rules) {
				if ((only && !file.endsWith(only)) || !find.test(line)) continue;
				wrong++;
				console.log(`src/${file}:${i + 1}  ${line.trim()}\n  ${say}\n`);
			}
		});
}
console.log(wrong ? `${wrong} to fix.` : 'Every size, space, edge and control follows the design rules.');
process.exitCode = wrong ? 1 : 0;
