/** The site as a street, typed. Each section is a building, and each thing in it lights a window.
    The empty lot in the middle is the 404 page, and what goes up on it is under construction. */
import { getBooks, hasPage } from './books';
import { getPictures } from './images';
import { getPapers } from './papers';
import { type Drawing, LOT, draw, scatter } from './plans';
import { getPosts } from './posts';
import { getTalks } from './talks';
import { countTags, getTagged } from './tags';

/** Enough floors for one window each, within reason. */
const floors = (count: number, perFloor: number, least: number, most: number) => Math.max(least, Math.min(most, Math.ceil(count / perFloor)));
const repeat = (rows: string[], times: number) => Array.from({ length: times }, () => rows).flat();

const plans = {
	/** An office. */
	posts: (n: number) => [
		'        |        ',
		'     ___|___     ',
		'  __|_______|__  ',
		' _|___________|_ ',
		'|               |',
		...repeat(['| ###  ###  ### |', '|               |'], floors(n, 3, 4, 6)),
		'|---------------|',
		'|     posts     |',
		'|_____|_|_|_____|',
	],
	/** An institute. */
	papers: () => [
		'         _         ',
		'       _/ \\_       ',
		'     _/     \\_     ',
		'   _/    o    \\_   ',
		' _/_____________\\_ ',
		'|_________________|',
		' || ### ||| ### || ',
		' || ### ||| ### || ',
		' ||     |||     || ',
		' || ### ||| ### || ',
		' || ### ||| ### || ',
		' ||_____|||_____|| ',
		' |     papers    | ',
		'_|_______________|_',
	],
	/** A theater, with its name over the door. */
	talks: () => [
		'     ___________     ',
		'  __/           \\__  ',
		' /                 \\ ',
		'|___________________|',
		' | o o o o o o o o | ',
		' |      talks      | ',
		' | o o o o o o o o | ',
		' |_________________| ',
		'  |  # |     | #  |  ',
		'  |  # |     | #  |  ',
		'  |____|__|__|____|  ',
	],
	/** A corner shop with its sign on the roof. */
	tags: (n: number) => [
		'       / /     ',
		'    __/_/__    ',
		'   __/_/__     ',
		'    / /        ',
		' __|___|_______',
		'|             |',
		...repeat(['| ####   #### |', '|             |'], floors(n, 2, 3, 5)),
		'|/\\/\\/\\/\\/\\/\\/|',
		'|    tags     |',
		'|_____|_|_____|',
	],
	/** Four spines on a shelf. */
	books: () => [
		'     ___       ',
		'    |   |  ___ ',
		'    |===| |   |',
		' ___| # | | # |',
		'|   | # |_| # |',
		'|===| # | |===|',
		'| # |   | | # |',
		'| # | # | | # |',
		'| # | # | | # |',
		'|   | # | |   |',
		'|===|===| |===|',
		'|---+---+-+---|',
		'|    books    |',
		'|_____|_|_____|',
	],
	/** A studio, with north light. */
	images: () => [
		'  /|  /|  /|  /|',
		' / | / | / | / |',
		'/__|/__|/__|/__|',
		'|              |',
		'| #####  ##### |',
		'| #####  ##### |',
		'| #####  ##### |',
		'|              |',
		'|    images    |',
		'|______|_|_____|',
	],
	/** Home. */
	about: () => [
		'         _     ',
		'     ___| |_   ',
		'    /   |_| \\  ',
		'   /         \\ ',
		'  /___________\\',
		'  |  ##   ##  |',
		'  |  ##   ##  |',
		'  |   about   |',
		'  |____|_|____|',
	],
};

export interface Building extends Drawing {
	name: string;
	href: string;
	/** What a screen reader says: the name and how many. */
	label: string;
	width: number;
}

/** Left and right of the lot, in the same order as the menu. */
export async function getStreet(): Promise<[Building[], Building[]]> {
	const counts = {
		posts: (await getPosts()).length,
		papers: (await getPapers()).length,
		talks: (await getTalks()).length,
		tags: countTags(await getTagged()).length,
		books: (await getBooks()).filter(hasPage).length,
		images: (await getPictures()).length,
		// Somebody's always home.
		about: 2,
	};
	const build = (name: keyof typeof plans, href: string): Building => {
		const plan = plans[name](counts[name]);
		const label = name[0].toUpperCase() + name.slice(1);
		return { name, href, label: name === 'about' ? label : `${label}, ${counts[name]}`, width: plan[0].length, ...draw(plan, counts[name]) };
	};
	return [
		[build('posts', '/blog/'), build('papers', '/papers/'), build('talks', '/talks/')],
		[build('tags', '/tags/'), build('books', '/books/'), build('images', '/images/'), build('about', '/about/')],
	];
}

/** What's past the last building, on a wide screen. */
export const TREES = [
	'                       .-~~-.                     ',
	'     .-~~-.          .(      ).            .-~~-. ',
	'   .(      ).       (          )         .(      ).',
	'  (          )      (          )        (         )',
	"   '-._  _.-'        '-._  _.-'          '-._ _.-' ",
	'       ||                ||                 ||     ',
	'  _    ||    _       _   ||   _        _    ||   _ ',
];

/** Stars, sown the same way each time, and fewer of them low in the sky. */
export function sowStars(cols: number, rows: number) {
	let sky = '';
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < cols; x++) {
			const at = scatter(x * 7.31 + y * 131.7);
			const few = 0.988 + (y / rows) * 0.009;
			// None where the sun is.
			sky += at < few || Math.abs(x - cols / 2) < LOT * 0.7 ? ' ' : at > 0.9985 ? '*' : at > 0.996 ? '+' : '.';
		}
		if (y < rows - 1) sky += '\n';
	}
	return sky;
}
