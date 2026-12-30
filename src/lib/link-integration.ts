import type { AstroIntegration } from 'astro';
import { LINK_CARDS } from '../consts';
import { updateLinks } from './fetch-links';
import { updatePosts } from './fetch-posts';
import { unknownLinks } from './link-key';

/** Pages on other sites, and posts on X. */
const lookUp = async (logger: { info(line: string): void; warn(line: string): void }) => {
	for (const update of LINK_CARDS.on ? [updatePosts, updateLinks] : [updatePosts]) await update((line) => logger.info(line)).catch((error) => logger.warn(String(error)));
};

/** Looks up new links while you write, and before a build if you wrote somewhere else. */
export const linkCards: AstroIntegration = {
	name: 'link-cards',
	hooks: {
		'astro:server:setup': ({ server, logger }) => {
			const look = () => lookUp(logger);
			let timer: ReturnType<typeof setTimeout>;
			const soon = (file: string) => {
				if (!/[\\/]src[\\/](content|pages)[\\/].*\.(mdx?|astro)$/.test(file)) return;
				clearTimeout(timer);
				// An address is typed a letter at a time.
				timer = setTimeout(look, 2500);
			};
			look();
			// A link written in the settings is only seen once its page is drawn.
			server.middlewares.use((_, answer, next) => {
				answer.on('finish', () => {
					if (unknownLinks.size === 0) return;
					clearTimeout(timer);
					timer = setTimeout(look, 500);
				});
				next();
			});
			server.watcher.on('add', soon).on('change', soon);
		},
		'astro:build:start': ({ logger }) => lookUp(logger),
		// Anything new here shows up in the next build.
		'astro:build:done': ({ logger }) => lookUp(logger),
	},
};
