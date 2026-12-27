import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { SECTION_NAV_STYLES } from './consts';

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

export const collections = { blog };
