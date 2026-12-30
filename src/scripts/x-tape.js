/* A post on paper tape: point at a letter to see its holes, or at a hole to see its letter. A plain
   script with no imports, so the site can bundle it and the guide can load it straight from disk. */
for (const tape of document.querySelectorAll('.bp-x-tape')) {
	const strip = tape.querySelector('.strip');
	const sheet = strip.firstElementChild;
	const mark = sheet.querySelector('i');
	const words = tape.querySelector('blockquote');
	const readout = tape.querySelector('.says b');
	const usual = readout.textContent;
	const letters = [...words.querySelectorAll('[data-i]')];
	const pitch = Number(strip.dataset.pitch);
	const start = Number(strip.dataset.start);
	const widths = strip.dataset.columns.split(' ').map(Number);
	const starts = widths.map((_, i) => widths.slice(0, i).reduce((sum, n) => sum + n, start));
	const bytes = new TextEncoder();
	const calm = matchMedia('(prefers-reduced-motion: reduce)');

	let now = -1;
	/** `bring` slides the tape along when that letter is out of sight. */
	const light = (i, bring) => {
		if (i === now) return;
		letters[now]?.classList.remove('lit');
		now = i;
		const letter = letters[i];
		mark.hidden = !letter;
		if (!letter) {
			readout.textContent = usual;
			return;
		}
		letter.classList.add('lit');
		const from = starts[i] * pitch;
		const width = widths[i] * pitch;
		mark.style.width = `${width}px`;
		mark.style.transform = `translateX(${from}px)`;
		const text = letter.textContent;
		const code = bytes.encode(text);
		readout.textContent = `${text === ' ' ? 'space' : text.length > 8 ? `${text.slice(0, 7)}…` : text} ${code.length === 1 ? code[0].toString(2).padStart(8, '0') : `takes ${code.length}`}`;
		if (bring && (from < strip.scrollLeft || from + width > strip.scrollLeft + strip.clientWidth)) {
			strip.scrollTo({ left: from - strip.clientWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
		}
	};
	const at = (e) => {
		const letter = e.target.closest('[data-i]');
		if (letter) return light(Number(letter.dataset.i), true);
		if (!strip.contains(e.target)) return light(-1);
		const column = (e.clientX - sheet.getBoundingClientRect().left) / pitch;
		light(starts.findIndex((from, i) => column >= from && column < from + widths[i]));
	};
	mark.hidden = true;
	tape.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && at(e));
	tape.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && light(-1));
	// A finger slides the tape, so it reads with a tap.
	tape.addEventListener('click', (e) => !e.target.closest('a') && at(e));
	// How much more there is each way, for the fade at the ends.
	const ends = () => {
		strip.toggleAttribute('data-before', strip.scrollLeft > 2);
		strip.toggleAttribute('data-after', strip.scrollLeft < strip.scrollWidth - strip.clientWidth - 2);
	};
	strip.addEventListener('scroll', ends, { passive: true });
	new ResizeObserver(ends).observe(strip);
	tape.dataset.live = '';
}
