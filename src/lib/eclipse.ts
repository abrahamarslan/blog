/** The sun and the moon, drawn in characters. ThemeToggle.astro moves them, and the server draws them at rest. */
export interface Sky {
	/** The moon's middle, in sun radii from the sun's. 0 is an eclipse, and AWAY is out of sight. */
	moon: number;
	/** Its size, in sun radii. */
	size: number;
	/** How much of the corona shows, 0 to 1. */
	glow: number;
}
export interface Grid {
	cols: number;
	rows: number;
	/** The sun's radius, in rows. */
	radius: number;
}

export const AWAY = 2.3;
export const DAY: Sky = { moon: AWAY, size: 1.05, glow: 0 };
export const NIGHT: Sky = { moon: 0, size: 1.05, glow: 1 };
/** On the blue sheet the moon is farther off and can't cover the sun, so a ring is left. */
export const RING: Sky = { moon: 0, size: 0.74, glow: 0 };

/** From faint to dense, and how the corona's threads lean as they go round. */
const RAMP = '.:-=+*#%@';
const THREADS = '-\\|/';
/** A character is this much of its line's height across, in the site's code font. */
export const NARROW = 0.6;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (from: number, to: number, n: number) => {
	const at = clamp((n - from) / (to - from));
	return at * at * (3 - 2 * at);
};
/** The same grain every time, so a drawing at rest is really at rest. */
const grainAt = (x: number, y: number) => {
	const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return n - Math.floor(n);
};

/** How much of a character's cell the sun fills, so the edge is round and not stairs. */
const PARTS = [-1 / 3, 0, 1 / 3];
const fill = (x: number, y: number, moon: number, drop: number, size: number, radius: number) => {
	let inside = 0;
	for (const down of PARTS) {
		for (const over of PARTS) {
			const [px, py] = [x + (over * NARROW) / radius, y + down / radius];
			if (Math.hypot(px, py) < 1 && Math.hypot(px - moon, py - drop) >= size) inside++;
		}
	}
	return inside / 9;
};

/** Three drawings to lay over each other, because each has its own color: sun, corona and flare. */
export function drawSky({ moon, size, glow }: Sky, { cols, rows, radius }: Grid, time = 0): [string, string, string] {
	const out = ['', '', ''] as [string, string, string];
	const small = radius < 4;
	const away = Math.abs(moon);
	const drop = -0.14 * moon;
	// The last point of sunlight, on the side the moon hasn't reached. A ring has none.
	const far = Math.hypot(moon, drop) || 1;
	const [beadX, beadY] = [-moon / far, -drop / far];
	const bead = size < 1 ? 0 : smooth(0.005, 0.05, away) * Math.exp(-(((away - 0.08) / 0.09) ** 2));
	const lit = smooth(0.15, 1.6, away);

	for (let row = 0; row < rows; row++) {
		const y = (row - (rows - 1) / 2) / radius;
		for (let col = 0; col < cols; col++) {
			const x = ((col - (cols - 1) / 2) * NARROW) / radius;
			const r = Math.hypot(x, y);
			const angle = Math.atan2(y, x);
			const grain = grainAt(col, row);
			let ink = 0;
			let layer = 0;
			let thread = false;
			const sun = r < 1.2 ? fill(x, y, moon, drop, size, radius) : 0;
			if (sun > 0) {
				const boil = Math.sin(x * 6 + time * 0.9 + Math.sin(y * 5)) * Math.sin(y * 7 - time * 0.7);
				ink = (0.36 + 0.58 * Math.sqrt(Math.max(0, 1 - r * r)) + (small ? 0.1 : 0.13 * boil + 0.06 * grain)) * (0.25 + 0.75 * sun);
			} else if (r >= 1) {
				const streams = 0.5 + 0.28 * Math.sin(angle * 3 + 1.1 + time * 0.07) + 0.22 * Math.sin(angle * 7 - time * 0.11 + 2);
				const corona = glow * Math.exp(-(r - 1) * ((small ? 2 : 1.7) + 2.6 * (1 - streams))) * (0.88 + 0.1 * Math.sin(angle * 23 + time * 0.5));
				const ray = small
					? Math.cos(angle * 8) > 0.6 && r > 1.3 && r < 1.55 ? 0.2 : 0
					: Math.cos(angle * 16 + time * 0.16) > 0.72 && r > 1.16 && r < 1.42 + 0.1 * Math.sin(angle * 8) ? 0.3 : 0;
				const rays = lit * (1 - glow) * Math.max(small ? 0 : 0.42 * Math.exp(-(r - 1) * 9), ray);
				if (corona >= rays) {
					ink = corona - (small ? 0 : 0.1 * grain);
					layer = 1;
					thread = !small && r > 1.12;
					// Flames at the rim.
					if (r < 1.1 && !small && Math.sin(angle * 5 + 0.6) + Math.sin(angle * 11) > 0.7) {
						layer = 2;
						ink = glow * 0.85;
						thread = false;
					}
				} else ink = rays;
				if (ink < (small ? 0.16 : 0.08)) ink = 0;
			}
			if (bead > 0.02) {
				const dx = Math.abs(x - beadX);
				const dy = Math.abs(y - beadY);
				const flash = bead * Math.max(1.7 * Math.exp(-Math.hypot(dx, dy) * 3), 1.2 * Math.exp(-dy * 14 - dx), 1.2 * Math.exp(-dx * 14 - dy * 1.3));
				if (flash > 0.09 && flash > ink) {
					ink = clamp(flash);
					layer = 2;
					thread = false;
				}
			}
			let mark = ' ';
			if (ink > 0) {
				mark = RAMP[Math.min(RAMP.length - 1, Math.floor(clamp(ink) * RAMP.length))];
				if (thread && ink > 0.13 && ink < 0.75) mark = THREADS[Math.floor(((angle / Math.PI) * 4 + 8.5) % 4)];
			}
			for (let i = 0; i < 3; i++) out[i] += i === layer ? mark : ' ';
		}
		if (row < rows - 1) for (let i = 0; i < 3; i++) out[i] += '\n';
	}
	return out;
}
