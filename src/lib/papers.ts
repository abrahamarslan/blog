import { existsSync, statSync } from 'node:fs';
import { type CollectionEntry, getCollection } from 'astro:content';
import { AUTHOR, EMAILS } from '../consts';

export type Paper = CollectionEntry<'papers'>;

/** Every visible paper, newest first, with replaced ones last. Drafts are only visible in dev. */
export async function getPapers() {
	const papers = await getCollection('papers', ({ data }) => import.meta.env.DEV || !data.draft);
	const refs = papers.map(({ data }) => data.ref);
	const twice = refs.find((ref, i) => refs.indexOf(ref) !== i);
	if (twice) throw new Error(`Two papers are called ${twice}.`);
	return papers.sort(
		(a, b) =>
			Number(Boolean(a.data.supersededBy)) - Number(Boolean(b.data.supersededBy)) ||
			b.data.pubDate.valueOf() - a.data.pubDate.valueOf(),
	);
}

export function findPaper(papers: Paper[], ref: string, from: Paper) {
	const paper = papers.find(({ data }) => data.ref === ref);
	if (!paper) throw new Error(`${from.id} points to ${ref}, which doesn't exist or is still a draft.`);
	return paper;
}

export const paperPath = (paper: Paper) => `/papers/${paper.id}/`;

const KINDS = {
	thesis: 'Thesis',
	conference: 'Conference paper',
	journal: 'Journal article',
	preprint: 'Preprint',
	report: 'Report',
	note: 'Research note',
};
export const KIND_FILTERS = {
	thesis: 'Theses',
	conference: 'Conference',
	journal: 'Journal',
	preprint: 'Preprints',
	report: 'Reports',
	note: 'Notes',
};
/** "M.Tech thesis, JECRC" */
export function describeKind({ data }: Paper) {
	const kind = data.kind === 'thesis' && data.degree ? `${data.degree} thesis` : KINDS[data.kind];
	return [kind, data.venue].filter(Boolean).join(', ');
}

/** How a paper can be read, which decides its seal and its buttons. */
export type Access = 'open' | 'both' | 'publisher' | 'review' | 'page' | 'superseded';
export function accessOf({ data }: Paper): Access {
	if (data.supersededBy) return 'superseded';
	if (data.publisher) return data.pdf ? 'both' : 'publisher';
	if (data.pdf) return 'open';
	return data.kind === 'note' ? 'page' : 'review';
}
export function sealOf(paper: Paper) {
	const seals = {
		open: paper.data.kind === 'preprint' ? 'Preprint' : 'Open access',
		both: 'Published',
		publisher: 'At the publisher',
		review: 'In review',
		page: 'Read here',
		superseded: 'Replaced',
	};
	return seals[accessOf(paper)];
}

/** The PDF's address and size. A published paper can't go out with its PDF missing. */
export function pdfOf(paper: Paper) {
	const { pdf, pages, draft } = paper.data;
	if (!pdf) return;
	const file = `public/papers/${pdf}`;
	if (!existsSync(file)) {
		if (draft) return { href: '', facts: 'Not added yet' };
		throw new Error(`${paper.id} needs its PDF at ${file}.`);
	}
	const bytes = statSync(file).size;
	const size = bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`;
	return { href: `/papers/${pdf}`, facts: [size, pages && `${pages} pages`].filter(Boolean).join(', ') };
}

export function requestCopy({ data }: Paper) {
	const subject = encodeURIComponent(`Copy of ${data.ref}: ${data.shortTitle ?? data.title}`);
	return `mailto:${EMAILS[0]}?subject=${subject}`;
}

/** The year to show and cite. */
export const yearOf = ({ data }: Paper) => data.year ?? data.pubDate.getUTCFullYear();

/** Authors with their affiliations numbered in order of first mention. */
export function peopleOf({ data }: Paper) {
	const places = [...new Set(data.authors.flatMap(({ affiliation }) => affiliation ?? []))];
	const authors = data.authors.map((author) => ({
		...author,
		// Only worth pointing out when there's someone else.
		me: data.authors.length > 1 && author.name === AUTHOR,
		mark: [
			places.length > 1 && author.affiliation && places.indexOf(author.affiliation) + 1,
			author.equal && '*',
			author.corresponding && '†',
		].filter(Boolean).join(','),
	}));
	const notes = [
		data.authors.some(({ equal }) => equal) && ['*', 'Equal contribution'],
		data.authors.some(({ corresponding }) => corresponding) && ['†', 'Corresponding author'],
	].filter((note) => note !== false);
	return { authors, places, notes };
}
