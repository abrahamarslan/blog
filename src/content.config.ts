import type { ImageMetadata } from 'astro';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { AUTHOR, SECTION_NAV_STYLES } from './consts';
import { isSlug, slugOf } from './lib/hashtags';
import { deckSchema } from './lib/slides';

// Written any way you like: design, "Risk management" or "#ai". Typing #design in the text does the same.
const tags = z
	.array(
		z
			.string()
			.transform(slugOf)
			.refine(isSlug, 'A hashtag is letters, numbers and hyphens, with at least one letter.'),
	)
	.default([])
	.transform((names) => [...new Set(names)]);

const blog = defineCollection({
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) =>
		z.object({
			title: z.string(),
			description: z.string(),
			pubDate: z.coerce.date(),
			// Drawing number: 1 shows as TB-001. Give each post its own and never reuse one.
			number: z.number().int().positive().optional(),
			// Corrections after publishing, oldest first. Each one moves the post on a letter.
			revisions: z.array(z.object({ date: z.coerce.date(), change: z.string() })).default([]),
			heroImage: z.optional(image()),
			tags,
			// Overrides SECTION_NAV in consts.ts for this post.
			sectionNav: z.enum(SECTION_NAV_STYLES).optional(),
			// Drafts show in `npm run dev` and are left out of builds.
			draft: z.boolean().default(false),
		}),
});

const revisions = z.array(z.object({ date: z.coerce.date(), change: z.string() })).default([]);
const pdf = z.string().regex(/^[\w.-]+\.pdf$/, 'Only the file name, such as my-paper.pdf. The file goes in public/papers/.');

// One file for each paper. The seal, the buttons, the citations and the section numbers all follow
// from what's filled in, and any part left out is left off the page.
const papers = defineCollection({
	loader: glob({ base: './src/content/papers', pattern: '**/*.{md,mdx}' }),
	schema: z.object({
		// Such as TH-01 or RP-02. Never reuse one.
		ref: z.string().regex(/^[A-Z]{2}-\d{2,}$/),
		title: z.string(),
		// For the title block and share card, when the full title is long.
		shortTitle: z.string().optional(),
		// The main finding, in a sentence.
		description: z.string(),
		kind: z.enum(['thesis', 'conference', 'journal', 'preprint', 'report', 'note']),
		// The field, in a word or two, such as Legal NLP.
		topic: z.string().optional(),
		tags,
		// The school, proceedings, journal or institution, written as it should be cited.
		venue: z.string().optional(),
		// For a thesis, such as M.Tech or PhD.
		degree: z.string().optional(),
		pubDate: z.coerce.date(),
		// The year to cite, if it isn't the year of pubDate.
		year: z.number().int().optional(),
		authors: z
			.array(
				z.object({
					name: z.string(),
					// Only when the family name is more than the last word.
					family: z.string().optional(),
					affiliation: z.string().optional(),
					orcid: z.string().regex(/^(\d{4}-){3}\d{3}[\dX]$/).optional(),
					equal: z.boolean().default(false),
					corresponding: z.boolean().default(false),
				}),
			)
			.min(1)
			.default([{ name: AUTHOR, equal: false, corresponding: false }]),

		// How to read it. With none of these, a note is read on the page and anything else is in review.
		pdf: pdf.optional(),
		pages: z.number().int().positive().optional(),
		publisher: z.object({ name: z.string(), url: z.url() }).optional(),
		// When an unreleased paper is expected, such as "mid 2027".
		release: z.string().optional(),
		// The ref of the paper that replaces this one.
		supersededBy: z.string().optional(),
		doi: z.string().regex(/^10\.\d{4,9}\/\S+$/, 'Only the DOI itself, such as 10.1000/182.').optional(),
		license: z.string().optional(),
		links: z.array(z.object({ label: z.string(), url: z.url() })).default([]),

		abstract: z.string().optional(),
		problem: z.string().optional(),
		approach: z.string().optional(),
		result: z.string().optional(),
		stages: z.array(z.object({ name: z.string(), sub: z.string().optional(), detail: z.string() })).max(6).default([]),
		claims: z.array(z.object({ claim: z.string(), where: z.string(), evidence: z.string() })).default([]),
		results: z
			.object({
				note: z.string().optional(),
				columns: z.array(z.string()).min(2),
				rows: z.array(z.object({ cells: z.array(z.string()), ours: z.boolean().default(false) })),
			})
			.refine(({ columns, rows }) => rows.every(({ cells }) => cells.length === columns.length), 'Every row needs one cell for each column.')
			.optional(),
		setup: z.record(z.string(), z.string()).default({}),
		limits: z.array(z.string()).default([]),

		// Other papers worth pointing to, such as the conference version of a thesis.
		related: z.array(z.object({ ref: z.string(), note: z.string() })).default([]),
		// The file name of a post about this paper, without .md.
		post: z.string().optional(),
		citeKey: z.string().optional(),
		revisions,
		draft: z.boolean().default(false),
	}),
});

