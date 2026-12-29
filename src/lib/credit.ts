import { AUTHOR, WRITING_LICENSE } from '../consts';

/** What someone reposting the writing has to say, in one line: title, author, source, license. */
export const credit = (title: string, url: string) => ({
	text: `“${title}” by ${AUTHOR}, ${url}, licensed under ${WRITING_LICENSE.name}, ${WRITING_LICENSE.url}`,
	title,
	url,
});
