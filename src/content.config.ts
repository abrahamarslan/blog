import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { AUTHOR, SECTION_NAV_STYLES } from './consts';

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
			// Lowercase, hyphenated tags, so each one is a safe URL segment.
			tags: z.array(z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)).default([]),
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

export const collections = { blog, papers };
