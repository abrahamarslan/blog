// Citations, written from a paper's own details so the four formats can't disagree.
import { type Paper, accessOf, paperPath } from './papers';

export const FORMATS = { bib: 'BibTeX', ris: 'RIS', ieee: 'IEEE', apa: 'APA' };
export type Format = keyof typeof FORMATS;

export const SMALL = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'for', 'to', 'and', 'with', 'under', 'from', 'by', 'at', 'is']);

export const nameOf = ({ name, family }: { name: string; family?: string }) => {
	const last = family ?? name.split(' ').at(-1)!;
	const given = name.slice(0, name.length - last.length).trim();
	// "Jean-Luc Marie" is "J.-L. M."
	const initials = given.split(/\s+/).filter(Boolean).map((part) => part.split('-').map((half) => `${half[0]}.`).join('-')).join(' ');
	return { last, given, initials };
};
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const listed = (names: string[], and: string) =>
	names.length < 2 ? names[0] : names.length === 2 ? `${names[0]}${and === '&' ? ',' : ''} ${and} ${names[1]}` : `${names.slice(0, -1).join(', ')}, ${and} ${names.at(-1)}`;

// LaTeX reads these characters as commands.
export const tex = (text: string) =>
	text
		.replace(/[\\{}]|[&%$#_]|[~^]/g, (c) => (c === '\\' ? '\\textbackslash{}' : c === '~' ? '\\textasciitilde{}' : c === '^' ? '\\textasciicircum{}' : `\\${c}`))
		.replace(/—/g, '---')
		.replace(/–/g, '--')
		.replace(/“/g, '``')
		.replace(/”/g, "''")
		.replace(/[‘’]/g, "'");

export function citeKey({ data }: Paper) {
	if (data.citeKey) return data.citeKey;
	const year = data.year ?? data.pubDate.getUTCFullYear();
	const word = data.title.split(/[\s:–—-]+/).map(plain).find((w) => w && !SMALL.has(w)) ?? '';
	return `${plain(nameOf(data.authors[0]).last)}${year}${word}`;
}

export function cite(paper: Paper, site: URL): Record<Format, string> {
	const { data } = paper;
	const { title, venue, doi, kind } = data;
	const people = data.authors.map(nameOf);
	const year = String(data.year ?? data.pubDate.getUTCFullYear());
	const url = new URL(paperPath(paper), site).href;
	const waiting = accessOf(paper) === 'review';
	const degree = data.degree ?? 'Master’s';
	const isPhd = /ph\.?\s?d|doctor/i.test(degree);
	const replaced = data.supersededBy && `Replaced by ${data.supersededBy}`;

	const [entry, place, ris, risPlace] = waiting
		? ['unpublished', '', 'UNPB', '']
		: {
				thesis: [isPhd ? 'phdthesis' : 'mastersthesis', 'school', 'THES', 'PB'],
				conference: ['inproceedings', 'booktitle', 'CONF', 'T2'],
				journal: ['article', 'journal', 'JOUR', 'T2'],
				preprint: ['misc', 'howpublished', 'GEN', 'PB'],
				report: ['techreport', 'institution', 'RPRT', 'PB'],
				note: ['misc', 'howpublished', 'GEN', 'PB'],
			}[kind];
	const fields = [
		['author', people.map(({ last, given }) => tex(given ? `${last}, ${given}` : last)).join(' and ')],
		// The second pair of braces keeps the capitals.
		['title', `{${tex(title)}}`],
		[place, place && venue && tex(venue)],
		['type', kind === 'thesis' && !waiting && tex(`${degree} thesis`)],
		['year', year],
		['doi', doi],
		['url', url],
		['note', waiting ? 'Manuscript under review' : replaced],
	].filter(([name, value]) => name && value) as string[][];
	const wide = Math.max(...fields.map(([name]) => name.length));
	const bib = `@${entry}{${citeKey(paper)},\n${fields.map(([name, value]) => `  ${name.padEnd(wide)} = {${value}}`).join(',\n')}\n}`;

	const where = waiting
		? 'manuscript under review'
		: kind === 'thesis'
			? [`${degree} thesis`, venue].filter(Boolean).join(', ')
			: kind === 'conference' && venue
				? `in ${venue}`
				: (venue ?? { conference: 'conference paper', journal: 'journal article', preprint: 'preprint', report: 'report', note: 'research note' }[kind]);
	const ieee = `${listed(people.map(({ last, initials }) => `${initials} ${last}`.trim()), 'and')}, “${title},” ${where}, ${year}${doi ? `, doi: ${doi}` : ''}.${doi ? '' : ` [Online]. Available: ${url}`}`;

	const what = waiting
		? ' [Manuscript submitted for publication]'
		: kind === 'thesis'
			? ` [${degree} thesis${venue ? `, ${venue}` : ''}]`
			: kind === 'preprint'
				? ' [Preprint]'
				: '';
	const apaVenue = !waiting && kind !== 'thesis' && venue ? ` ${venue}.` : '';
	const end = /[.?!]$/.test(title) && !what ? '' : '.';
	const apa = `${listed(people.map(({ last, initials }) => (initials ? `${last}, ${initials}` : last)), '&')} (${year}). ${title}${what}${end}${apaVenue} ${doi ? `https://doi.org/${doi}` : url}`;

	const lines = [
		['TY', ris],
		...people.map(({ last, given }) => ['AU', given ? `${last}, ${given}` : last]),
		['TI', title],
		[risPlace, risPlace && venue],
		['M3', kind === 'thesis' && !waiting && `${degree} thesis`],
		['PY', year],
		['DO', doi],
		['UR', url],
		['N1', waiting ? 'Manuscript under review' : replaced],
	].filter(([name, value]) => name && value);
	return { bib, ris: [...lines.map(([name, value]) => `${name}  - ${value}`), 'ER  - '].join('\n'), ieee, apa };
}
