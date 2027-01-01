import { AUTHOR } from '../consts';

/** The pages that aren't a post, a paper, a book or a picture. Each uses its own words from here, and so do the cards about it. */
export const PAGES = {
	'/blog/': { title: 'Posts', intro: 'Everything published here, newest first.' },
	'/papers/': { title: 'Papers', intro: 'My research, with the short version of each paper, the PDF, and how to cite it.' },
	'/talks/': { title: 'Talks', intro: 'What I’ve said on stage, with the slides, the recording and the questions people asked.' },
	'/tags/': { title: 'Tags', intro: 'Pick a subject. Each one gathers its posts, papers, talks, books and pictures.' },
	'/books/': { title: 'Books', intro: 'What I’ve read, what each one changed, and the ones I put down.' },
	'/images/': { title: 'Images', intro: 'Places I’ve stood, things I’ve drawn, and work by others worth keeping.' },
	'/about/': { title: 'About me', intro: `I’m ${AUTHOR}, a strategist and tech architect.` },
	'/rss/': { title: 'RSS', intro: 'New posts, sent straight to a reader you choose.' },
} as const;
