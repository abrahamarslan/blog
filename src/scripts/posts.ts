// Posts from X: the Copy button, and a row of them to go along.
import { along } from './along';
import { copy, report } from './copy';

/** The words as they were typed, folded away or not. */
const typed = (words: Element) => {
	const own = words.cloneNode(true) as Element;
	for (const br of own.querySelectorAll('br')) br.replaceWith('\n');
	return own.textContent!.trim();
};

for (const button of document.querySelectorAll<HTMLElement>('.bp-x .copies')) {
	button.addEventListener('click', async () => {
		const said = [...button.closest('figure')!.querySelectorAll('.words')].filter((words) => !words.closest('.other')).map(typed);
		report(button, await copy(`“${said.join('\n\n')}”\n\n${button.dataset.cite}`));
	});
}

for (const row of document.querySelectorAll<HTMLElement>('.bp-x-row')) {
	const stage = row.querySelector<HTMLElement>('ol')!;
	const cards = [...stage.children] as HTMLElement[];
	along({
		stage,
		bar: row.querySelector<HTMLElement>('.bp-along')!,
		// The last one stops at the right edge.
		stops: () => cards.map((card) => Math.min(card.offsetLeft - cards[0].offsetLeft, stage.scrollWidth - stage.clientWidth)),
		called: (i) => cards[i].querySelector('.name')!.textContent!,
	});
}
