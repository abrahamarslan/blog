// The chapter notes on a book's page: pick a kind, a chapter or a word, and a few at a time.
import { copy, report } from './copy';

for (const button of document.querySelectorAll<HTMLElement>('[data-copies]')) {
	button.hidden = false;
	button.addEventListener('click', async () => report(button, await copy(button.dataset.copies!)));
}

const box = document.querySelector<HTMLElement>('.bp-notes');
if (box) {
	const AT_ONCE = 10;
	const notes = [...box.querySelectorAll<HTMLElement>('.bp-entry')];
	const kinds = [...box.querySelectorAll<HTMLElement>('[data-kind]')];
	const chapter = box.querySelector('select');
	const search = box.querySelector<HTMLInputElement>('[type=search]');
	const more = box.querySelector<HTMLElement>('[data-more]')!;
	const none = box.querySelector<HTMLElement>('.bp-none')!;
	const status = box.querySelector('[role=status]')!;
	let kind = '';
	let most = AT_ONCE;

	const show = () => {
		const words = (search?.value ?? '').toLowerCase().split(/\s+/).filter(Boolean);
		const found = notes.filter((note) => {
			const text = note.textContent!.toLowerCase();
			return (!kind || note.dataset.kinds!.includes(kind)) && (!chapter?.value || note.dataset.chapter === chapter.value) && words.every((word) => text.includes(word));
		});
		const seen = new Set(found.slice(0, most));
		for (const note of notes) note.hidden = !seen.has(note);
		for (const group of box.querySelectorAll<HTMLElement>('.chapter')) group.hidden = !group.querySelector('.bp-entry:not([hidden])');
		for (const button of kinds) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
		const left = found.length - seen.size;
		more.hidden = left <= 0;
		more.textContent = `Show ${Math.min(AT_ONCE, left)} more of ${left}`;
		none.hidden = found.length > 0;
		return found;
	};
	const start = () => {
		most = AT_ONCE;
		status.textContent = `${show().length} of ${notes.length} notes`;
	};
	for (const button of kinds) {
		button.addEventListener('click', () => {
			kind = button.dataset.kind!;
			start();
		});
	}
	chapter?.addEventListener('change', start);
	search?.addEventListener('input', start);
	const reset = () => {
		kind = '';
		if (chapter) chapter.value = '';
		if (search) search.value = '';
	};
	none.querySelector('button')!.addEventListener('click', () => {
		reset();
		start();
	});
	more.addEventListener('click', () => {
		const next = notes.filter((note) => !note.hidden).length;
		most += AT_ONCE;
		// The button moves down or goes away, so carry on from the first new note.
		show()[next]?.querySelector('button')?.focus({ preventScroll: true });
	});
	for (const note of notes) {
		const button = note.querySelector<HTMLElement>('button')!;
		button.hidden = false;
		button.addEventListener('click', async () => report(button, await copy(`${location.origin}${location.pathname}#${note.id}`)));
	}

	// A link to one note works even when it isn't among the first few.
	const arrive = () => {
		const at = notes.findIndex((note) => note.id === decodeURIComponent(location.hash.slice(1)));
		if (at < 0) return;
		reset();
		most = Math.max(AT_ONCE, at + 1);
		show();
		notes[at].scrollIntoView();
	};
	box.querySelector<HTMLElement>('.bp-filters')?.removeAttribute('hidden');
	show();
	arrive();
	addEventListener('hashchange', arrive);
}
