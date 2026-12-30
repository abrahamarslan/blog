import { icon } from './icons';

/** What quotes from a source and posts from X share. The styles are in src/styles/sheets.css. */

/** Evenly spaced along the ruler, from 0 to 100. */
export const evenly = (n: number) => Array.from({ length: n }, (_, i) => (i / Math.max(1, n - 1)) * 100);

/** The ruler and the arrows under a row that slides. src/scripts/along.ts works them. */
export function alongBar(what: string, places: number[]) {
	const label = what[0].toUpperCase() + what.slice(1);
	const button = (way: 'back' | 'on') => `<button class="${way}" type="button" aria-label="${way === 'back' ? 'Previous' : 'Next'} ${what}">${icon(way === 'back' ? 'left' : 'right', 20)}</button>`;
	return (
		`<div class="bp-along"><div class="scale" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="1" aria-valuemax="${places.length}" aria-valuenow="1"><span>${places.map((at) => `<i style="--at:${at.toFixed(2)}"></i>`).join('')}<b style="--at:${places[0].toFixed(2)}"></b></span></div>` +
		`<span class="count" aria-hidden="true">1 of ${places.length}</span>${button('back')}${button('on')}</div>`
	);
}

/** What I make of it, folded under what they said. `first` is the line that shows while it's folded. */
export const myNote = (first: string, html: string, open: boolean) =>
	`<details class="bp-mine"${open ? ' open' : ''}><summary>${icon('note')}<b>Note</b><span class="peek" dir="auto" aria-hidden="true">${first}</span>${icon('down')}</summary><div class="note">${html}</div></details>`;
