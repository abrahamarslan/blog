// @ts-check
import { satteri } from '@astrojs/markdown-satteri';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, fontProviders } from 'astro/config';
import { codeSheet } from './src/lib/code-sheet';
import { chartPlugin } from './src/lib/charts';
import { LINK_CARDS } from './src/consts';
import { askForDiagrams, diagrams } from './src/lib/diagrams';
import { linkCards } from './src/lib/link-integration';
import { hashtagPlugin } from './src/lib/hashtags';
import { mathPlugin } from './src/lib/math';
import { recipePlugin } from './src/lib/recipes';
import { siteMap } from './src/lib/sitemap';

export default defineConfig({
	// Used for canonical URLs, RSS and the sitemap. Set SITE_URL when building for production.
	site: process.env.SITE_URL ?? 'http://localhost:4321',
	integrations: [...diagrams, mdx(), siteMap, ...(LINK_CARDS.on ? [linkCards] : [])],
	// Pictures in Markdown come in several widths. figures.ts says how wide they're shown.
	image: { layout: 'constrained' },
	vite: { plugins: [tailwindcss()] },
	markdown: {
		processor: satteri({ features: { math: true }, mdastPlugins: [recipePlugin, chartPlugin, askForDiagrams, mathPlugin, hashtagPlugin] }),
		shikiConfig: {
			themes: { light: 'github-light', dark: 'github-dark' },
			// Emit both palettes as CSS variables; global.css picks one with light-dark().
			defaultColor: false,
			transformers: [codeSheet],
		},
	},
	// Downloaded at build time and served from this site. Roles are assigned in global.css.
	fonts: [
		{
			provider: fontProviders.google(),
			name: 'Bricolage Grotesque',
			cssVariable: '--font-bricolage',
			weights: ['400 800'],
			styles: ['normal'],
			subsets: ['latin', 'latin-ext'],
			fallbacks: ['system-ui', 'sans-serif'],
		},
		{
			provider: fontProviders.google(),
			name: 'Source Serif 4',
			cssVariable: '--font-source-serif',
			weights: ['400 700'],
			styles: ['normal', 'italic'],
			subsets: ['latin', 'latin-ext'],
			fallbacks: ['Georgia', 'serif'],
		},
		{
			provider: fontProviders.google(),
			name: 'JetBrains Mono',
			cssVariable: '--font-jetbrains',
			weights: ['400 700'],
			styles: ['normal'],
			subsets: ['latin', 'latin-ext'],
			fallbacks: ['ui-monospace', 'monospace'],
		},
	],
});
