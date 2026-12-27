// The sounds themselves, made on the spot with Web Audio, so there are no files to download.
// This file is only fetched once somebody turns sound on.
import { SOUND } from '../consts';

let ctx: AudioContext;
let out: GainNode;
let room: ConvolverNode;
let pink: AudioBuffer;
let white: AudioBuffer;

const buffer = (seconds: number, channels: number, fill: (data: Float32Array) => void) => {
	const made = ctx.createBuffer(channels, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
	for (let channel = 0; channel < channels; channel++) fill(made.getChannelData(channel));
	return made;
};
const noise = () => Math.random() * 2 - 1;

const build = () => {
	ctx = new AudioContext();
	out = ctx.createGain();
	out.gain.value = SOUND.volume;
	out.connect(ctx.destination);
	// A small, soft room: 160 ms, with no hiss.
	room = ctx.createConvolver();
	room.buffer = buffer(0.16, 2, (data) => {
		let soft = 0;
		for (let i = 0; i < data.length; i++) {
			soft = soft * 0.72 + noise() * 0.28;
			data[i] = soft * (1 - i / data.length) ** 3.2 * 0.35;
		}
	});
	const wet = ctx.createGain();
	wet.gain.value = SOUND.room ? 0.28 : 0;
	room.connect(wet).connect(out);
	white = buffer(1.2, 1, (data) => {
		for (let i = 0; i < data.length; i++) data[i] = noise();
	});
	pink = buffer(1.2, 1, (data) => {
		let [a, b, c] = [0, 0, 0];
		for (let i = 0; i < data.length; i++) {
			const w = noise();
			a = 0.997 * a + w * 0.029;
			b = 0.985 * b + w * 0.032;
			c = 0.95 * c + w * 0.048;
			data[i] = (a + b + c + w * 0.02) * 2.2;
		}
	});
};

/* ---------- Two building blocks: a puff of paper and a tap ---------- */
const vary = (by: number) => 1 + noise() * by;
/** Rises and falls softly, so a speaker never clicks. */
const shape = (at: number, attack: number, dur: number, peak: number, dry?: boolean) => {
	const level = ctx.createGain();
	level.gain.setValueAtTime(0.0001, at);
	level.gain.linearRampToValueAtTime(peak, at + attack);
	level.gain.exponentialRampToValueAtTime(0.0001, at + dur);
	level.connect(out);
	if (!dry) level.connect(room);
	return level;
};
interface Puff {
	from: number;
	to: number;
	dur: number;
	peak: number;
	start?: number;
	attack?: number;
	q?: number;
	crisp?: boolean;
	dry?: boolean;
}
const puff = ({ from, to, dur, peak, start = 0, attack = 0.012, q = 1.4, crisp, dry }: Puff) => {
	const at = ctx.currentTime + start;
	const source = new AudioBufferSourceNode(ctx, { buffer: crisp ? white : pink, playbackRate: vary(0.04) });
	const band = new BiquadFilterNode(ctx, { type: 'bandpass', Q: q });
	band.frequency.setValueAtTime(from, at);
	band.frequency.exponentialRampToValueAtTime(to, at + dur);
	source.connect(band).connect(shape(at, Math.min(attack, dur * 0.45), dur, peak, dry));
	source.start(at, Math.random() * 0.5, dur + 0.02);
};
interface Tap {
	from: number;
	to?: number;
	dur: number;
	peak: number;
	start?: number;
	attack?: number;
	/** Nothing above this many hertz. */
	cut?: number;
	type?: OscillatorType;
	dry?: boolean;
}
const tap = ({ from, to = from, dur, peak, start = 0, attack = 0.004, cut = 3200, type = 'sine', dry }: Tap) => {
	const at = ctx.currentTime + start;
	const tone = new OscillatorNode(ctx, { type });
	tone.frequency.setValueAtTime(from, at);
	tone.frequency.exponentialRampToValueAtTime(to, at + dur);
	tone.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cut })).connect(shape(at, attack, dur, peak, dry));
	tone.start(at);
	tone.stop(at + dur + 0.02);
};

