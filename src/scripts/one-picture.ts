// A picture's own page. What needs the whole screen, such as the large map, opens the viewer.
import { type Hooks, bringToLife } from './about-picture';
import { loadPictures, openPicture } from './pictures';

const about = document.querySelector<HTMLElement>('[data-about]');
if (about) {
	const slug = about.dataset.about!;
	const start = async () => {
		const all = await loadPictures();
		const picture = all.find((other) => other.slug === slug)!;
		const hooks: Hooks = {
			go: (other) => (location.href = `/images/${other}/`),
			full: (on) => {
				if (!on) return;
				import('./globe').then(({ expand }) => {
					expand(false, true);
					openPicture(slug, { map: true, closed: giveBack });
				});
			},
		};
		let quiet = bringToLife(about, picture, all, hooks);
		/** There's one globe, and the viewer may have taken it. */
		const giveBack = () => {
			quiet();
			import('./about-picture').then(({ showGlobe }) => {
				const place = about.querySelector<HTMLElement>('.globe-place');
				if (place?.childElementCount === 0) showGlobe(picture, all, hooks, place).catch(() => {});
			});
			quiet = () => {};
		};
		for (const row of about.querySelectorAll<HTMLElement>('[data-mark]')) row.addEventListener('click', () => openPicture(slug, { mark: Number(row.dataset.mark), closed: giveBack }).catch(() => {}));
	};
	// Without it, the page still says everything it knows.
	start().catch(() => {});
}
