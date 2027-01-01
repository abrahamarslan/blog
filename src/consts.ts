import type { RegisterableHotkey } from '@tanstack/hotkeys';
import type { SectionPath } from './lib/menu';

export const SITE_TITLE = 'techblueprint';
/** The motto: in the footer, and where the home page's drafts end up (src/components/Drafts.astro). */
export const TAGLINE = 'Simple is the last draft.';
/** For search results, link previews and RSS, where the motto alone would say too little. */
export const SITE_DESCRIPTION = 'Strategy, architecture, and the few decisions that last.';
/** The home page in search results. Everywhere else, a page's own title comes first. */
export const HOME_TITLE = 'techblueprint: strategy and architecture by Abraham Arslan';
export const HOME_DESCRIPTION = 'Essays on strategy, software architecture and the few decisions that last, with notes on the books behind them. Written by Abraham Arslan.';
export const AUTHOR = 'Abraham Arslan';
export const EMAILS = ['hey@techblueprint.org', 'arslan@techblueprint.org'];
export const GITHUB_URL = 'https://github.com/abrahamarslan';
/** This site's own code. */
export const SOURCE_URL = `${GITHUB_URL}/blog`;
export const X_URL = 'https://x.com/AbrahamArslan';
export const FACEBOOK_URL = 'https://www.facebook.com/AbrahamArsalan';
export const GOODREADS_URL = 'https://www.goodreads.com/abrahamarslan';
/** Shown on the About page and in the footer, in this order. */
export const PROFILES = [
	{ href: X_URL, label: 'X' },
	{ href: GITHUB_URL, label: 'GitHub' },
	{ href: FACEBOOK_URL, label: 'Facebook' },
	{ href: GOODREADS_URL, label: 'Goodreads' },
];

/** What readers may do with the writing. The pages are /license/ and /terms/, and the repo has LICENSE. */
export const WRITING_LICENSE = { name: 'CC BY-NC 4.0', url: 'https://creativecommons.org/licenses/by-nc/4.0/' };
/** Asks AI companies not to use the site: in robots.txt, llms.txt, tdmrep.json and every page's head. */
export const NO_AI = true;

/**
 * Counting visits with Cloudflare Web Analytics, which uses no cookies. Paste the token from
 * dash.cloudflare.com, Analytics & Logs, Web Analytics. It isn't a secret. Empty means nothing is counted.
 */
export const ANALYTICS_TOKEN: string = '0cefecc909b0442b8136f29606701f55';

/** Adds a reader to the newsletter. The code behind it is in newsletter/. */
export const NEWSLETTER_URL = 'https://newsletter.techblueprint.org/';

/** The top menu. Its left end says where you are, and Index opens everything. src/lib/menu.ts lists the sections. */
export const MENU = {
	/** The ones that stay in sight. Three fit a phone. */
	words: ['/blog/', '/talks/', '/about/'] as readonly SectionPath[],
	/** How much is in each section, or Soon when it's empty. */
	counts: false,
	/** What was added last, in the index. */
	newest: true,
};

/**
 * The footer:
 * 'open' shows all of it;
 * 'row' folds it into one line, with Join, the theme switch and More;
 * 'sheet' is that line too, but it stays put and the footer comes up out of it, so it ends up as the last line;
 * 'drawn' is the same line, but the whole of it opens the footer, which draws itself: lines, then words;
 * 'dot' folds it into a ruler with an amber marker to click;
 * 'index' is one line of headings that each open their own links, and never the large footer.
 */
export const FOOTER_STYLES = ['open', 'row', 'sheet', 'drawn', 'dot', 'index'] as const;
export type FooterStyle = (typeof FOOTER_STYLES)[number];
export const FOOTER: FooterStyle = 'sheet';

/** The squared paper in the margins. Set to false for plain pages. */
export const SHEET_GRID: boolean = true;

/**
 * The section navigator on posts:
 * 'scale' shows every section name along the edge of the sheet, on a line drawn to scale;
 * 'elevation' shows a readout above a ruler with numbered marks, and the names on hover;
 * 'off' shows nothing.
 * A post can choose its own with `sectionNav: elevation` at the top of its file.
 */
