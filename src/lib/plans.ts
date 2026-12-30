/** How things on the street are drawn: a plan in characters, with # for a window. No content is read
    here, so the browser can use it too. */

/** The lot's width, in characters. */
export const LOT = 36;

/** Lines, dark windows and lit ones, laid over each other because each has its own color. Under them,
    the veil is an x wherever the sun can't be seen. */
export interface Drawing {
	veil: string;
	lines: string;
	dark: string;
	lit: string;
}
interface Pane {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** In the plans below, # is a window. */
const GLASS = '#';
const PANE = ':';
const LIGHT = '%';

const panesOf = (plan: string[]) => {
	const taken = new Set<string>();
	const panes: Pane[] = [];
	const isGlass = (x: number, y: number) => plan[y]?.[x] === GLASS && !taken.has(`${x},${y}`);
	for (let y = 0; y < plan.length; y++) {
		for (let x = 0; x < plan[y].length; x++) {
			if (!isGlass(x, y)) continue;
			let [w, h] = [1, 1];
			while (isGlass(x + w, y)) w++;
			while (isGlass(x, y + h)) h++;
			for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) taken.add(`${x + i},${y + j}`);
			panes.push({ x, y, w, h });
		}
	}
	return panes;
};
/** People don't work in rows, so the lights come on here and there. The same ones every time. */
export const scatter = (i: number) => {
	const n = Math.sin((i + 1) * 78.233) * 43758.5453;
	return n - Math.floor(n);
};

/** Solid from one side to the other. */
const wall = (row: string) => row.replace(/\S(.*\S)?/, (all) => 'x'.repeat(all.length));

export function draw(plan: string[], count = Infinity): Drawing {
	const panes = panesOf(plan);
	const on = panes
		.map((pane, i) => ({ pane, at: scatter(i) }))
		.sort((a, b) => a.at - b.at)
		.slice(0, count)
		.map(({ pane }) => pane);
	const isOn = (x: number, y: number) => on.some((pane) => x >= pane.x && x < pane.x + pane.w && y >= pane.y && y < pane.y + pane.h);
	const each = (mark: (char: string, x: number, y: number) => string) => plan.map((row, y) => [...row].map((char, x) => mark(char, x, y)).join('')).join('\n');
	return {
		veil: plan.map(wall).join('\n'),
		lines: each((char) => (char === GLASS ? ' ' : char)),
		dark: each((char, x, y) => (char === GLASS && !isOn(x, y) ? PANE : ' ')),
		lit: each((char, x, y) => (char === GLASS && isOn(x, y) ? LIGHT : ' ')),
	};
}

/* ---------- What goes up on the lot ---------- */
export const STAGES = [
	{ id: 'survey', name: 'Survey', text: 'The lot is measured and the outline is agreed.' },
	{ id: 'frame', name: 'Frame', text: 'The structure stands. You can still see right through it.' },
	{ id: 'walls', name: 'Walls', text: 'Most of it is in. It’s still drafty.' },
	{ id: 'open', name: 'Open', text: 'The lights are on and the door is unlocked.' },
] as const;
export type Stage = (typeof STAGES)[number]['id'];

/** The building's width. */
const WIDE = 25;
/** All the same size, so one can turn into the next a row at a time. A name longer than the sign is cut. */
export function drawStages(name: string) {
	const most = 17;
	const said = name.length > most ? `${name.slice(0, most - 3)}...` : name;
	const sign = (width: number) => {
		const left = Math.floor((width - said.length) / 2);
		return ' '.repeat(left) + said + ' '.repeat(width - said.length - left);
	};
	const rows: Record<Stage, string[]> = {
		survey: [
			...Array<string>(9).fill(''),
			'  .-------------------.',
			`  |${sign(19)}|`,
			"  '--------+-+--------'",
			'  |        | |        |',
			'  |- - - - | | - - - -|',
			'  |        | |        |',
			'__|__,_____|_|___.____|__',
		],
		frame: [
			'',
			'',
			'  |     |     |     |',
			'  +-----+-----+-----+--',
			'  |    /|     |\\    |',
			'  |  /  |     |  \\  |',
			'  |/    |     |    \\|',
			'  +-----+-----+-----+--',
			'  |     |     |     |',
			'  |     |     |     |',
			'  +-----+-----+-----+--',
			'  .-------------------.',
			`  |${sign(19)}|`,
			"  '-------------------'",
			'  |     |     |     |',
			'__|_____|_____|_____|____',
		],
		walls: [
			'  |     |     |     |',
			'  +-----+-----+-----+--',
			'  |     |     |     |',
			'  |     |     |     |',
			'  +=====+=====+=====+--',
			'  |/////|/////|/////| |',
			'  |/###/|/###/|/###/| |',
			'  |/////|/////|/////| |',
			'  +=====+=====+=====+--',
			'  |/###/|/###/|/###/| |',
			'  |/////|/////|/////| |',
			'  .-------------------.',
			`  |${sign(19)}|`,
			"  '-------------------'",
			'  |/////|/   /|/////| |',
			'__|/////|/___/|/////|_|__',
		],
		open: [
			'       _________',
			'  ____|_________|____',
			' |___________________|',
			' |                   |',
			' |  ###   ###   ###  |',
			' |  ###   ###   ###  |',
			' |                   |',
			' |  ###   ###   ###  |',
			' |  ###   ###   ###  |',
			' |                   |',
			' |-------------------|',
			` |${sign(19)}|`,
			' |-------------------|',
			' |  ###  |   |  ###  |',
			' |  ###  |  .|  ###  |',
			'_|_______|___|_______|___',
		],
	};
	return STAGES.map(({ id }) => {
		const plan = rows[id].map((row) => row.padEnd(WIDE));
		// The sign can hold any words, so its # isn't a window.
		const { lines, dark, lit } = draw(plan.map((row) => (row.includes(said) ? row.replaceAll('#', '\uE000') : row)), id === 'open' ? 7 : 0);
		// The sun is behind it. Walls and the sign hide it, and it shows between the posts of a frame.
		const solid = (row: string, y: number) => id === 'open' || (id === 'walls' && y > 3) || /[.']-{9}/.test(row) || row.includes(said);
		const veil = plan.map((row, y) => (solid(row, y) ? wall(row) : row.replace(/\S/g, 'x'))).join('\n');
		return { veil, lines: lines.replaceAll('\uE000', '#'), dark, lit };
	});
}

/** What's in front of the sun, as spaces with the page's color behind them. */
export const veilOf = (rows: string) => rows.replace(/x+/g, (run) => `<i>${' '.repeat(run.length)}</i>`);

/* ---------- The crane ---------- */
export const CRANE = {
	rows: 22,
	/** Where the arm is, and how low the hook can go under it. */
	arm: 2,
	/** The trolley's place over the middle of the building. */
	middle: 15,
	/** Waiting for work. */
	rest: { at: 9, down: 2 },
} as const;

/** `at` is the trolley's column, and `down` how many rows of cable are out. */
export function drawCrane({ at, down }: { at: number; down: number }) {
	const rows = [
		'                             _/\\_   ',
		'                    __..--~~  || ~-.',
		'   <=/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\=[]=/\\[#]',
		...Array.from({ length: CRANE.rows - 4 }, (_, i) => `                              |${i % 2 ? '\\' : '/'}|   `),
		'                             _|_|_  ',
	].map((row) => [...row.padEnd(LOT)]);
	for (let y = 1; y <= down; y++) rows[CRANE.arm + y][at] = y === down ? 'J' : '|';
	return rows.map((row) => row.join('')).join('\n');
}
