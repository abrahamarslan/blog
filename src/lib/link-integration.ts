import type { AstroIntegration } from 'astro';
import { updateLinks } from './fetch-links';
import { unknownLinks } from './link-key';

/** Looks up new links while you write, and before a build if you wrote somewhere else. */
export const linkCards: AstroIntegration = {
	name: 'link-cards',
	hooks: {
		'astro:server:setup': ({ server, logger }) => {
			const look = () => updateLinks((line) => logger.info(line)).catch((error) => logger.warn(String(error)));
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
		'astro:build:start': ({ logger }) => updateLinks((line) => logger.info(line)).catch((error) => logger.warn(String(error))),
		// Anything new here shows up in the next build.
		'astro:build:done': ({ logger }) => updateLinks((line) => logger.info(line)).catch((error) => logger.warn(String(error))),
	},
};