export const SECTION_NAV_STYLES = ['scale', 'elevation', 'off'] as const;
export type SectionNavStyle = (typeof SECTION_NAV_STYLES)[number];
export const SECTION_NAV: SectionNavStyle = 'scale';

/**
 * Sound. Nothing plays until a reader presses the speaker in the footer, and the browser remembers it.
 * `button: false` takes the speaker away, and the whole site stays silent.
 */
export const SOUND = {
	button: true,
	/** True plays sounds for new readers too, from their first click. Most people don't expect that. */
	startsOn: false,
	/** 0 to 1. */
	volume: 0.55,
	/** A little echo, as in a quiet studio. False is drier. */
	room: true,
};
/**
 * What each action sounds like. Use any name from src/scripts/sounds.ts, or false for silence.
 * A sound only ever answers something you did: never scrolling, loading a page or following a link.
 */
export const SOUNDS = {
	copied: 'copyShare',
	downloaded: 'download',
	joined: 'subscribe',
	/** Filters, tabs, the section navigator, a diagram's layers. */
	chosen: 'vernierTick',
	/** Every few steps of a slider, and along the shelf's ruler. */
	slid: 'vernierTick',
	noteOpened: 'marginOpen',
	noteClosed: 'marginClose',
	indexOpened: 'expand',
	indexClosed: 'collapse',
	footerOpened: 'expand',
	footerClosed: 'collapse',
	turnedLight: 'themeLight',
	turnedDark: 'themeDark',
	/** Moving a mouse or the arrow keys along the shelf. A taller book sounds deeper. */
	spineTouched: 'bookSpine',
	/** Taking a book off the shelf with a finger. */
	bookTaken: 'pageTurn',
	/** The catalogue's pages, and List or Cards. */
	pageTurned: 'pageTurn',
	turnedBlue: 'cyanotype',
	/** The first time someone finds an easter egg. */
	eggFound: 'easterEggFound',
	/** Stepping back from the page, and coming closer. */
	zoomed: 'scaleZoom',
	unzoomed: 'scaleReturn',
	pictureOpened: 'marginOpen',
	pictureClosed: 'marginClose',
	/** On to the next picture. */
	pictureTurned: 'pageTurn',
	/** The plotter's own motor and pen follow the drawing. These are its other moments. */
	redrawn: 'redlinePencil',
	drawingDone: 'checkedStamp',
	/** On the wall: an eye goes on the paper, the paper is cleared, a drawing leaves, and it's pinned up. */
	eyeStuck: 'bookSpine',
	sheetCleared: 'collapse',
	sent: 'expand',
	pinned: 'checkedStamp',
} as const satisfies Record<string, SoundName | false>;
export type SoundName = keyof typeof import('./scripts/sounds').recipes;

/**
 * Keyboard shortcuts. Change a key here and the notes, the list and the screen readers follow.
 * Write it as 'Z', 'Shift+Z' or 'Mod+K' (Command on a Mac, Control elsewhere), or false for none.
 * `on: false` turns off all of them, except Escape, which always closes what's open.
 */
export const HOTKEYS = {
	on: true,
	keys: {
		/** The page at half size, and small enough to see all of it. See SCALE. */
		halfScale: 'Z',
		fitScale: 'Shift+Z',
		theme: 'Shift+M',
		sound: 'Shift+S',
		footer: 'Shift+F',
		/** The index in the top menu. */
		index: 'Shift+I',
		/** On the books page. */
		searchBooks: '/',
		/** On the images page. */
		searchImages: '/',
		/** The list of shortcuts. It's in the footer too. */
		help: '?',
		/** Easter eggs. The list only shows them to readers who have found them. */
		blueSheet: 'Shift+B',
		plotter: 'Shift+P',
		wall: 'Shift+W',
		/** These four only work while a picture is open. */
		pictureTags: 'T',
		pictureWalk: 'W',
		pictureMap: 'G',
		picturePlay: 'P',
	},
} as const satisfies { on: boolean; keys: Record<string, RegisterableHotkey | false> };

