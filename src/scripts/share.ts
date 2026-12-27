// Two ways to pass a post on: the last row of the title block, and a bar for any words you select.
import { type Quote, readQuote } from './quote';

const root = document.documentElement;
const row = document.querySelector<HTMLElement>('.bp-issue');
const prose = document.querySelector<HTMLElement>('.bp-post .prose');

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
	const el = document.createElement(tag);
	el.className = className;
	el.textContent = text;
	return el;
};

// One quiet line for screen readers, which don't notice a button's word changing.
const status = make('p', 'sr-only');
status.setAttribute('role', 'status');
document.body.append(status);

const copy = async (text: string) => {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		// Some apps' built-in browsers have no clipboard access. The old way still works in most.
		const selection = getSelection();
		const kept = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : undefined;
		const area = make('textarea', 'sr-only');
		area.value = text;
		area.readOnly = true;
		document.body.append(area);
		area.select();
		const done = document.execCommand('copy');
		area.remove();
		if (kept) {
			selection?.removeAllRanges();
			selection?.addRange(kept);
		}
		return done;
	}
};

const timers = new WeakMap<HTMLElement, number>();
const report = (button: HTMLElement, done: boolean) => {
	button.dataset.label ??= button.textContent!;
	// The same width throughout, so the buttons beside it stay under the pointer.
	button.style.minWidth = `${button.getBoundingClientRect().width}px`;
	button.textContent = done ? 'Copied' : 'Blocked';
	button.toggleAttribute('data-done', done);
	status.textContent = done ? `${button.dataset.label}: done` : 'Your browser blocked copying';
	clearTimeout(timers.get(button));
	timers.set(
		button,
		window.setTimeout(() => {
			button.textContent = button.dataset.label!;
			button.style.minWidth = '';
			button.removeAttribute('data-done');
			status.textContent = '';
		}, 1600),
	);
};

const canShare = 'share' in navigator;
/** False when this browser has a share sheet but won't open it. Closing the sheet is fine. */
const openSheet = async (data: ShareData) => {
	try {
		await navigator.share(data);
		return true;
	} catch (error) {
		return (error as Error).name === 'AbortError';
	}
};

/* ---------- The title block's row ---------- */
if (row) {
	const { url, title } = row.dataset as { url: string; title: string };
	const copyLink = row.querySelector<HTMLElement>('[data-copy]')!;
	const share = row.querySelector<HTMLElement>('[data-share]')!;
	copyLink.hidden = false;
	copyLink.addEventListener('click', async () => report(copyLink, await copy(url)));
	// A phone's own share sheet lists the apps its owner really uses, so it replaces the four links.
	const sheet = (on: boolean) => {
		share.hidden = !on;
		row.toggleAttribute('data-sheet', on);
	};
	sheet(canShare && matchMedia('(pointer: coarse)').matches);
	share.addEventListener('click', async () => {
		if (!(await openSheet({ title, url }))) sheet(false);
	});
	// A place you've used gets a tick, as in a drawing register.
	for (const link of row.querySelectorAll('a')) link.addEventListener('click', () => (link.dataset.sent = ''));
}