// YAML turns 2026-11-14 into a date and 2026 into a number. A book can be dated to the day, month or year.
const roughDate = z.preprocess(
	(value) => (value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === 'number' ? String(value) : value),
	z.string().regex(/^\d{4}(-\d{2}){0,2}$/, 'A year, a month (2026-11) or a day (2026-11-14).'),
);
/** A bare file name, such as canal.jpg, is in assets/images/. */
const fileOf = (name: unknown) => (typeof name === 'string' && !/^[./]/.test(name) ? `../../../assets/images/${name}` : name);
const picture = (image: () => z.ZodType<ImageMetadata>) => z.preprocess(fileOf, image());
const percent = z.number().min(0).max(100);
const isbn = z
	.string()
	.transform((value) => value.replace(/\D/g, ''))
	.refine(
		(digits) => digits.length === 13 && [...digits].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0,
		'This isn’t a real 13-digit ISBN. Check it against the back cover.',
	);
const titled = z.object({ title: z.string(), text: z.string() });

// One file for each book. Only ref, title and status are needed; a book gets its own page once there's
// something to read about it. The Markdown under the settings is what the book changed in your thinking.
const books = defineCollection({
	loader: glob({ base: './src/content/books', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) =>
		z
			.object({
				// Such as BK-01. Never reuse one.
				ref: z.string().regex(/^BK-\d{2,}$/),
				title: z.string(),
				subtitle: z.string().optional(),
				authors: z.array(z.string()).default([]),
				// Only when the family name is more than the last word.
				family: z.string().optional(),
				status: z.enum(['essential', 'recommended', 'selective', 'read', 'reading', 'queued', 'dnf']),
				// Out of 10, halves allowed.
				score: z.number().min(0).max(10).multipleOf(0.5).optional(),
				finished: roughDate.optional(),
				// How far you are, or where you stopped.
				progress: z.object({ at: z.number().min(0), of: z.number().positive(), unit: z.string().default('Chapter') }).optional(),
				stopped: z.string().optional(),
				// Such as "Read twice".
				depth: z.string().optional(),
				// The shelf it belongs on, such as Engineering, and optionally something narrower.
				topic: z.string().default('Other'),
				tag: z.string().optional(),
				// Hashtags, which it shares with posts and papers.
				tags,
				pages: z.number().int().positive().optional(),
				edition: z.string().optional(),
				isbn: isbn.optional(),
				publisher: z.url().optional(),
				// A picture beside the file, any shape. Without one, a cover is drawn.
				cover: image().optional(),
				// The book in a sentence.
				take: z.string().optional(),
				// A line above the review, such as when you read it again.
				update: z.string().optional(),

				readIf: z.array(z.string()).default([]),
				skipIf: z.array(z.string()).default([]),
				takeaway: titled.optional(),
				caveat: titled.optional(),
				critique: z.string().optional(),
				// How much each chapter is worth, out of 100.
				chapters: z.array(z.object({ name: z.string(), worth: z.number().min(0).max(100), label: z.string() })).default([]),
				notes: z
					.array(
						z
							.object({
								chapter: z.string().optional(),
								page: z.union([z.number(), z.string()]).optional(),
								quote: z.string().optional(),
								note: z.string().optional(),
								applied: z.string().optional(),
							})
							.refine(({ quote, note, applied }) => quote || note || applied, 'A note needs a quote, a note or how you applied it.'),
					)
					.default([]),
				// Another book, a post, or any address.
				related: z
					.array(
						z.union([
							z.object({ book: z.string(), why: z.string().optional() }),
							z.object({ post: z.string(), why: z.string().optional() }),
							z.object({ title: z.string(), url: z.url(), why: z.string().optional() }),
						]),
					)
					.default([]),
				// When the review went up. Any book with a page needs it.
				pubDate: z.coerce.date().optional(),
				revisions,
				draft: z.boolean().default(false),
			})
			.refine(({ status, score }) => score === undefined || !['reading', 'queued'].includes(status), 'A book you haven’t finished has no score yet.'),
});

// One file for each picture in the gallery. Its file name is the picture's address, and the name to use in
// a post: ![[canal-at-dusk]]. `npm run picture` writes this file from a photo. The Markdown under the
// settings is anything more there is to say about it.
const images = defineCollection({
	loader: glob({ base: './src/content/images', pattern: '**/*.md' }),
	schema: ({ image }) =>
		z.preprocess(
			// Its colors are read from the file itself, so where that is gets kept too.
			(data) => ({ ...(data as object), file: fileOf((data as { image?: unknown }).image) }),
			z
			.object({
				image: picture(image),
				file: z.string(),
				title: z.string(),
				// What's in it, for people who can't see it. Only a draft can go without.
				alt: z.string(),
				// A sentence or two. It can hold #hashtags.
				caption: z.string().optional(),
				// photo, diagram, screenshot, or saved: work by somebody else, which needs a credit.
				kind: z.enum(['photo', 'diagram', 'screenshot', 'saved']).default('photo'),
				// Pictures that belong together, such as Lahore.
				set: z.string().optional(),
				tags,
				// A year, month or day, or the exact time with its time zone, such as 2026-11-14T17:12+05:00.
				taken: z
					.preprocess(
						(value) => (value instanceof Date && value.toISOString().endsWith('T00:00:00.000Z') ? value.toISOString().slice(0, 10) : typeof value === 'number' ? String(value) : value),
						z
							.string('Write the time without seconds, or in quotes. Otherwise its time zone is lost.')
							.regex(/^\d{4}(-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)?)?)?)?$/, 'Such as 2026, 2026-11-14 or 2026-11-14T17:12+05:00.'),
					)
					.optional(),
				place: z.string().optional(),
				// Latitude and longitude, for the globe. It's rounded to about a kilometer unless `exact` is true.
				at: z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]).optional(),
				exact: z.boolean().default(false),
				// The way the camera pointed, in degrees from north. South-west is 225.
				facing: z.number().min(0).max(360).optional(),
				camera: z
					.object({
						name: z.string().optional(),
						lens: z.string().optional(),
						// In millimeters, as on a 35 mm camera.
						focal: z.number().positive().optional(),
						aperture: z.number().positive().optional(),
						shutter: z.union([z.string(), z.number()]).optional(),
						iso: z.number().positive().optional(),
					})
					.optional(),
				credit: z.object({ name: z.string(), url: z.url().optional(), license: z.string().optional() }).optional(),
				// People and things to point out. x and y are the middle, w and h the size, all in percent.
				marks: z
					.array(
						z
							.object({ x: percent, y: percent, w: percent.optional(), h: percent.optional(), who: z.string().optional(), title: z.string().optional(), text: z.string().optional(), url: z.url().optional() })
							.refine(({ who, title, text }) => who || title || text, 'A mark needs who, title or text.'),
					)
					.default([]),
				// The same picture before something changed, the same shape.
				before: picture(image).optional(),
				// For measuring a drawing: how much one pixel of the file is, such as { perPixel: 0.5, unit: mm }.
				scale: z.object({ perPixel: z.number().positive(), unit: z.string() }).optional(),
				// What shows behind it, if it has see-through parts.
				mat: z.string().optional(),
				draft: z.boolean().default(false),
			})
			.refine(({ alt, draft }) => draft || alt.trim(), 'Describe the picture under alt, for people who can’t see it.')
			.refine(({ kind, credit }) => kind !== 'saved' || credit, 'Say whose work this is, under credit.'),
		),
});

