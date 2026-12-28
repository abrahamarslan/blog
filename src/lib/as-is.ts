/** Sätteri reads what a plugin returns as Markdown again, so nothing in it may look like Markdown. */
export const asIs = (html: string) => ({
	raw: html.replace(/\s*\n\s*/g, ' ').replace(/[\\`*_~[\]{}$!|^:=]/g, (c) => (/[=:]/.test(c) ? c : `&#${c.charCodeAt(0)};`)),
	mdxExpressions: false,
});
