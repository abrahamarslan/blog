export const SITE_TITLE = 'techblueprint';
/** The motto under the logo on the home page. */
export const TAGLINE = 'Simple is the last draft.';
/** For search results, link previews and RSS, where the motto alone would say too little. */
export const SITE_DESCRIPTION = 'Strategy, architecture, and the few decisions that last.';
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

/**
 * Where the footer's "Join" box sends an address: the form URL your newsletter service gives you,
 * and the name it expects for the email field. While this is undefined, joining sends
 * a request to the first address in EMAILS.
 */
export const NEWSLETTER = undefined as { action: string; field: string } | undefined;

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
