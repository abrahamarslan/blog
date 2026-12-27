/* The interactive half of blueprint.css. A plain script with no imports, so the site can bundle
   it and a plain HTML page can load it straight from disk. */
{
	const SVG = 'http://www.w3.org/2000/svg';
	const DRAWN =
		'.bp-mark, .bp-mark-chisel, .bp-mark-hatch, .bp-bold, .bp-term, .bp-lead, .bp-quote-drawn, .prose mark:not([class])';
	const still = matchMedia('(prefers-reduced-motion: reduce)');
	const wide = matchMedia('(width >= 72rem)');

	const make = (tag, className, parent, text) => {
		const el = document.createElement(tag);
		el.className = className;
		if (text) el.textContent = text;
		parent?.append(el);
		return el;
	};

	/* ---------- Draw once, on entering the screen ---------- */
	const STAGGER = 80;

	const draw = (el) => {
		el.dataset.draw = 'go';
		const running = el.getAnimations({ subtree: true }).map((a) => a.finished);
		// Back to the plain finished state, so hover works and selection and print are ordinary.
		Promise.allSettled(running).then(() => {
			if (el.dataset.draw === 'go') delete el.dataset.draw;
		});
	};
	const watcher = new IntersectionObserver(
		(entries) => {
			const perBlock = new Map();
			for (const { target, isIntersecting } of entries) {
				if (!isIntersecting) continue;
				watcher.unobserve(target);
				const block = target.closest('p, li, blockquote') ?? target;
				const n = perBlock.get(block) ?? 0;
				perBlock.set(block, n + 1);
				target.style.setProperty('--delay', `${n * STAGGER}ms`);
				draw(target);
			}
		},
		{ rootMargin: '0px 0px -12% 0px' },
	);
	const prepare = (scope) => {
		if (still.matches) return;
		for (const el of scope.querySelectorAll(DRAWN)) {
			el.dataset.draw = 'wait';
			watcher.unobserve(el);
			watcher.observe(el);
		}
	};
	prepare(document);
	// The guide's Replay buttons send this.
	document.addEventListener('bp:replay', (e) => prepare(e.target));

	/* ---------- Copy ---------- */
	const copy = async (text) => {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			return false;
		}
	};
	const flash = (el, text) => {
		if (text) {
			el.dataset.label ??= el.textContent;
			el.textContent = text;
		}
		el.classList.add('done');
		clearTimeout(el.timer);
		el.timer = setTimeout(() => {
			if (text) el.textContent = el.dataset.label;
			el.classList.remove('done');
		}, 1500);
	};
	const stamp = (e) => {
		if (still.matches || !e.clientX) return; // clientX is 0 for a keyboard press
		const mark = make('span', 'bp-stamp', document.body);
		mark.style.left = `${e.clientX}px`;
		mark.style.top = `${e.clientY}px`;
		mark.animate(
			[
				{ transform: 'scale(0.6)', opacity: 1 },
				{ transform: 'scale(1.3)', opacity: 0 },
			],
			{ duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
		).onfinish = () => mark.remove();
	};
	const action = (label, parent, run) => {
		const button = make('button', 'bp-action', parent, label);
		button.type = 'button';
		if (label === 'Copy') button.classList.add('copies');
		button.addEventListener('click', (e) => run(button, e));
	};

	for (const code of document.querySelectorAll('.bp-code')) {
		action('Copy', code.querySelector('figcaption'), async (button, e) => {
			const ok = await copy(code.querySelector('code').textContent);
			if (ok) stamp(e);
			flash(button, ok ? 'Copied' : 'Blocked');
		});
	}

	for (const h2 of document.querySelectorAll(
		'.bp-post .prose h2[id]:not(#footnote-label), .bp-sections h2[id]:not(#footnote-label)',
	)) {
		const link = make('a', 'bp-no');
		link.href = `#${h2.id}`;
		link.setAttribute('aria-label', 'Copy a link to this section');
		link.addEventListener('click', async (e) => {
			if (!(await copy(link.href))) return;
			stamp(e);
			flash(link);
		});
		h2.prepend(link);
	}

	/* ---------- Margin notes ---------- */
	let count = 0;
	for (const post of document.querySelectorAll('.bp-post')) {
		const items = [];
		for (const term of post.querySelectorAll('.bp-noted')) {
			const note = term.nextElementSibling;
			if (!note?.classList.contains('bp-note')) continue;
			const block = term.closest('p, li');
			note.id ||= `bp-note-${++count}`;
			note.setAttribute('role', 'note');
			note.dataset.closed = '';

			const ref = make('button', 'bp-ref');
			ref.type = 'button';
			ref.setAttribute('aria-label', `Note ${items.length + 1}`);
			ref.setAttribute('aria-controls', note.id);
			// Keep the number on the same line as the last word.
			const text = term.lastChild;
			const keep = make('span', 'bp-keep');
			if (text?.nodeType === Node.TEXT_NODE) {
				const at = text.data.trimEnd().lastIndexOf(' ') + 1;
				keep.append(text.splitText(at));
			}
			keep.append(ref);
			term.append(keep);

			let svg = block.querySelector(':scope > .bp-leaders');
			if (!svg) {
				svg = document.createElementNS(SVG, 'svg');
				svg.setAttribute('class', 'bp-leaders');
				svg.setAttribute('aria-hidden', 'true');
				block.append(svg);
			}
			const leader = document.createElementNS(SVG, 'g');
			const [run, elbow] = [0, 1].map(() => {
				const path = document.createElementNS(SVG, 'path');
				path.setAttribute('pathLength', '1');
				leader.append(path);
				return path;
			});
			svg.append(leader);
			items.push({ block, term, note, ref, leader, run, elbow });
		}
		if (!items.length) continue;

		const place = () => {
			// One running total for the whole post, so notes on neighbouring paragraphs can't overlap.
			let free = -Infinity;
			for (const { block, term, note, ref, run, elbow } of items) {
				if (!wide.matches) {
					ref.setAttribute('aria-expanded', String(!('closed' in note.dataset)));
					continue;
				}
				ref.removeAttribute('aria-expanded');
				const box = block.getBoundingClientRect();
				const r = ref.getBoundingClientRect();
				const top = Math.max(r.top + scrollY, free);
				note.style.setProperty('--y', `${top - box.top - scrollY}px`);
				free = top + note.offsetHeight + 16;

				const rects = [...term.getClientRects()];
				const last = rects.at(-1);
				const sameLine = rects.filter((q) => Math.abs(q.bottom - last.bottom) < 8);
				const from = Math.min(...sameLine.map((q) => q.left)) - box.left;
				const to = note.getBoundingClientRect().left - box.left;
				const cy = top - box.top - scrollY + r.height / 2;
				const y = Math.round(last.bottom - box.top + 1) + 0.5;
				const turn = Math.max(box.width + 4, to - Math.abs(y - cy));
				run.setAttribute('d', `M${from} ${y}H${box.width}`);
				elbow.setAttribute('d', `M${box.width} ${y}H${turn}L${to} ${cy}`);
			}
		};
		for (const { term, note, ref, leader } of items) {
			const reasons = new Set();
			const light = (reason, on) => {
				if (on) reasons.add(reason);
				else reasons.delete(reason);
				for (const el of [term, note, ref, leader]) el.classList.toggle('lit', reasons.size > 0);
			};
			for (const el of [term, note]) {
				el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && light(el, true));
				el.addEventListener('pointerleave', () => light(el, false));
			}
			ref.addEventListener('focus', () => light(ref, true));
			ref.addEventListener('blur', () => light(ref, false));
			ref.addEventListener('click', () => {
				if ('closed' in note.dataset) delete note.dataset.closed;
				else note.dataset.closed = '';
				place();
			});
		}
		place();
		document.fonts.ready.then(place);
		// Covers window resizes and anything above a note changing height.
		new ResizeObserver(place).observe(post);
		wide.addEventListener('change', place);
	}

	/* ---------- Footnotes ----------
	   Jumping there and back is plain links, so the browser's Back button works. This adds the
	   preview, and remembers which mention the reader came from. */
	const refs = [...document.querySelectorAll('[data-footnote-ref]')];
	if (refs.length && 'popover' in HTMLElement.prototype) {
		const OPEN = 120; // long enough that passing over a number does nothing
		const CLOSE = 160;
		const peek = make('div', 'bp-peek', document.body);
		peek.popover = 'manual';
		peek.setAttribute('aria-hidden', 'true'); // a copy; the link and the footnote are the real thing
		const number = make('span', '', peek);
		const body = make('div', '', peek);
		const noteOf = (ref) => document.getElementById(decodeURIComponent(ref.hash.slice(1)));
		let current = null;
		let timer = 0;

		const onScreen = (el) => {
			const r = el.getBoundingClientRect();
			return r.top >= (document.querySelector('body > header')?.offsetHeight ?? 0) && r.bottom <= innerHeight;
		};
		const position = () => {
			const r = current.getBoundingClientRect();
			const { offsetWidth: width, offsetHeight: height } = peek;
			const below = r.bottom + height + 20 < innerHeight;
			peek.style.left = `${Math.max(12, Math.min(r.left - 12, document.documentElement.clientWidth - width - 12))}px`;
			peek.style.top = `${below ? r.bottom + 10 : r.top - height - 10}px`;
			peek.style.setProperty('--from', below ? '-4px' : '4px');
		};
		const close = () => {
			clearTimeout(timer);
			if (!current) return;
			current.classList.remove('lit');
			noteOf(current)?.classList.remove('lit');
			current = null;
			peek.hidePopover();
		};
		const open = (ref) => {
			clearTimeout(timer);
			if (ref === current) return;
			close();
			const note = noteOf(ref);
			if (!note) return;
			current = ref;
			ref.classList.add('lit');
			// Already in view: point it out instead of showing it twice.
			if (onScreen(note)) {
				note.classList.add('lit');
				return;
			}
			const copyOf = note.cloneNode(true);
			for (const el of copyOf.querySelectorAll('[data-footnote-backref]')) el.remove();
			for (const el of copyOf.querySelectorAll('[id]')) el.removeAttribute('id');
			for (const el of copyOf.querySelectorAll('a, button')) el.tabIndex = -1;
			number.textContent = ref.textContent;
			body.replaceChildren(...copyOf.childNodes);
			peek.showPopover();
			position();
		};
		const later = (run, ms) => {
			clearTimeout(timer);
			timer = setTimeout(run, ms);
		};

		for (const ref of refs) {
			ref.addEventListener('pointerenter', (e) => {
				if (e.pointerType === 'mouse') later(() => open(ref), current ? 0 : OPEN);
			});
			ref.addEventListener('pointerleave', (e) => {
				if (e.pointerType === 'mouse') later(close, CLOSE);
			});
			ref.addEventListener('focus', () => ref.matches(':focus-visible') && open(ref));
			ref.addEventListener('blur', close);
			ref.addEventListener('click', (e) => {
				// On a touch screen the first tap reads the footnote and a second one goes to it.
				if (e.pointerType === 'touch' && current !== ref) {
					e.preventDefault();
					open(ref);
					return;
				}
				const backs = noteOf(ref)?.querySelectorAll('[data-footnote-backref]') ?? [];
				if (backs.length > 1) {
					for (const back of backs) back.classList.toggle('last', back.hash === `#${ref.id}`);
				}
				close();
			});
		}
		peek.addEventListener('pointerenter', () => clearTimeout(timer));
		peek.addEventListener('pointerleave', () => later(close, CLOSE));
		addEventListener('keydown', (e) => e.key === 'Escape' && close());
		addEventListener('pointerdown', (e) => {
			if (current && !peek.contains(e.target) && !e.target.closest('[data-footnote-ref]')) close();
		});
		addEventListener(
			'scroll',
			() => {
				if (!current) return;
				if (onScreen(current)) position();
				else close();
			},
			{ passive: true },
		);
	}

	/* ---------- Plates ---------- */
	const STYLES =
		'fill stroke stroke-width stroke-opacity stroke-dasharray font-family font-size text-anchor'.split(' ');
	const save = (svg, name) => {
		// Write the computed colors in, so the file looks right outside this page.
		const out = svg.cloneNode(true);
		const from = [svg, ...svg.querySelectorAll('*')];
		[out, ...out.querySelectorAll('*')].forEach((el, i) => {
			const style = getComputedStyle(from[i]);
			for (const key of STYLES) el.style.setProperty(key, style.getPropertyValue(key));
		});
		for (const el of out.querySelectorAll('.off')) el.remove();
		const { width, height } = svg.viewBox.baseVal;
		out.setAttribute('xmlns', SVG);
		out.setAttribute('width', String(width * 2));
		out.setAttribute('height', String(height * 2));
		out.style.background = getComputedStyle(svg.closest('.bp-plate')).backgroundColor;
		const link = document.createElement('a');
		link.href = URL.createObjectURL(
			new Blob([new XMLSerializer().serializeToString(out)], { type: 'image/svg+xml' }),
		);
		link.download = name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 1000);
	};

	document.querySelectorAll('.bp-plate').forEach((plate, i) => {
		const svg = plate.querySelector('svg');
		if (!svg) return;
		const scroll = make('div', 'bp-scroll');
		scroll.tabIndex = 0;
		scroll.setAttribute('role', 'group');
		scroll.setAttribute('aria-label', 'Diagram');
		svg.replaceWith(scroll);
		const drawing = make('div', 'bp-drawing', scroll);
		drawing.append(svg);

		// One checkbox per named layer. Groups with the same name share it.
		const layers = Map.groupBy
			? Map.groupBy(svg.querySelectorAll('[data-layer]'), (g) => g.dataset.layer)
			: new Map([...svg.querySelectorAll('[data-layer]')].map((g) => [g.dataset.layer, [g]]));
		if (layers.size) {
			const bar = make('fieldset', 'bp-layers');
			bar.setAttribute('aria-label', 'Layers');
			for (const [name, groups] of layers) {
				const label = make('label', '', bar);
				const box = make('input', '', label);
				box.type = 'checkbox';
				box.checked = !groups.some((g) => 'off' in g.dataset);
				label.append(name);
				const sync = () => groups.forEach((g) => g.classList.toggle('off', !box.checked));
				box.addEventListener('change', sync);
				sync();
			}
			scroll.before(bar);
		}

		const caption = plate.querySelector('figcaption');
		const captions = make('span', 'bp-caption');
		const title = make('span', 'on', captions);
		if (caption) {
			title.append(...caption.childNodes);
			caption.append(captions);
			action('Save SVG', caption, () => save(svg, `fig-${String(i + 1).padStart(2, '0')}.svg`));
		}

		// Pointing at a box picks out the lines that touch it, and shows its detail in the caption.
		for (const box of svg.querySelectorAll('[data-node]')) {
			const joined = [...svg.querySelectorAll('[data-joins]')].filter((line) =>
				line.dataset.joins.split(' ').includes(box.dataset.node),
			);
			const detail = box.dataset.detail && make('span', '', captions, box.dataset.detail);
			const light = (on) => {
				for (const el of [box, ...joined]) el.classList.toggle('lit', on);
				if (!detail) return;
				detail.classList.toggle('on', on);
				title.classList.toggle('on', !on);
			};
			box.addEventListener('pointerenter', () => light(true));
			box.addEventListener('pointerleave', () => light(false));
			if (detail) {
				box.setAttribute('tabindex', '0');
				box.setAttribute('role', 'group');
				box.setAttribute('aria-label', `${box.textContent.trim()}: ${box.dataset.detail}`);
				box.addEventListener('focus', () => light(true));
				box.addEventListener('blur', () => light(false));
			}
		}

		// Drafting guides follow a mouse, not a finger, and lock onto the edges and middles of boxes.
		const REACH = 7;
		let stops = { x: [], y: [] };
		drawing.addEventListener('pointerenter', () => {
			const r = drawing.getBoundingClientRect();
			const boxes = [...svg.querySelectorAll('.bp-box > :first-child')].map((el) =>
				el.getBoundingClientRect(),
			);
			stops = {
				x: boxes.flatMap((b) => [b.left, b.left + b.width / 2, b.right].map((v) => v - r.left)),
				y: boxes.flatMap((b) => [b.top, b.top + b.height / 2, b.bottom].map((v) => v - r.top)),
			};
		});
		const follow = (guide, axis, at) => {
			const near = stops[axis].find((stop) => Math.abs(stop - at) < REACH);
			guide.classList.toggle('locked', near !== undefined);
			guide.style.transform = `translate${axis.toUpperCase()}(${near ?? at}px)`;
		};
		const [across, down] = [make('i', '', drawing), make('i', '', drawing)];
		drawing.addEventListener('pointermove', (e) => {
			if (e.pointerType !== 'mouse') return;
			const r = drawing.getBoundingClientRect();
			follow(across, 'y', e.clientY - r.top);
			follow(down, 'x', e.clientX - r.left);
			drawing.classList.add('in');
		});
		drawing.addEventListener('pointerleave', () => drawing.classList.remove('in'));
	});

	/* ---------- Decisions: headings for the phone layout ---------- */
	for (const table of document.querySelectorAll('.bp-decisions')) {
		const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
		// Changing display drops table semantics in some browsers, so state them.
		table.setAttribute('role', 'table');
		for (const row of table.querySelectorAll('tr')) {
			row.setAttribute('role', 'row');
			[...row.cells].forEach((cell, n) => {
				if (cell.tagName === 'TD') cell.dataset.label = heads[n] ?? '';
				const head = row.parentElement.tagName === 'THEAD' ? 'columnheader' : 'rowheader';
				cell.setAttribute('role', cell.tagName === 'TD' ? 'cell' : head);
			});
		}
		for (const group of table.querySelectorAll('thead, tbody')) group.setAttribute('role', 'rowgroup');
		table.dataset.ready = '';
	}
}
