const WORDS_PER_MINUTE = 220;
/** A picture or diagram takes about 12 seconds to read. */
const WORDS_PER_FIGURE = 44;
/** Two sections don't need a navigator. */
const FEWEST = 3;

export interface Section {
	id: string;
	/** Matches the number beside the heading. */
	number: string;
	/** HTML, because a heading can contain code or emphasis. A data-short attribute replaces it. */
	name: string;
	/** Reading length, counting each figure as the words you could read in the same time. */
	words: number;
}

const stripTags = (html: string) => html.replace(/<[^>]+>/g, '');

function countWords(html: string) {
	// Recipe tables, charts and diagrams are there twice, and only one of each shows.
	const once = html.replace(/<(ol|div)\b[^>]*\sdata-again(?:="[^"]*")?>[\s\S]*?<\/\1>/g, ' ');
	const figures = once.match(/<(svg|img)\b/g)?.length ?? 0;
	const text = stripTags(once.replace(/<(svg|script|style|math)\b[\s\S]*?<\/\1>/g, ' ').replace(/<\/(p|li|h\d|td|th|div)>/g, ' '));
	const words = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
	return words + figures * WORDS_PER_FIGURE;
}

/** "40 sec" or "3 min". */
export function readingTime(words: number) {
	const seconds = (words / WORDS_PER_MINUTE) * 60;
	if (seconds >= 55) return `${Math.round(seconds / 60)} min`;
	return `${Math.max(10, Math.round(seconds / 10) * 10)} sec`;
}

/**
 * Splits a rendered post at its h2 headings. Works on the final HTML, so Markdown and MDX behave
 * the same. Footnotes aren't part of the reading. Quiet headings written as HTML have no id, so
 * they get one here, and the HTML to print is returned with it.
 */
export function readSections(source: string) {
	const used = new Set([...source.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
	const html = source.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g, (whole, attributes, name) => {
		if (/\sid=/.test(attributes)) return whole;
		const slug =
			stripTags(name)
				.toLowerCase()
				.replace(/&[^;\s]+;/g, '')
				.replace(/[^\p{L}\p{N}]+/gu, '-')
				.replace(/^-|-$/g, '') || 'section';
		let id = slug;
		for (let n = 2; used.has(id); n++) id = `${slug}-${n}`;
		used.add(id);
		return `<h2 id="${id}"${attributes}>${name}</h2>`;
	});

	const [body] = html.split(/<section\b[^>]*data-footnotes/);
	const headings = [...body.matchAll(/<h2\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)];
	// Quiet headings only get numbers when the post has no visible ones to disagree with.
	const isQuiet = (heading: RegExpExecArray) => /^<h2\b[^>]*\bbp-stop\b/.test(heading[0]);
	const allQuiet = headings.every(isQuiet);
	let count = 0;
	const sections: Section[] = headings.map((heading, i) => ({
		id: heading[1],
		number: allQuiet || !isQuiet(heading) ? String(++count).padStart(2, '0') : '',
		name: heading[0].match(/^<h2\b[^>]*\sdata-short="([^"]+)"/)?.[1] ?? heading[2].replace(/<\/?a\b[^>]*>/g, ''),
		words: countWords(body.slice(heading.index, headings[i + 1]?.index)),
	}));
	const opening = countWords(body.slice(0, headings[0]?.index));
	if (sections.length && opening) {
		sections.unshift({ id: 'top', number: '00', name: 'Introduction', words: opening });
	}
	const minutes = countWords(body) / WORDS_PER_MINUTE;
	return { html, minutes, sections: sections.length >= FEWEST ? sections : [] };
}
