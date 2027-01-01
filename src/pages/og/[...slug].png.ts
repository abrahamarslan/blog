import type { APIRoute, GetStaticPaths } from 'astro';
import { AUTHOR, SITE_DESCRIPTION, TAGLINE } from '../../consts';
import { STATUS, authorsOf, getBooks, hasPage } from '../../lib/books';
import { drawCard } from '../../lib/card';
import { describeKind, getPapers } from '../../lib/papers';
import { describeTalk, getTalks, lastOf } from '../../lib/talks';
import { drawingNumber, getPosts, revisions } from '../../lib/posts';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const getStaticPaths = (async () => {
	const posts = (await getPosts()).map((post) => {
		const [latest] = revisions(post);
		const number = drawingNumber(post);
		return {
			params: { slug: post.id },
			props: {
				label: [number && `DWG ${number}`, `REV ${latest.letter}`].filter(Boolean).join(' · '),
				title: post.data.title,
				description: post.data.description,
				note: `${AUTHOR} · ${day.format(latest.date)}`,
			},
		};
	});
	const papers = (await getPapers()).map((paper) => {
		const { ref, title, shortTitle, description, authors } = paper.data;
		const [first, ...others] = authors;
		return {
			params: { slug: `papers/${paper.id}` },
			props: {
				label: `${ref} · ${describeKind(paper).split(',')[0].toUpperCase()}`,
				title: title.length > 90 ? (shortTitle ?? title) : title,
				description,
				note: `${first.name}${others.length > 0 ? ' et al.' : ''} · ${day.format(revisions(paper)[0].date)}`,
			},
		};
	});
	const talks = (await getTalks()).map((talk) => {
		const { event, date } = lastOf(talk);
		return {
			params: { slug: `talks/${talk.id}` },
			props: { label: `${talk.data.ref} · ${describeTalk(talk).toUpperCase()}`, title: talk.data.title, description: talk.data.description, note: `${event} · ${day.format(date)}` },
		};
	});
	const books = (await getBooks()).filter(hasPage).map((book) => {
		const { ref, title, take, status, score } = book.data;
		return {
			params: { slug: `books/${book.id}` },
			props: {
				label: [ref, authorsOf(book, 2).toUpperCase(), score === undefined ? STATUS[status].toUpperCase() : `${score}/10`].filter(Boolean).join(' · '),
				title,
				description: take ?? `Notes on the book by ${authorsOf(book, 3)}.`,
				note: `Notes by ${AUTHOR}`,
			},
		};
	});
	const site = { label: 'TECHBLUEPRINT', title: TAGLINE, description: SITE_DESCRIPTION, note: AUTHOR };
	return [...posts, ...papers, ...talks, ...books, { params: { slug: 'site' }, props: site }];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
	new Response(new Uint8Array(await drawCard(props as Parameters<typeof drawCard>[0])), {
		headers: { 'Content-Type': 'image/png' },
	});
