// One picture and everything that's known about it. The build writes its details into its own page with
// describe(), and the viewer uses the same function, so the two always agree.
import { IMAGES } from '../consts';
import { tagPath } from './tag-path';
import { type Icon, icon } from './icons';
import { type Moment, clock, describeLight, drawDial } from './sun';

export const KINDS = {
	photo: { one: 'Photo', many: 'Photos' },
	diagram: { one: 'Diagram', many: 'Diagrams' },
	screenshot: { one: 'Screenshot', many: 'Screenshots' },
	saved: { one: 'Saved', many: 'Saved' },
} as const;
export type Kind = keyof typeof KINDS;

export interface Mark {
	/** The middle, and the size, in percent of the picture. */
	x: number;
	y: number;
	w?: number;
	h?: number;
	name: string;
	who: boolean;
	/** What stands on it: initials for a person, a number for a thing. */
	sign: string;
	/** HTML. */
	text?: string;
	url?: string;
}
export interface Picture {
	slug: string;
	title: string;
	alt: string;
	kind: Kind;
	set?: string;
	tags: string[];
	/** 2026, 2026-11 or 2026-11-14. */
	date?: string;
	/** Set when the time and its time zone are known. */
	moment?: Moment;
	/** The time, even without a time zone. */
	time?: string;
	place?: string;
	at?: [number, number];
	exact: boolean;
	facing?: number;
	focal?: number;
	camera: string[];
	credit?: { name: string; url?: string; license?: string };
	/** HTML. */
	caption?: string;
	details?: string;
	marks: Mark[];
	before?: string;
	scale?: { perPixel: number; unit: string };
	mat?: string;
	color: string;
	palette: string[];
	src: string;
	/** About 640 pixels tall. */
	thumb: string;
	w: number;
	h: number;
	/** The pages that show it. */
	used: { href: string; title: string; kind: string }[];
	draft: boolean;
}

export const picturePath = (slug: string) => `/images/${slug}/`;
export const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const plural = (n: number, one: string) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "14 Nov 2026", "Nov 2026" or "2026", whichever is known. */
export const dateOf = (date = '') => {
	const [year, month, day] = date.split('-').map(Number);
	return [day, month && MONTHS[month - 1], year].filter(Boolean).join(' ');
};

/* ---------- Where ---------- */
const RAD = Math.PI / 180;
export const EARTH = 6371;
export const kilometers = ([a, b]: [number, number], [c, d]: [number, number]) => {
	const half = (degrees: number) => Math.sin((degrees * RAD) / 2) ** 2;
	return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(half(c - a) + Math.cos(a * RAD) * Math.cos(c * RAD) * half(d - b))));
};
const coordinates = ({ at, exact }: Picture) => {
	const say = (value: number, [more, less]: string) => `${Math.abs(value).toFixed(exact ? 4 : 2)}° ${value < 0 ? less : more}`;
	return `${exact ? '' : 'About '}${say(at![0], 'NS')}, ${say(at![1], 'EW')}`;
};

/** The photos taken before and after this one, which the globe joins with a line. */
export function journey(picture: Picture, all: Picture[]) {
	if (!picture.at || !picture.date) return {};
	const order = (one: Picture) => `${one.date} ${one.time ?? ''} ${one.slug}`;
	const stops = all.filter(({ at, date }) => at && date).sort((a, b) => order(a).localeCompare(order(b)));
	const i = stops.findIndex(({ slug }) => slug === picture.slug);
	return { earlier: stops[i - 1], later: i < 0 ? undefined : stops[i + 1] } as { earlier?: Picture; later?: Picture };
}
/** Halfway through whatever isn't known. */
const dayOf = ({ date = '' }: Picture) => {
	const [year, month, day] = date.split('-').map(Number);
	return Date.UTC(year, (month || 7) - 1, day || (month ? 15 : 1)) / 864e5;
};
const apart = (a: Picture, b: Picture) => {
	const days = Math.round(Math.abs(dayOf(a) - dayOf(b)));
	if (days < 1) return 'The same day';
	if (days < 14) return plural(days, 'day');
	if (days < 60) return plural(Math.round(days / 7), 'week');
	return days < 700 ? plural(Math.round(days / 30.4), 'month') : plural(Math.round(days / 365.25), 'year');
};

