export interface Book {
	title: string;
	author: string;
	/** One sentence on what the book changed for you. Not a summary. */
	changed: string;
}

export interface Reading {
	title: string;
	author: string;
	/** The day you started it, as YYYY-MM-DD. */
	since: string;
}

/** Shown at the top of /books/. Set to undefined between books. */
export const reading: Reading | undefined = undefined;

/** Books that changed how you decide, in the order they should appear. Five to seven is plenty.
    The About page links to /books/ once there is at least one. */
export const books: Book[] = [];