/* ---------- The palette ---------- */
export const recipes = {
	/** A knock on cloth over board. `tall` is 0 to 1. */
	bookSpine(tall = 0.5) {
		const pitch = (310 - tall * 90) * vary(0.02);
		tap({ from: pitch, to: pitch * 0.68, dur: 0.045, peak: 0.11, type: 'triangle', cut: 1100 });
		puff({ from: 900, to: 600, dur: 0.024, peak: 0.05, attack: 0.003, q: 1.8 });
	},
	/** Heavy paper going over. */
	pageTurn() {
		puff({ from: 620, to: 1650, dur: 0.145, peak: 0.13, attack: 0.045, q: 1.1 });
		puff({ from: 2200, to: 1100, dur: 0.095, peak: 0.032, attack: 0.02, q: 1.6, start: 0.055, crisp: true });
	},
	/** A sheet unfolding, then a catch. */
	expand() {
		puff({ from: 420, to: 1350, dur: 0.155, peak: 0.11, attack: 0.03, q: 1.2 });
		tap({ from: 540, to: 780, dur: 0.038, peak: 0.055, start: 0.09, cut: 1800 });
		tap({ from: 1280, to: 720, dur: 0.016, peak: 0.04, start: 0.14, type: 'triangle', cut: 2400, dry: true });
	},
	collapse() {
		puff({ from: 1150, to: 380, dur: 0.088, peak: 0.095, attack: 0.01, q: 1.3 });
		tap({ from: 560, to: 320, dur: 0.042, peak: 0.055, start: 0.02, cut: 1200 });
	},
	/** An index tab, up and down. */
	marginOpen() {
		puff({ from: 1100, to: 1900, dur: 0.04, peak: 0.06, attack: 0.005, q: 1.8 });
		tap({ from: 620, to: 840, dur: 0.04, peak: 0.05, cut: 2000 });
	},
	marginClose() {
		tap({ from: 700, to: 460, dur: 0.034, peak: 0.048, cut: 1600 });
	},
	/** A drawer that shuts twice. */
	download() {
		tap({ from: 740, to: 520, dur: 0.028, peak: 0.075, type: 'triangle', cut: 1800 });
		tap({ from: 440, to: 330, dur: 0.09, peak: 0.09, start: 0.055, cut: 1400 });
		puff({ from: 950, to: 550, dur: 0.045, peak: 0.05, attack: 0.005, q: 1.5, start: 0.05 });
	},
	/** Two soft taps on china, a fifth apart. */
	copyShare() {
		tap({ from: 784, dur: 0.075, peak: 0.065, cut: 2600 });
		tap({ from: 1175, dur: 0.11, peak: 0.055, start: 0.042, cut: 2800 });
	},
	/** One click of a caliper. */
	vernierTick() {
		const pitch = 1450 * vary(0.04);
		tap({ from: pitch, to: pitch * 0.42, dur: 0.011, peak: 0.055, attack: 0.001, type: 'triangle', dry: true });
	},
	themeLight() {
		tap({ from: 980, to: 1340, dur: 0.022, peak: 0.065, type: 'triangle', cut: 2600, dry: true });
		puff({ from: 2800, to: 2200, dur: 0.016, peak: 0.025, attack: 0.002, q: 2, crisp: true, dry: true });
	},
	themeDark() {
		tap({ from: 620, to: 340, dur: 0.028, peak: 0.08, type: 'triangle', cut: 1300, dry: true });
		puff({ from: 900, to: 450, dur: 0.02, peak: 0.04, attack: 0.002, q: 1.6, dry: true });
	},
	/** A chord that opens. */
	subscribe() {
		tap({ from: 523.25, dur: 0.26, peak: 0.06, attack: 0.012, cut: 2000 });
		tap({ from: 783.99, dur: 0.28, peak: 0.05, attack: 0.012, start: 0.045, cut: 2200 });
		tap({ from: 1174.66, dur: 0.32, peak: 0.038, attack: 0.015, start: 0.095, cut: 2400 });
	},
	/** A shutter, then light. */
	cyanotype() {
		tap({ from: 1100, to: 420, dur: 0.015, peak: 0.06, type: 'triangle', cut: 2000, dry: true });
		puff({ from: 320, to: 980, dur: 0.26, peak: 0.09, attack: 0.05, q: 1, start: 0.015 });
		tap({ from: 261.6, to: 392, dur: 0.28, peak: 0.065, attack: 0.04, start: 0.025, cut: 1400 });
	},
	/** A lens ring. */
	scaleZoom() {
		tap({ from: 480, to: 290, dur: 0.05, peak: 0.075, type: 'triangle', cut: 1400 });
		puff({ from: 1400, to: 700, dur: 0.045, peak: 0.05, attack: 0.006, q: 2.2 });
	},
	/** The same ring, turned the other way. */
	scaleReturn() {
		tap({ from: 300, to: 500, dur: 0.05, peak: 0.07, type: 'triangle', cut: 1700 });
		puff({ from: 750, to: 1500, dur: 0.045, peak: 0.05, attack: 0.006, q: 2.2 });
	},
	/** Two quick strokes of a pencil. */
	redlinePencil() {
		puff({ from: 2600, to: 1900, dur: 0.065, peak: 0.042, attack: 0.008, q: 2.6, crisp: true });
		puff({ from: 2100, to: 3100, dur: 0.075, peak: 0.038, attack: 0.008, q: 2.8, start: 0.055, crisp: true });
	},
	/** A rubber stamp. */
	checkedStamp() {
		tap({ from: 138, to: 48, dur: 0.095, peak: 0.22, attack: 0.003, cut: 420 });
		puff({ from: 640, to: 260, dur: 0.036, peak: 0.11, attack: 0.003, q: 1.2 });
	},
	/** A tuning fork, three notes. */
	easterEggFound() {
		for (const [i, note] of [587.33, 880, 1318.51].entries()) {
			tap({ from: note, dur: 0.34, peak: 0.058 - i * 0.01, attack: 0.006, start: i * 0.065, cut: 2800 });
			tap({ from: note * 2, dur: 0.18, peak: 0.014, attack: 0.006, start: i * 0.065 });
		}
	},
};

