// A short message at the bottom of the screen, which screen readers hear too.
let note: HTMLElement | undefined;
let timer = 0;
export const tell = (text: string) => {
	if (!note) {
		note = document.createElement('p');
		note.className = 'sheet-note';
		note.setAttribute('role', 'status');
		document.body.append(note);
	}
	const line = note;
	clearTimeout(timer);
	line.classList.remove('on');
	if (!text) return;
	// A screen reader only reads what changes after the element is on the page.
	timer = window.setTimeout(() => {
		line.textContent = text;
		line.classList.add('on');
		timer = window.setTimeout(() => line.classList.remove('on'), 5000);
	}, 100);
};
