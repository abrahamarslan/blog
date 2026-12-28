// What recipe tables, charts and diagrams share: switching between two looks, sliding sideways, and a link of its own.
import { announce, copy } from './copy';

for (const link of document.querySelectorAll<HTMLAnchorElement>('.bp-frame .no')) {
	let timer = 0;
	link.addEventListener('click', async (e) => {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(await copy(link.href))) return;
		link.dataset.done = '';
		announce('Link copied');
		clearTimeout(timer);
		timer = window.setTimeout(() => {
			delete link.dataset.done;
			announce('');
		}, 1600);
	});
}

/** The buttons that choose a look. The first look is the one it starts with. */
export function look(figure: HTMLElement, looks: string[], after: () => void) {
	const show = (name: string) => {
		figure.dataset.look = name;
		for (const each of looks) figure.querySelector(`[data-act="${each}"]`)!.ariaPressed = String(each === name);
		after();
	};
	for (const name of looks) figure.querySelector(`[data-act="${name}"]`)!.addEventListener('click', () => show(name));
	new ResizeObserver(after).observe(figure);
	show(looks[0]);
}

/** Something that slides has to be reachable from the keyboard. Returns whether it does. */
export function slides(scroll: HTMLElement, title: string) {
	const does = scroll.scrollWidth > scroll.clientWidth + 1;
	if (does) Object.assign(scroll, { tabIndex: 0, role: 'group', ariaLabel: `${title}, slides sideways` });
	else for (const name of ['tabindex', 'role', 'aria-label']) scroll.removeAttribute(name);
	return does;
}