/** Pictures with the same hashtags, a rare one counting for more than a common one, and then the same set. */
function alike(picture: Picture, all: Picture[], skip: Picture[]) {
	const uses = new Map<string, number>();
	for (const tag of all.flatMap(({ tags }) => tags)) uses.set(tag, (uses.get(tag) ?? 0) + 1);
	const score = (other: Picture) =>
		other.tags.reduce((sum, tag) => sum + (picture.tags.includes(tag) ? 1 / Math.sqrt(uses.get(tag)!) : 0), 0) + (picture.set && other.set === picture.set ? 0.12 : 0);
	return all
		.filter((other) => other.slug !== picture.slug && !skip.includes(other))
		.map((other) => ({ other, score: score(other) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, 10)
		.map(({ other }) => other);
}

/* ---------- On the page ---------- */
const part = (sign: Icon, title: string, body: string) => `<section><h3>${icon(sign)}${title}</h3>${body}</section>`;
const small = (picture: Picture) =>
	`<li><a href="${picturePath(picture.slug)}" data-go="${picture.slug}"><img src="${escape(picture.thumb)}" alt="${escape(picture.title)}" width="${picture.w}" height="${picture.h}" loading="lazy" decoding="async" style="background:${escape(picture.mat ?? picture.color)}"></a></li>`;
const outside = (url: string, text: string) => `<a class="bp-link" href="${escape(url)}">${escape(text)}</a>`;

/**
 * The title and everything under it. `here` is the page it's shown on, which it won't point to.
 * Each part is left out when there's nothing to put in it.
 */
export function describe(picture: Picture, all: Picture[], { heading = 'h2', here = '' } = {}) {
	const { title, kind, date, time, place, at, caption, tags, credit, marks, moment, camera, palette, details } = picture;
	const facts: [Icon, string][] = [[kind, KINDS[kind].one]];
	if (date) facts.push(['calendar', [dateOf(date), time].filter(Boolean).join(', ')]);
	if (place && !(at && IMAGES.globe)) facts.push(['place', place]);
	const parts = [
		`<${heading} class="title" dir="auto">${escape(title)}</${heading}>`,
		`<ul class="facts">${facts.map(([sign, text]) => `<li>${icon(sign)}${escape(text)}</li>`).join('')}${picture.draft ? '<li><strong>Draft</strong></li>' : ''}</ul>`,
	];
	if (caption) parts.push(`<p class="caption" dir="auto">${caption}</p>`);
	if (tags.length > 0) parts.push(`<ul class="hashes" aria-label="Hashtags">${tags.map((tag) => `<li><a href="${tagPath(tag)}" rel="tag" dir="auto">#${escape(tag)}</a></li>`).join('')}</ul>`);
	if (credit) parts.push(`<p class="credit">By ${credit.url ? outside(credit.url, credit.name) : escape(credit.name)}${credit.license ? `, ${escape(credit.license)}` : ''}</p>`);

	if (marks.length > 0) {
		const someone = marks.some(({ who }) => who);
		const rows = marks.map(
			({ name, who, sign, text, url }, i) =>
				`<li><button type="button" data-mark="${i}"><i${who ? ' data-who' : ''}>${escape(sign)}</i><span><b dir="auto">${escape(name)}</b>${text ? `<small dir="auto">${text}</small>` : ''}</span></button>${url ? `<a href="${escape(url)}" aria-label="${escape(name)}, their page">${icon('out')}</a>` : ''}</li>`,
		);
		parts.push(part(someone ? 'people' : 'point', someone ? 'In this picture' : 'What to look at', `<ul class="marks">${rows.join('')}</ul>`));
	}

	const { earlier, later } = journey(picture, all);
	const near = at
		? all
				.filter((other) => other.slug !== picture.slug && other.at && kilometers(at, other.at) < 60)
				.sort((a, b) => kilometers(at, a.at!) - kilometers(at, b.at!))
				.slice(0, 8)
		: [];
	if (at && IMAGES.globe) {
		const trip = (other: Picture | undefined, way: 'earlier' | 'later') => {
			if (!other) return '<span></span>';
			const far = Math.round(kilometers(at, other.at!));
			const when = apart(picture, other);
			return `<a href="${picturePath(other.slug)}" data-go="${other.slug}" data-way="${way}">${way === 'earlier' ? icon('back') : ''}<span><b dir="auto">${escape((other.place ?? other.title).split(',')[0])}</b><small>${far < 1 ? 'Same place' : `${far.toLocaleString('en')} km away`}<br>${when}${when.startsWith('The') ? '' : ` ${way}`}</small></span>${way === 'later' ? icon('on') : ''}</a>`;
		};
		parts.push(
			part(
				'place',
				'Where',
				`<p class="spot"><b dir="auto">${escape(place ?? 'On the map')}</b><span>${coordinates(picture)}</span></p><div class="globe-place"></div>${earlier || later ? `<nav class="trips" aria-label="Photos taken before and after this one">${trip(earlier, 'earlier')}${trip(later, 'later')}</nav>` : ''}<p class="spot"><a class="bp-link" href="https://www.openstreetmap.org/?mlat=${at[0]}&amp;mlon=${at[1]}#map=${picture.exact ? 16 : 11}/${at[0]}/${at[1]}">See it on OpenStreetMap</a></p>${near.length > 0 ? `<h4>Taken nearby</h4><ul class="strip">${near.map(small).join('')}</ul>` : ''}`,
			),
		);
	}
	if (moment && IMAGES.light) {
		const { title: name, text } = describeLight(moment);
		parts.push(part('light', 'The light', `<div class="light">${drawDial(moment)}<p><b>${name}</b><span>${text}</span></p></div>`));
	}
	if (camera.length > 0 && IMAGES.camera) parts.push(part('photo', 'Camera', `<ul class="camera bp-facts">${camera.map((fact) => `<li>${escape(fact)}</li>`).join('')}</ul>`));
	if (palette.length > 2 && IMAGES.colors) {
		parts.push(part('colors', 'Colors', `<div class="swatches" role="group" aria-label="Copy a color">${palette.map((hex) => `<button type="button" data-hex="${hex}" style="--c:${hex}" aria-label="${hex}"><span>${hex}</span></button>`).join('')}</div>`));
	}
	if (details) parts.push(part('info', 'More about it', `<div class="details">${details}</div>`));

	const used = picture.used.filter(({ href }) => href !== here);
	if (used.length > 0) parts.push(part('link', 'Used in', `<ul class="used">${used.map(({ href, title, kind }) => `<li><a href="${href}"><small>${kind}</small><b dir="auto">${escape(title)}</b></a></li>`).join('')}</ul>`));
	const like = alike(picture, all, near);
	if (like.length > 0) parts.push(part('images', 'More like this', `<ul class="strip">${like.map(small).join('')}</ul>`));
	return parts.join('');
}

export { clock };