// The words of each deck. src/lib/slides.ts says what every kind of slide can hold.
const slides = defineCollection({
	loader: glob({ base: './src/content/slides', pattern: '**/*.{yaml,yml,json}' }),
	schema: deckSchema,
});

// One file for each talk. Under the settings goes what it's about, in Markdown, with anything a post can have.
const talks = defineCollection({
	loader: glob({ base: './src/content/talks', pattern: '**/*.{md,mdx}' }),
	schema: z.object({
		title: z.string(),
		description: z.string(),
		// When this page went up, not when the talk was given.
		pubDate: z.coerce.date(),
		// Such as TK-01. Never reuse one.
		ref: z.string(),
		kind: z.enum(['talk', 'paper', 'keynote', 'workshop', 'panel', 'podcast']).default('talk'),
		minutes: z.number().int().positive().optional(),
		// Each time it was given, or will be. One in the future is next, and it stops being next by itself.
		given: z
			.array(z.object({ event: z.string(), date: z.coerce.date(), until: z.coerce.date().optional(), place: z.string().optional(), url: z.url().optional(), note: z.string().optional() }))
			.min(1),
		// A file in src/content/slides/ without its ending, or a PDF such as /talks/offline.pdf.
		slides: z.string().optional(),
		// The paper that goes with it, written the same way.
		paper: z.string().optional(),
		// On YouTube, or a file such as /videos/offline.mp4. Each part can turn the slides to its own.
		recording: z
			.object({ url: z.string(), parts: z.array(z.object({ at: z.string().regex(/^\d+(:[0-5]\d){1,2}$/, 'A time, such as "4:20", in quotes.'), name: z.string(), slide: z.number().int().positive().optional() })).default([]) })
			.optional(),
		questions: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
		links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
		tags,
		revisions,
		draft: z.boolean().default(false),
	}),
});

export const collections = { blog, papers, books, images, slides, talks };
