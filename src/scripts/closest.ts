// The 404 page: what the missing page would be called, and the real addresses nearest to the one that isn't there.
export interface Place {
	title: string;
	href: string;
	/** Other things people call it. */
	also?: string[];
}

/** An address the way a person reads it: no slashes at the ends, no file type, no capitals. */
const plain = (path: string) =>
	path
		.toLowerCase()
		.replace(/(^|\/)index(\.\w+)?$/, '')
		.replace(/\.(html?|php|aspx?|mdx?|xml)$/, '')
		.replace(/^\/+|\/+$/g, '');
const plainEnds = (path: string) => path.replace(/^\/+|\/+$/g, '');
const endOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** How many letters have to change to turn one into the other. */
const distance = (a: string, b: string) => {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		row = next;
	}
	return row[b.length];
};
const alike = (a: string, b: string) => 1 - distance(a, b) / Math.max(a.length, b.length, 1);

/** Words that say nothing about which page it was. */
const FILLER = new Set(['a', 'an', 'and', 'the', 'of', 'to', 'in', 'on', 'for', 'is', 'it', 'at', 'be', 'or', 'by', 'with']);
const wordsOf = (slug: string) => slug.split(/[^\p{L}\p{N}]+/u).filter((word) => word && !FILLER.has(word));
const shared = (a: string, b: string) => {
	const [ours, theirs] = [wordsOf(a), wordsOf(b)];
	if (ours.length === 0 || theirs.length === 0) return 0;
	const same = ours.filter((word) => theirs.some((other) => other === word || (word.length > 3 && alike(word, other) >= 0.75))).length;
	return same / Math.max(1, Math.min(ours.length, theirs.length)) - (same === 1 && ours.length > 2 ? 0.35 : 0);
};

/** The nearest few, best first. Nothing is better than a wild guess. */
export const closest = (address: string, places: Place[], most = 3) => {
	// A strange one could be thousands of letters long.
	const wanted = plain(address).slice(0, 120);
	if (!wanted) return [];
	const [section] = wanted.split('/');
	return places
		.map((place) => {
			const path = plain(place.href);
			const names = [path, endOf(path), ...(place.also ?? [])];
			const isSection = !path.includes('/');
			let score = Math.max(...names.map((name) => Math.max(alike(wanted, name), alike(endOf(wanted), name))));
			if (!isSection) score = Math.max(score, shared(endOf(wanted), endOf(path)) * 0.9);
			// The part that's right is the section, so there's that.
			else if (wanted.includes('/') && names.some((name) => alike(section, name) > 0.7)) score = Math.max(score, 0.62);
			return { place, score };
		})
		.filter(({ score }) => score >= 0.6)
		.sort((a, b) => b.score - a.score)
		.slice(0, most)
		.map(({ place }) => place);
};

/** Cut in the middle, because both ends of an address say something. */
export const fit = (text: string, most: number) => {
	const letters = [...text];
	if (letters.length <= most) return text;
	const end = Math.floor((most - 3) / 2);
	return `${letters.slice(0, most - 3 - end).join('')}...${letters.slice(-end).join('')}`;
};

/** "/blog/cheap-place_to-be.html" would have been "Cheap place to be". */
export const nameOf = (address: string) => {
	const words = endOf(plainEnds(address))
		.replace(/\.\w{2,5}$/, '')
		.replace(/[-_+\s]+/g, ' ')
		.trim()
		.slice(0, 90);
	return words && words[0].toLocaleUpperCase() + words.slice(1);
};
