import { type CollectionEntry, getCollection } from 'astro:content';
import { AUTHOR } from '../consts';
import { type Format, SMALL, nameOf, plain, tex } from './cite';

export type Talk = CollectionEntry<'talks'>;
export type Given = Talk['data']['given'][number];

/** Each time it was given, newest first. */
export const timesOf = ({ data }: Talk) => data.given.toSorted((a, b) => b.date.valueOf() - a.date.valueOf());
/** The latest time, which can be one that's still to come. */
export const lastOf = (talk: Talk) => timesOf(talk)[0];

/** Every visible talk, newest first. Drafts are only visible in dev. */
export async function getTalks() {
	const talks = await getCollection('talks', ({ data }) => import.meta.env.DEV || !data.draft);
	const refs = talks.map(({ data }) => data.ref);
	const twice = refs.find((ref, i) => refs.indexOf(ref) !== i);
	if (twice) throw new Error(`Two talks are called ${twice}.`);
	return talks.sort((a, b) => lastOf(b).date.valueOf() - lastOf(a).date.valueOf());
}
export const talkPath = (talk: Talk) => `/talks/${talk.id}/`;

export const KINDS = { talk: 'Talk', paper: 'Paper talk', keynote: 'Keynote', workshop: 'Workshop', panel: 'Panel', podcast: 'Podcast' };
export const KIND_FILTERS = { talk: 'Talks', paper: 'Paper talks', keynote: 'Keynotes', workshop: 'Workshops', panel: 'Panels', podcast: 'Podcasts' };
/** "Workshop, 90 minutes" */
export const describeTalk = ({ data: { kind, minutes } }: Talk) => [KINDS[kind], minutes && `${minutes} minutes`].filter(Boolean).join(', ');

/** The days it isn't over yet, as the script and the calendar file read them. */
export const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const ahead = ({ date, until }: Given) => dayOf(until ?? date) >= dayOf(new Date());
/** The times still to come when the site was built, soonest first. The page checks again when it's read. */
export const comingOf = (talk: Talk) => timesOf(talk).filter(ahead).reverse();

const write = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** "16 Jan 2027", or "16–17 Jan 2027" when it's longer than a day. */
export const daysOf = ({ date, until }: Given) => (until && until > date ? write.formatRange(date, until).replace(/\s*–\s*/, '–') : write.format(date));

/** One event for each time still to come, for a calendar. */
export function calendarFor(talk: Talk, site: URL) {
	const clean = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
	const day = (date: Date, more = 0) => dayOf(new Date(date.valueOf() + more * 864e5)).replaceAll('-', '');
	const url = new URL(talkPath(talk), site).href;
	const lines = comingOf(talk).flatMap((time) => [
		'BEGIN:VEVENT',
		`UID:${talk.id}-${day(time.date)}@${site.hostname}`,
		`DTSTAMP:${day(talk.data.pubDate)}T000000Z`,
		`DTSTART;VALUE=DATE:${day(time.date)}`,
		// The day after the last one.
		`DTEND;VALUE=DATE:${day(time.until ?? time.date, 1)}`,
		`SUMMARY:${clean(`${talk.data.title} (${time.event})`)}`,
		...(time.place ? [`LOCATION:${clean(time.place)}`] : []),
		`DESCRIPTION:${clean(talk.data.description)}`,
		`URL:${url}`,
		'END:VEVENT',
	]);
	// A line can be 75 bytes, and goes on after a space.
	const fold = (line: string) => {
		const out = [''];
		for (const letter of line) {
			if (Buffer.byteLength(out.at(-1)! + letter) > 73) out.push(' ');
			out[out.length - 1] += letter;
		}
		return out.join('\r\n');
	};
	return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//techblueprint//talks//EN', ...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/** Citations for the last time it was given, or the first time it will be. */
export function citeTalk(talk: Talk, site: URL): Record<Format, string> {
	const { title, kind } = talk.data;
	const time = timesOf(talk).find((one) => !ahead(one)) ?? comingOf(talk)[0];
	const { last, given, initials } = nameOf({ name: AUTHOR });
	const url = new URL(talkPath(talk), site).href;
	const year = String(time.date.getUTCFullYear());
	const word = title.split(/[\s:–—-]+/).map(plain).find((one) => one && !SMALL.has(one)) ?? '';
	const where = [time.event, time.place].filter(Boolean).join(', ');
	const what = KINDS[kind];
	const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(time.date);
	const day = time.date.getUTCDate();
	const fields = [
		['author', `${tex(last)}, ${tex(given)}`],
		['title', `{${tex(title)}}`],
		['howpublished', tex(`${what} at ${where}`)],
		['month', month.slice(0, 3).toLowerCase()],
		['year', year],
		['url', url],
	];
	return {
		bib: `@misc{${plain(last)}${year}${word},\n${fields.map(([name, value]) => `  ${name.padEnd(12)} = ${name === 'month' ? value : `{${value}}`}`).join(',\n')}\n}`,
		ris: [['TY', 'SLIDE'], ['AU', `${last}, ${given}`], ['TI', title], ['T2', time.event], ...(time.place ? [['CY', time.place]] : []), ['PY', year], ['DA', dayOf(time.date).replaceAll('-', '/')], ['UR', url], ['ER', '']].map(([name, value]) => `${name}  - ${value}`).join('\n'),
		ieee: `${initials} ${last}, “${title},” presented at ${where}, ${month.length > 4 ? `${month.slice(0, 3)}.` : month} ${day}, ${year}. [Online]. Available: ${url}`,
		apa: `${last}, ${initials} (${year}, ${month} ${day}). ${title} [${kind === 'paper' ? 'Paper presentation' : what}]. ${where}. ${url}`,
	};
}
