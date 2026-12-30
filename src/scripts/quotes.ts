// Quotes from a source: a stack of sheets that slide off sideways. along.ts does the sliding.
import './framed';
import { along } from './along';
import { copy, report } from './copy';

for (const quotes of document.querySelectorAll<HTMLElement>('.bp-quotes')) {
	const cards = [...quotes.querySelectorAll<HTMLElement>('li')];
	const notes = [...quotes.querySelectorAll('details')];

	/* ---------- Copying one, with where it's from ---------- */
	quotes.addEventListener('click', async ({ target }) => {
		const button = (target as Element).closest<HTMLElement>('[data-cite]');
		if (button) {
			const said = [...(button.closest('li') ?? cards[0]).querySelectorAll<HTMLElement>('.said p')].map((p) => p.innerText.trim()).join('\n\n');
			report(button, await copy(`“${said}”\n\n${button.dataset.cite}`));
			return;
		}
		// Selecting those words isn't a press.
		const about = (target as Element).closest('.about');
		if (about && getSelection()?.isCollapsed) about.closest('li')!.querySelector('summary')!.click();
	});

	const deck = quotes.querySelector<HTMLElement>('.deck');
	if (!deck) continue;
	const inCards = () => quotes.dataset.look === 'cards';
	const row = along({
		stage: deck,
		bar: quotes.querySelector<HTMLElement>('.bp-along')!,
		stops: () => cards.map((_, i) => i * deck.clientWidth),
		on: inCards,
		called: (i) => cards[i].querySelector('.no')!.textContent!,
		turned: (now) => (quotes.dataset.left = String(Math.min(2, cards.length - 1 - now))),
	});
	// Tabbing into a sheet further down brings it to the top.
	deck.addEventListener('focusin', ({ target }) => {
		const card = cards.indexOf((target as Element).closest('li')!);
		if (inCards() && card >= 0 && card !== row.now) row.go(card, false);
	});

	/* ---------- Notes ---------- */
	// In the stack they open and fold together, so the next sheet is as tall as this one and the page stays put.
	for (const note of notes) {
		note.addEventListener('toggle', () => {
			if (inCards()) for (const other of notes) if (other.open !== note.open) other.open = note.open;
		});
	}

	/* ---------- Cards or a list ---------- */
	const looks = ['cards', 'list'].map((name) => quotes.querySelector<HTMLElement>(`[data-act="${name}"]`)!);
	const show = (name: string) => {
		quotes.dataset.look = name;
		for (const each of looks) each.ariaPressed = String(each.dataset.act === name);
		if (name !== 'cards') return;
		const open = notes.some((note) => note.open);
		for (const note of notes) note.open = open;
		row.go(Math.max(0, row.now), false);
		row.update();
	};
	for (const each of looks) each.addEventListener('click', () => show(each.dataset.act!));
	show(quotes.dataset.look!);

	/* ---------- An address that ends in one of them ---------- */
	const arrive = () => {
		const card = cards.findIndex(({ id }) => id === decodeURIComponent(location.hash.slice(1)));
		if (card >= 0 && inCards()) row.go(card, false);
	};
	addEventListener('hashchange', arrive);
	arrive();
}
