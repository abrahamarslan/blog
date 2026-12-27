/** Where the sun was, from a time and a place. The same formulas as SunCalc, good to a fraction of a degree. */
const RAD = Math.PI / 180;

/** Its height above the horizon and its direction from north, in degrees. */
export function sunAt(time: number, [lat, lng]: [number, number]) {
	const days = time / 864e5 - 0.5 + 2440588 - 2451545;
	const anomaly = RAD * (357.5291 + 0.98560028 * days);
	const longitude = anomaly + RAD * (1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly)) + RAD * 102.9372 + Math.PI;
	const tilt = RAD * 23.4397;
	const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
	const ascension = Math.atan2(Math.sin(longitude) * Math.cos(tilt), Math.cos(longitude));
	const phi = RAD * lat;
	const hour = RAD * (280.16 + 360.9856235 * days) + RAD * lng - ascension;
	return {
		height: Math.asin(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hour)) / RAD,
		from: (Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi)) / RAD + 540) % 360,
	};
}
export type Sun = ReturnType<typeof sunAt>;

/** The sun is up until its top edge has gone, a little below the horizon. */
export const isUp = ({ height }: Sun) => height > -0.8;

const nameOf = ({ height, from }: Sun) => {
	if (height >= 6) return 'daylight';
	if (height >= -0.8) return 'golden hour';
	if (height >= -4) return from < 180 ? 'just before sunrise' : 'just after sunset';
	if (height >= -6) return 'blue hour';
	return height >= -18 ? 'twilight' : 'night';
};
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const wayOf = (degrees: number) => WAYS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];

export interface Moment {
	at: [number, number];
	/** Midnight that day, where the picture was taken. */
	midnight: number;
	/** Minutes after it. */
	minute: number;
	facing?: number;
	focal?: number;
}
export const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const sunOf = ({ at, midnight }: Moment, minute: number) => sunAt(midnight + minute * 6e4, at);

/** "17:12, golden hour" and a sentence about where the light came from. */
export function describeLight(moment: Moment, minute = moment.minute) {
	const sun = sunOf(moment, minute);
	const was = minute === moment.minute ? 'was' : 'would be';
	const sentences = [isUp(sun) ? `The sun ${was} ${Math.max(0, Math.round(sun.height))}° up in the ${wayOf(sun.from)}.` : `The sun ${was} below the horizon.`];
	if (moment.facing !== undefined && isUp(sun)) {
		const side = ((sun.from - moment.facing + 540) % 360) - 180;
		if (Math.abs(side) < 45) sentences.push('Shot into the light.');
		else if (Math.abs(side) > 135) sentences.push('Light from behind the camera.');
		else sentences.push(`Light from the ${side < 0 ? 'left' : 'right'}.`);
	}
	return { title: `${clock(minute)}, ${nameOf(sun)}`, text: sentences.join(' ') };
}

/** On a dial seen from above: the edge is the horizon and the middle is straight up. */
export function placeSun({ height, from }: Sun) {
	const r = 62 * (1 - Math.max(height, -14) / 90);
	return [r * Math.sin(from * RAD), -r * Math.cos(from * RAD)].map((n) => n.toFixed(1)) as [string, string];
}

/** The dial itself: the sun's way across the sky that day, and what the camera saw. */
export function drawDial(moment: Moment) {
	let day = '';
	let last = false;
	for (let minute = 0; minute <= 1440; minute += 10) {
		const sun = sunOf(moment, minute);
		const up = isUp(sun);
		if (up) day += `${last ? 'L' : 'M'}${placeSun(sun).join(' ')}`;
		last = up;
	}
	const sun = sunOf(moment, moment.minute);
	let view = '';
	if (moment.facing !== undefined) {
		const half = moment.focal ? Math.atan(18 / moment.focal) / RAD : 27;
		const edge = (degrees: number) => `${(54 * Math.sin(degrees * RAD)).toFixed(1)} ${(-54 * Math.cos(degrees * RAD)).toFixed(1)}`;
		view = `<path class="view" d="M0 0L${edge(moment.facing - half)}A54 54 0 0 1 ${edge(moment.facing + half)}Z"/><path class="camera" d="M-5-4H5V4H-5Z" transform="rotate(${moment.facing})"/>`;
	}
	return `<svg viewBox="-84 -84 168 168" aria-hidden="true"><circle class="horizon" r="62"/><path class="rings" d="M-62 0H62M0-62V62M41.3 0A41.3 41.3 0 1 1-41.3 0A41.3 41.3 0 1 1 41.3 0M20.7 0A20.7 20.7 0 1 1-20.7 0A20.7 20.7 0 1 1 20.7 0"/>${view}<path class="day" d="${day}"/><circle class="sun" r="6" transform="translate(${placeSun(sun).join(' ')})"${isUp(sun) ? '' : ' data-down'}/><g><text y="-68">N</text><text x="74" y="3.5">E</text><text y="75">S</text><text x="-74" y="3.5">W</text></g></svg>`;
}
