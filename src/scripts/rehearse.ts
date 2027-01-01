// For whoever gives the talk: this slide, the next one, what to say, and whether you're on time. A second
// window shows only the slide, for the projector.
import { icon } from '../lib/icons';
import type { Deck } from './deck';
import { tell } from './note';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function rehearse(deck: Deck, papers: HTMLElement[], pages: HTMLElement[]) {
	const dialog = document.createElement('dialog');
	dialog.className = 'bp-rehearse';
	dialog.setAttribute('aria-label', 'Rehearse');
	dialog.innerHTML = `<header><p class="time"><b>0:00</b> <span></span></p><p class="pace" role="status"></p><div class="acts"><button type="button" class="main" data-act="run"></button><button type="button" data-act="zero">${icon('rewind')}<span>From zero</span></button><button type="button" data-act="hall">${icon('screenshot')}<span>Second screen</span></button><button type="button" data-act="close">${icon('close')}<span>Close</span></button></div></header>
		<label>Minutes <input type="number" min="1" max="240" inputmode="numeric" value="${Number(deck.root.dataset.minutes) || 20}"></label>
		<div class="desk"><div><div class="now"></div><div class="turn"><button type="button" data-act="back">${icon('left')}<span>Back</span></button><span class="count"></span><button type="button" data-act="next"><span>Next</span>${icon('right')}</button></div></div><div><p class="say"></p><p class="then">Next</p><div class="next"></div></div></div>`;
	const part = <T extends HTMLElement>(name: string) => dialog.querySelector<T>(name)!;
	const button = (act: string) => part<HTMLButtonElement>(`[data-act='${act}']`);
	const length = part<HTMLInputElement>('input');
	let n = deck.n;
	let ran = 0;
	let since = 0;
	let tick = 0;
	let hall: Window | null = null;

	const gone = () => ran + (since ? (Date.now() - since) / 1000 : 0);
	const time = () => {
		const all = Math.max(1, Number(length.value) || 20) * 60;
		const spent = gone();
		const should = Math.min(pages.length, Math.floor((spent / all) * pages.length) + 1);
		const off = n - should;
		part('.time b').textContent = clock(spent);
		part('.time span').textContent = spent > all ? `${clock(spent - all)} over` : `${clock(all - spent)} left`;
		const says = spent === 0 ? 'Ready when you are' : spent > all ? 'Time’s up' : off === 0 ? 'On time' : `${Math.abs(off)} ${Math.abs(off) === 1 ? 'slide' : 'slides'} ${off > 0 ? 'ahead' : 'behind'}`;
		// Only when it changes, or a screen reader would say it four times a second.
		if (part('.pace').textContent !== says) part('.pace').textContent = says;
		part('.pace').toggleAttribute('data-late', spent > 0 && (off < 0 || spent > all));
	};
	const project = () => {
		const body = hall?.document?.body;
		if (!body) return;
		body.className = 'bp-hall';
		body.style.setProperty('--r', pages[n - 1].style.getPropertyValue('--r'));
		body.innerHTML = papers[n - 1].outerHTML;
	};
	const draw = () => {
		part('.now').replaceChildren(papers[n - 1].cloneNode(true));
		if (papers[n]) part('.next').replaceChildren(papers[n].cloneNode(true));
		else part('.next').textContent = 'That was the last one.';
		part('.say').textContent = pages[n - 1].dataset.note ?? 'No note on this one.';
		part('.count').textContent = `${n} of ${pages.length}`;
		button('back').disabled = n === 1;
		button('next').disabled = n === pages.length;
		deck.go(n);
		project();
		time();
	};
	const label = () => (button('run').innerHTML = since ? `${icon('pause')}<span>Pause</span>` : `${icon('play')}<span>${ran ? 'Go on' : 'Start'}</span>`);
	const acts: Record<string, () => void> = {
		run() {
			if (since) {
				ran = gone();
				since = 0;
				clearInterval(tick);
			} else {
				since = Date.now();
				tick = window.setInterval(time, 250);
			}
			label();
			time();
		},
		zero() {
			ran = 0;
			if (since) since = Date.now();
			label();
			time();
		},
		next() {
			if (n < pages.length) n++;
			draw();
		},
		back() {
			if (n > 1) n--;
			draw();
		},
		close: () => dialog.close(),
		hall() {
			hall = open('', 'tb-hall', 'popup,width=960,height=540');
			if (!hall) return tell('Your browser blocked the second window. Allow pop-ups for this site.');
			const fill = () => {
				if (!hall?.document) return;
				hall.document.title = 'Drag this to the projector, then press F11';
				hall.document.documentElement.className = document.documentElement.className;
				hall.document.head.append(...[...document.querySelectorAll('link[rel=stylesheet], style')].map((style) => style.cloneNode(true)));
				hall.onkeydown = ({ key }) => {
					const act = { ArrowRight: 'next', PageDown: 'next', ' ': 'next', ArrowLeft: 'back', PageUp: 'back' }[key];
					if (act) acts[act]();
				};
				hall.onclick = () => acts.next();
				project();
			};
			fill();
			// Firefox starts the empty page again once the window is open.
			hall.addEventListener('load', fill);
		},
	};
	dialog.addEventListener('click', ({ target }) => acts[(target as Element).closest<HTMLElement>('[data-act]')?.dataset.act ?? '']?.());
	dialog.addEventListener('keydown', (e) => {
		e.stopPropagation();
		const target = e.target as HTMLElement;
		if (target.matches('input')) return;
		const act = { ArrowRight: 'next', PageDown: 'next', ArrowLeft: 'back', PageUp: 'back', ...(!target.closest('button') && { ' ': 'next' }) }[e.key];
		if (!act) return;
		e.preventDefault();
		acts[act]();
	});
	length.addEventListener('input', time);
	// The screen stays on while you talk.
	let awake: WakeLockSentinel | undefined;
	navigator.wakeLock?.request('screen').then(
		(lock) => (dialog.open ? (awake = lock) : void lock.release()),
		() => {},
	);
	dialog.addEventListener('close', () => {
		clearInterval(tick);
		hall?.close();
		void awake?.release();
		dialog.remove();
		deck.root.querySelector<HTMLElement>('.stage')!.focus({ preventScroll: true });
	});
	document.body.append(dialog);
	label();
	dialog.showModal();
	draw();
	button('run').focus();
}
