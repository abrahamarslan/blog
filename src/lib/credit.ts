import { AUTHOR } from '../consts';

/** What someone reposting the writing has to say, in one line. The license is named on the page it links to. */
export const credit = (title: string, url: string) => ({
	text: `“${title}” by ${AUTHOR}, ${url}`,
	title,
	url,
});