/* ---------- The plotter's motor and pen ---------- */
let motor: { tone: OscillatorNode; level: GainNode } | undefined;
/** `speed` is how far the carriage moved in this frame. 0 is still, and undefined switches it off. */
export const hum = (speed?: number) => {
	if (speed === undefined) {
		motor?.tone.stop();
		motor = undefined;
		return;
	}
	if (!ctx || ctx.state !== 'running') return;
	if (!motor) {
		motor = { tone: new OscillatorNode(ctx, { type: 'triangle', frequency: 110 }), level: new GainNode(ctx, { gain: 0 }) };
		motor.tone.connect(motor.level).connect(out);
		motor.tone.start();
	}
	motor.tone.frequency.setTargetAtTime(110 + Math.min(speed, 40) * 14, ctx.currentTime, 0.02);
	motor.level.gain.setTargetAtTime(speed > 0.1 ? 0.022 : 0, ctx.currentTime, 0.03);
	stay();
};
export const nib = (down: boolean) => {
	if (!ctx || ctx.state !== 'running') return;
	tap({ from: down ? 320 : 520, to: down ? 140 : 760, dur: 0.03, peak: 0.07, dry: true });
};

/* ---------- Waking up and going back to sleep ---------- */
let idle = 0;
/** Left running, it would keep a phone's audio awake. */
const stay = () => {
	clearTimeout(idle);
	idle = window.setTimeout(() => ctx.suspend(), 3000);
};
export const wake = async () => {
	if (!ctx) build();
	stay();
	// A browser only allows sound after a click or a key. Before that, silence, not a queue.
	if (ctx.state !== 'running') {
		if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
		await ctx.resume();
	}
	return ctx.state === 'running';
};
export const sleep = () => {
	hum();
	ctx?.suspend();
};
