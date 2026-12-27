/** The page of everything with a hashtag. On its own, so the browser can have it without the Markdown parser. */
export const tagPath = (slug: string) => `/tags/${encodeURIComponent(slug)}/`;