/** Stepping back to see the whole page: its shortcuts, or the 1:1 in the footer. */
export const SCALE = {
	on: true,
	/** False leaves 1:1 in the footer as a label, and only the shortcuts work. */
	button: true,
};

/** A card about where a link goes, when a mouse rests on it. src/lib/fetch-links.ts collects what's on them. */
export const LINK_CARDS = {
	on: true,
	/** False keeps the words and leaves out other sites' pictures. */
	pictures: true,
	/** How long the mouse has to rest, in thousandths of a second. */
	wait: 280,
};

/** Posts from X, kept in src/data/x.json. src/lib/x.ts has how to write one. */
export const X_POSTS = {
	/** Posts that were deleted on X: 'mine' keeps showing only yours, with a note. Or 'all', or 'none'. */
	keepGone: 'mine' as 'mine' | 'all' | 'none',
	/** A thread shows this many posts, and folds the rest when there are two or more of them. */
	unfolded: 2,
	/** Whether your notes start out open. */
	notes: 'folded' as 'folded' | 'open',
};

/** Videos, from YouTube or files of your own. src/lib/videos.ts has how to write one. */
export const VIDEOS = {
	/** The speed button goes through these. */
	speeds: [1, 1.25, 1.5, 2, 0.75],
	/** In a series, how many seconds until the next one starts. 0 waits for the reader. */
	next: 5,
	/** On a wide screen, a playing video goes along in the corner while you read on. */
	corner: true,
	/** The browser remembers where the reader stopped. */
	remember: true,
	/** Whether what's said starts out open. */
	transcript: 'folded' as 'folded' | 'open',
};

/** Slides and PDFs. src/lib/deck.ts has how to put one in a post. */
export const SLIDES = {
	/** Whether what you say on each slide starts out open under it. */
	notes: 'open' as 'folded' | 'open',
	/** Readers can draw on them. The drawings stay in that reader's browser. */
	draw: true,
};

/** The talks page. */
export const TALKS = {
	/** Asks organizers to write to you, under the list. */
	invite: true,
};

/** Gets the next page ready while the mouse is on its link, so it opens at once. */
export const NEXT_PAGE_READY = true;

/** Quotes from a book, a paper, a talk or a page. One block can differ, with look=list or notes=open. */
export const QUOTES = {
	/** 'cards' is a stack you go through, and 'list' shows them all. Readers can switch. */
	look: 'cards' as 'cards' | 'list',
	/** Whether your notes start out open. */
	notes: 'folded' as 'folded' | 'open',
};

/** Recipe tables: what goes in, and each step beside what it uses. */
export const RECIPES = {
	/** The button for ticking things off. The ticks stay in that reader's browser. */
	tick: true,
};

/** Charts, written as a small table in a post. */
export const CHARTS = {
	/** Pointing at one shows its numbers. False leaves the drawing, and loads no chart code. */
	live: true,
};

/** Diagrams, written in D2. */
export const DIAGRAMS = {
	/** How D2 lays them out: 'elk' has square corners, 'dagre' has curves. */
	layout: 'elk' as 'elk' | 'dagre',
	/** On a phone, a diagram that goes sideways is drawn again going down. */
	turnOnPhones: true,
	/** Pointing at a box shows what it's connected to. */
	trace: true,
};

/** The gallery, and the pictures in posts. */
export const IMAGES = {
	/** What's shown with a picture, when it's known. False leaves that part out. */
	globe: true,
	light: true,
	camera: true,
	colors: true,
	/** A click on a picture in a post, a paper or a review opens it full screen. */
	openInPosts: true,
	/** How long each picture stays in a slideshow, in seconds. */
	slideshow: 6,
	/** How many are on one page of the index. */
	perPage: 24,
};

/** The plotter, an easter egg in the footer: its shortcut, or hold the tb mark. */
export const PLOTTER = {
	on: true,
	/** How long a finished drawing stays before the next one starts, in seconds. */
	rest: 4,
};

/** The wall, an easter egg at /wall/ where readers pin up drawings. The code that keeps them is in wall/. */
export const WALL = {
	/** False takes the paper away, so nobody can add one. What's pinned stays up. */
	open: true,
	api: 'https://wall.techblueprint.org',
};
