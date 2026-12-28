// npm run links: looks up the pages the site links to, tries the failed ones again, and forgets the ones
// that are gone. New links are also looked up on their own, by the dev server and before a build.
import { updateLinks } from '../src/lib/fetch-links.ts';

await updateLinks(console.log, true);
console.log('src/data/links.json is up to date. Commit it with assets/links/.');
