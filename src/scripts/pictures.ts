// Opens the viewer from a picture on any page. Each one is a link to its own page or file, so it still
// works without this, and in a new tab. The viewer itself comes when somebody reaches for a picture.
import type { Picture } from '../lib/picture';
import type { Options, Shown } from './viewer';

/** The page this document was made for. The viewer changes the address without loading another. */
const home = location.pathname;

let viewer: Promise<typeof import('./viewer')> | undefined;
let pictures: Promise<Picture[]> | undefined;
const retry = <T>(promise: Promise<T>, forget: () => void) =>
	promise.catch((error) => {
		// Offline, perhaps. The next one tries again.
		forget();
		throw error;
	});
const loadViewer = () => (viewer ??= retry(import('./viewer'), () => (viewer = undefined)));
export const loadPictures = () =>
	(pictures ??= retry(
		fetch('/images/index.json').then((answer) => {
			if (!answer.ok) throw new Error(String(answer.status));
			return answer.json() as Promise<Picture[]>;
		}),
		() => (pictures = undefined),
	));

/** The gallery says which pictures come before and after, because its index only has some on the page. */
let order: (() => string[]) | undefined;
export const setOrder = (now: () => string[]) => (order = now);

const linksIn = (root: ParentNode) => [...root.querySelectorAll<HTMLAnchorElement>('a[data-picture]')];
/** One that's only in this post: what the page itself says about it. */
const loose = (link: HTMLAnchorElement): Shown => {
	const img = link.querySelector('img')!;
	const caption = link.closest('figure')?.querySelector('figcaption span')?.innerHTML;
	return {
		slug: '', title: img.alt, alt: img.alt, loose: caption ?? '', kind: 'photo', tags: [], exact: false, camera: [], marks: [], color: 'transparent', palette: [],
		src: link.href, thumb: img.currentSrc || img.src, w: img.width && Number(img.getAttribute('width')), h: Number(img.getAttribute('height')), used: [], draft: false,
	};
};

/** Opens one from the gallery, from a link or without one. */
export const openPicture = async (slug: string, options: Options = {}, link?: HTMLAnchorElement) => {
	const root = link?.closest<HTMLElement>('.bp-thumbs') ?? document.querySelector('main') ?? document.body;
	const inPost = link && !order && !document.querySelector('[data-about]');
	const links = inPost ? linksIn(root) : [];
	// A post with only its own pictures has no use for the gallery's.
	const wanted = slug || links.some(({ dataset }) => dataset.picture);
	const [{ open }, all] = await Promise.all([loadViewer(), wanted ? loadPictures() : []]);
	const known = (name: string) => all.find((picture) => picture.slug === name);
	let list: Shown[] = [];
	let at = 0;
	if (inPost) {
		for (const one of links) {
			const its = one.dataset.picture ? known(one.dataset.picture) : loose(one);
			if (!its) continue;
			const same = its.slug ? list.findIndex((other) => other.slug === its.slug) : -1;
			if (one === link) at = same < 0 ? list.length : same;
			if (same < 0) list.push(its);
		}
	} else {
		list = (order?.() ?? []).flatMap((name) => known(name) ?? []);
		if (!list.some((picture) => picture.slug === slug)) list = all;
		at = list.findIndex((picture) => picture.slug === slug);
	}
	if (!list[at]) throw new Error('No such picture');
	open(list, at, {
		all,
		home,
		/** Where a picture is on this page, to grow out of and go back to. */
		find: (picture, i) => (inPost && !picture.slug ? links.filter(({ dataset }) => !dataset.picture)[list.filter(({ slug }) => !slug).indexOf(list[i])] : linksIn(document).find((one) => one.dataset.picture === picture.slug && one.offsetWidth > 0)),
		from: link,
		...options,
	});
};

document.addEventListener('click', (e) => {
	const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-picture]');
	if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
	e.preventDefault();
	openPicture(link.dataset.picture!, {}, link).catch(() => (location.href = link.href));
});
// A head start, so the click itself is quick.
const warm = (e: Event) => {
	const link = (e.target as Element).closest?.<HTMLElement>('a[data-picture]');
	if (!link) return;
	loadViewer().catch(() => {});
	if (link.dataset.picture) loadPictures().catch(() => {});
};
for (const type of ['pointerover', 'focusin']) document.addEventListener(type, warm, { passive: true });

/* Back closes the viewer, and Forward opens it again. */
addEventListener('popstate', async ({ state }) => {
	const slug = state?.picture as string | undefined;
	if (slug && location.pathname !== home) return openPicture(slug, { again: true }).catch(() => location.reload());
	if (viewer) (await viewer).hide();
	// The page was reloaded while a picture was open, so this document isn't the one behind it.
	if (location.pathname !== home) location.reload();
});
