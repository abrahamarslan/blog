// npm run links: looks up the pages the site links to, tries the failed ones again, and forgets the ones
// that are gone. It also asks X and YouTube if the posts and videos shown here are still there. New links are also looked up on their own, by the dev server and before a build.
import { existsSync } from 'node:fs';
import { updateLinks } from '../src/lib/fetch-links.ts';
import { updatePosts } from '../src/lib/fetch-posts.ts';
import { updateVideos } from '../src/lib/fetch-videos.ts';

// Without the finished pages, some links in use would look forgotten.
if (!existsSync(new URL('../dist/index.html', import.meta.url))) {
	console.error('Run `npm run build` first: it finds the links that are only on the finished pages.');
	process.exit(1);
}
await updatePosts(console.log, true);
await updateVideos(console.log, true);
await updateLinks(console.log, true);
console.log('links.json, x.json and videos.json in src/data/ are up to date. Commit them with assets/links/ and assets/videos/.');
