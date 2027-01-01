// A talk's own page, and the list of them.
import { deckOf } from './deck';

/* ---------- How long until the next one. The page was built on another day. ---------- */
const today = new Date();
const days = (date: string) => Math.round((Date.parse(date) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);
for (const next of document.querySelectorAll<HTMLElement>('.bp-next')) {
	const [from, to] = [days(next.dataset.from!), days(next.dataset.to!)];
	next.hidden = to < 0;
	next.querySelector('.soon')!.textContent = from <= 0 ? (to > from ? 'On now' : 'Today') : from === 1 ? 'Tomorrow' : from < 60 ? `In ${from} days` : `In ${Math.round(from / 30.4)} months`;
}

/* ---------- The slides or the paper ---------- */
for (const box of document.querySelectorAll('[data-sides]')) {
	const tabs = [...box.querySelectorAll<HTMLElement>('[role=tab]')];
	if (tabs.length === 0) continue;
	const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')!)!);
	const show = (at: number) => {
		tabs.forEach((tab, i) => {
			tab.setAttribute('aria-selected', String(i === at));
			tab.tabIndex = i === at ? 0 : -1;
			panels[i].hidden = i !== at;
		});
	};
	tabs[0].parentElement!.hidden = false;
	// A link can go to a page of the paper.
	const asked = () => panels.findIndex((panel) => location.hash.length > 1 && panel.querySelector(`[id="${CSS.escape(decodeURIComponent(location.hash.slice(1)))}"]`));
	show(Math.max(0, asked()));
	addEventListener('hashchange', () => asked() >= 0 && show(asked()));
	tabs.forEach((tab, i) => {
		tab.addEventListener('click', () => show(i));
		tab.addEventListener('keydown', (e) => {
			if (!/^Arrow(Left|Right)$/.test(e.key)) return;
			e.preventDefault();
			show(1 - i);
			tabs[1 - i].focus();
		});
	});
}

/* ---------- The recording turns the slides ---------- */
for (const recording of document.querySelectorAll<HTMLElement>('.recording[data-slides]')) {
	const moments = JSON.parse(recording.dataset.slides!) as [number, number][];
	const label = recording.querySelector<HTMLElement>('.follow')!;
	const box = label.querySelector('input')!;
	label.hidden = false;
	let was = 0;
	const follow = (e: Event) => {
		const time = (e.target as HTMLMediaElement).currentTime;
		if (!box.checked || typeof time !== 'number') return;
		const slide = moments.findLast(([at]) => at <= time)?.[1] ?? 1;
		if (slide === was) return;
		was = slide;
		deckOf(document.querySelector('#side-slides .bp-deck'))?.go(slide);
	};
	for (const kind of ['timeupdate', 'seeked']) recording.addEventListener(kind, follow, { capture: true });
	box.addEventListener('change', () => (was = 0));
}