/* ---------- Selected words ---------- */
if (row && prose) {
	const { url, title } = row.dataset as { url: string; title: string };
	const header = document.querySelector('header.site')!;
	const fine = matchMedia('(hover: hover) and (pointer: fine)');

	const bar = make('div', 'bp-cut');
	bar.setAttribute('role', 'toolbar');
	bar.setAttribute('aria-label', 'Share the selected words');
	bar.hidden = true;
	const line = make('span', 'line');
	const share = make('button', '', 'Share');
	const copyQuote = make('button', '', 'Copy quote');
	const copyLink = make('button', '', 'Link to this line');
	const post = make('a', '', 'X');
	post.target = '_blank';
	post.rel = 'noopener';
	for (const button of [share, copyQuote, copyLink]) button.type = 'button';
	bar.append(line, share, copyQuote, copyLink, post);
	document.body.append(bar);

	let quote: Quote | undefined;
	let touch = !fine.matches;
	let pressed = false;
	let using = false;
	let dismissed = '';
	let timer = 0;
	let release = 0;

	const hide = () => {
		bar.hidden = true;
		quote = undefined;
	};

	const float = () => {
		const lines = quote!.rects();
		if (!lines.length) return hide();
		const left = Math.min(...lines.map((r) => r.left));
		const right = Math.max(...lines.map((r) => r.right));
		const top = Math.min(...lines.map((r) => r.top));
		const bottom = Math.max(...lines.map((r) => r.bottom));
		const { offsetWidth: width, offsetHeight: height } = bar;
		const screen = root.clientWidth;
		const ceiling = Math.max(0, header.getBoundingClientRect().bottom);
		const x = Math.max(12, Math.min((left + right - width) / 2, screen - width - 12));
		// Above the words, or below when there's no room, or in view when they fill the screen.
		const side = top - height - 18 > ceiling ? 'above' : bottom + height + 18 < innerHeight ? 'below' : 'over';
		const y = side === 'above' ? top - height - 18 : side === 'below' ? bottom + 18 : ceiling + 12;
		bar.dataset.side = side;
		bar.style.left = `${x + scrollX}px`;
		bar.style.top = `${y + scrollY}px`;
		line.style.left = `${left - x}px`;
		line.style.width = `${right - left}px`;
	};

	const show = () => {
		if (using) return;
		const next = pressed ? undefined : readQuote(prose);
		if (!next || next.text === dismissed) return hide();
		dismissed = '';
		quote = next;
		// On a touch screen the phone puts its own menu by the words, so this stays at the bottom.
		bar.toggleAttribute('data-docked', touch);
		share.hidden = !(touch && canShare);
		post.hidden = !share.hidden;
		copyLink.textContent = copyLink.dataset.label = touch ? 'Copy link' : 'Link to this line';
		post.href = `https://x.com/intent/post?text=${encodeURIComponent(quote.short)}&url=${encodeURIComponent(url + quote.hash)}`;
		bar.hidden = false;
		if (touch) bar.removeAttribute('style');
		else float();
	};
	const soon = (wait: number) => {
		clearTimeout(timer);
		timer = window.setTimeout(show, wait);
	};

	document.addEventListener('selectionchange', () => !pressed && soon(touch ? 300 : 120));
	addEventListener('pointerdown', (e) => {
		if (bar.contains(e.target as Node)) return;
		touch = e.pointerType !== 'mouse';
		if (touch || e.button !== 0) return;
		// Out of the way while the words are being chosen.
		pressed = true;
		if (!using) hide();
	});
	for (const end of ['pointerup', 'pointercancel', 'blur']) {
		addEventListener(end, () => {
			if (!pressed) return;
			pressed = false;
			soon(10);
		});
	}
	addEventListener('keydown', (e) => {
		if (e.key !== 'Escape' || bar.hidden) return;
		dismissed = quote!.text;
		using = false;
		hide();
	});
	addEventListener('resize', () => !bar.hidden && !touch && float());
	addEventListener('pagehide', hide);

	// Tapping a button can clear the selection first. Hold on to the quote until the tap is done.
	const hold = (wait: number) => {
		using = true;
		clearTimeout(release);
		release = window.setTimeout(() => {
			using = false;
			show();
		}, wait);
	};
	bar.addEventListener('mousedown', (e) => e.preventDefault());
	bar.addEventListener('pointerdown', () => hold(1000));
	const act = (button: HTMLElement, text: () => string) =>
		button.addEventListener('click', async () => {
			hold(1700);
			report(button, await copy(text()));
		});
	act(copyQuote, () => `${quote!.quoted}\n\n${title}\n${url}${quote!.hash}`);
	act(copyLink, () => url + quote!.hash);
	share.addEventListener('click', async () => {
		hold(1700);
		if (await openSheet({ title, text: quote!.quoted, url: url + quote!.hash })) return;
		share.hidden = true;
		post.hidden = false;
	});
}
