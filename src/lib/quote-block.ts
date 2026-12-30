import { defineMdastPlugin } from 'satteri';
import { asIs } from './as-is';

/**
 * Finds ```quotes in Markdown and leaves it where it is, packed up. quotes.ts draws it later, on the page,
 * because the settings file that loads this can't ask about the site's books.
 */
interface Written {
	source: string;
	meta: string;
}

export const quotePlugin = defineMdastPlugin({
	name: 'quotes',
	code(node) {
		if (node.lang !== 'quotes' && node.lang !== 'quote') return;
		const written: Written = { source: node.value, meta: node.meta ?? '' };
		return asIs(`<div data-quotes="${Buffer.from(JSON.stringify(written)).toString('base64')}"></div>`);
	},
});

export const WRITTEN = /<div data-quotes="([\w+/=]*)"><\/div>/g;
export const unpack = (packed: string): Written => JSON.parse(Buffer.from(packed, 'base64').toString());
