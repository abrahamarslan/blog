// The parts of a paper that respond: its stages, its citations, and finding one in the list.
import { copy, report } from './copy';

for (const button of document.querySelectorAll<HTMLElement>('[data-copies]')) {
	button.hidden = false;
	button.addEventListener('click', async () => report(button, await copy(button.dataset.copies!)));
}

/* ---------- Stages: one open at a time ---------- */
for (const list of document.querySelectorAll('.bp-stages ol')) {
	const buttons = [...list.querySelectorAll('button')];
	const open = (chosen: HTMLElement) => {
		for (const button of buttons) {
			button.setAttribute('aria-expanded', String(button === chosen));
			(button.nextElementSibling as HTMLElement).hidden = button !== chosen;
		}
	};
	open(buttons[0]);
	list.setAttribute('data-ready', '');
	for (const button of buttons) {
		button.addEventListener('click', () => {
			// On a phone, closing the one above would pull this one out from under the finger.
			const { top } = button.getBoundingClientRect();
			open(button);
			scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
		});
	}
}

/* ---------- Citations ---------- */
for (const box of document.querySelectorAll('.bp-cite')) {
	const tabs = [...box.querySelectorAll<HTMLElement>('[role=tab]')];
	const panels = [...box.querySelectorAll<HTMLElement>('[role=tabpanel]')];
	const show = (at: number) => {
		tabs.forEach((tab, i) => {
			tab.setAttribute('aria-selected', String(i === at));
			tab.tabIndex = i === at ? 0 : -1;
			panels[i].toggleAttribute('data-off', i !== at);
		});
	};
	box.setAttribute('data-ready', '');
	box.querySelector<HTMLElement>('.tabs')!.hidden = false;
	show(0);
	tabs.forEach((tab, i) => {
		tab.addEventListener('click', () => show(i));
		tab.addEventListener('keydown', (e) => {
			const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
			if (to === undefined) return;
			e.preventDefault();
			const next = (to + tabs.length) % tabs.length;
			show(next);
			tabs[next].focus();
		});
	});
	const button = box.querySelector<HTMLElement>('[data-copy-shown]')!;
	button.hidden = false;
	button.addEventListener('click', async () => {
		report(button, await copy(box.querySelector('[role=tabpanel]:not([data-off]) pre')!.textContent!));
	});
}

/* ---------- Finding a paper, or a talk ---------- */
const filters = document.querySelector<HTMLElement>('.bp-filters');
if (filters) {
	const rows = [...document.querySelectorAll<HTMLElement>('.bp-paper, .bp-talk')];
	const kinds = [...filters.querySelectorAll<HTMLElement>('[data-show]')];
	const search = filters.querySelector('input')!;
	const none = document.querySelector<HTMLElement>('.bp-none')!;
	const status = document.querySelector('.bp-filters + [role=status]')!;
	let kind = '';
	const find = () => {
		const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
		let shown = 0;
		for (const row of rows) {
			const { kind: its, replaced, words: text = '' } = row.dataset;
			const fits = !kind || kind === its || (kind === 'replaced' && replaced !== undefined);
			row.hidden = !fits || !words.every((word) => text.includes(word));
			if (!row.hidden) shown++;
		}
		for (const button of kinds) button.setAttribute('aria-pressed', String(button.dataset.show === kind));
		none.hidden = shown > 0;
		status.textContent = `${shown} of ${rows.length} ${filters.dataset.things ?? 'papers'}`;
	};
	for (const button of kinds) {
		button.addEventListener('click', () => {
			kind = button.dataset.show!;
			find();
		});
	}
	search.addEventListener('input', find);
	none.querySelector('button')!.addEventListener('click', () => {
		search.value = kind = '';
		find();
		search.focus();
	});
	filters.hidden = false;
	// The browser keeps the search when you come back to this page.
	if (search.value) find();
}
