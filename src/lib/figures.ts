// Pictures in a post, a paper or a review. ![[canal-at-dusk]] shows one from the gallery, and ordinary
// Markdown, ![What's in it](./photo.jpg "The caption"), shows one that's only on that page. Several on
// one line become one figure, Fig 2a, 2b and so on. This runs on finished HTML, so Markdown and MDX behave the same.
import { IMAGES } from '../consts';
import { linkHashtags } from './hashtags';
import { icon } from './icons';
import { getPictures } from './images';
import { type Picture, escape, picturePath } from './picture';

/** The column is 39rem wide, or the screen's width on a phone. */
const SIZES = '(min-width: 41.5rem) 39rem, calc(100vw - 2.5rem)';
interface Figure {
	img: string;
	ratio: number;
	/** HTML. */
	caption?: string;
	/** Where it leads: its own page, or the file. */
	href: string;
	slug?: string;
	mat?: string;
	/** A drawing is never cropped. */
	whole?: boolean;
}

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

/** The gallery's picture called `name`, or an error that says what's wrong. */
function find(pictures: Picture[], name: string, page: string) {
	const found = pictures.find(({ slug }) => slug === name);
	if (found) return found;
	const known = pictures.map(({ slug }) => slug);
	const close = known.filter((slug) => slug.includes(name) || name.includes(slug) || slug.slice(0, 5) === name.slice(0, 5));
	throw new Error(`${page} shows ![[${name}]], but there's no src/content/images/${name}.md${import.meta.env.DEV ? '' : ', or it’s a draft'}.${close.length > 0 ? ` Did you mean ${close.slice(0, 3).join(' or ')}?` : ''}`);
}

function fromGallery(picture: Picture, caption?: string): Figure {
	const { slug, alt, src, thumb, w, h } = picture;
	const thumbWidth = Math.round(Math.min(w, 1600, (640 * w) / h));
	const srcset = thumb === src ? '' : ` srcset="${thumb} ${thumbWidth}w, ${src} ${w}w" sizes="${SIZES}"`;
	return {
		img: `<img src="${thumb}"${srcset} alt="${escape(alt)}" width="${w}" height="${h}" loading="lazy" decoding="async">`,
		ratio: w / h,
		caption: caption || picture.caption || escape(picture.title),
		href: picturePath(slug),
		slug,
		mat: picture.mat,
		whole: picture.kind === 'diagram' || picture.kind === 'screenshot',
	};
}

/** One that's only on this page. Its caption is the Markdown title. */
function fromPage(tag: string): Figure {
	const title = attribute(tag, 'title');
	const [w, h] = ['width', 'height'].map((name) => Number(attribute(tag, name)));
	const src = attribute(tag, 'src') ?? '';
	const widest = attribute(tag, 'srcset')?.split(/,\s+/).at(-1)?.split(' ')[0];
	return {
		img: tag
			.replace(/\s(title|sizes|data-[\w-]+|style)="[^"]*"/g, '')
			.replace('<img', `<img${attribute(tag, 'srcset') ? ` sizes="${SIZES}"` : ''}${attribute(tag, 'loading') ? '' : ' loading="lazy"'}`),
		ratio: w && h ? w / h : 1.5,
		caption: title && linkHashtags(title),
		href: widest ?? src,
		whole: /\.svg\b/.test(src),
	};
}

/** The picture itself, which opens the viewer. */
const drawShot = ({ img, href, slug, mat }: Figure) =>
	IMAGES.openInPosts || slug
		? `<a class="shot" href="${href}" data-picture="${slug ?? ''}"${mat ? ` style="background:${escape(mat)}"` : ''}>${img}<i>${icon('enlarge')}</i></a>`
		: `<span class="shot">${img}</span>`;

const drawOne = (figure: Figure) => {
	const { ratio, caption } = figure;
	const size = ratio < 0.9 ? ` style="--w:${Math.max(ratio * 38, 18).toFixed(2)}rem"` : '';
	return `<figure class="bp-plate bp-picture"${size}>${drawShot(figure)}${caption ? `<figcaption><span>${caption}</span></figcaption>` : ''}</figure>`;
};

/**
 * Several, side by side in one frame and always the same height. pictures.css does the sizing from three
 * numbers: each picture's shape, all the shapes added up, and the widest. If they fit at a good height
 * they fill the frame, and otherwise they slide.
 */
const drawSet = (figures: Figure[]) => {
	const shapes = figures.map(({ ratio }) => Math.min(3, Math.max(0.4, ratio)));
	const sum = shapes.reduce((a, b) => a + b);
	const named = figures.some(({ caption }) => caption);
	const cells = figures.map((figure, i) => {
		const img = figure.img.replace(/ sizes="[^"]*"/, ` sizes="(min-width: 41.5rem) ${Math.min(39, shapes[i] * 24).toFixed(1)}rem, 88vw"`);
		return `<figure style="--r:${shapes[i].toFixed(4)}"${figure.whole ? ' data-whole' : ''}>${drawShot({ ...figure, img })}${named ? `<figcaption><span>${figure.caption ?? ''}</span></figcaption>` : ''}</figure>`;
	});
	const button = (way: 'back' | 'on') => `<button class="${way}" type="button" tabindex="-1" aria-hidden="true">${icon(way === 'back' ? 'left' : 'right', 20)}</button>`;
	return `<div class="bp-plate bp-picture bp-set" role="group" aria-label="${figures.length} pictures" style="--sum:${sum.toFixed(4)};--widest:${Math.max(...shapes).toFixed(4)}"><div class="track"><div>${cells.join('')}</div></div><div class="slide"><div aria-hidden="true"><i></i></div>${button('back')}${button('on')}</div></div>`;
};
export const drawFigures = (figures: Figure[]) => (figures.length === 1 ? drawOne(figures[0]) : drawSet(figures));

const EMBED = /!\[\[\s*([^\]|]+?)\s*(?:\|([\s\S]*?))?\]\]/g;
const ONLY_PICTURES = /<p>((?:\s|<br\s*\/?>|<img\b[^>]*>|!\[\[(?:(?!\]\])[\s\S])*\]\])+)<\/p>/g;

/** Puts a page's pictures into it. `page` is what an error calls it. */
export async function placeFigures(html: string, page: string) {
	if (!/<img\b|!\[\[/.test(html)) return html;
	const pictures = html.includes('![[') ? await getPictures() : [];
	const placed = html.replace(ONLY_PICTURES, (_, inside: string) => {
		const figures = [...inside.matchAll(new RegExp(`${EMBED.source}|<img\\b[^>]*>`, 'g'))].map(([whole, name, caption]) =>
			name ? fromGallery(find(pictures, name, page), caption?.trim()) : fromPage(whole),
		);
		return drawFigures(figures);
	});
	const missed = placed.replace(/<(code|pre)\b[\s\S]*?<\/\1>/g, '').match(/!\[\[[^\]]*\]\]/);
	if (missed) throw new Error(`${page}: put ${missed[0]} on a line of its own. It can't be in the middle of a sentence.`);
	return placed;
}

/** The pictures in a piece of HTML, ready to go inside something else. */
export async function shotsIn(html: string, page: string) {
	const pictures = html.includes('![[') ? await getPictures() : [];
	return [...html.matchAll(new RegExp(`${EMBED.source}|<img\\b[^>]*>`, 'g'))].map(([whole, name]) => {
		const { img, href, slug, mat, whole: drawing } = name ? fromGallery(find(pictures, name, page)) : fromPage(whole);
		const inside = img.replace(/ sizes="[^"]*"/, ' sizes="(min-width: 41.5rem) 34rem, 88vw"');
		const crop = drawing ? ' data-whole' : '';
		return IMAGES.openInPosts || slug
			? `<figure${crop}><a class="pic" href="${href}" data-picture="${slug ?? ''}"${mat ? ` style="background:${escape(mat)}"` : ''}>${inside}</a></figure>`
			: `<figure${crop}><span class="pic">${inside}</span></figure>`;
	});
}

/** For .astro pages: pictures from the gallery, by name. */
export async function figuresOf(names: string[], page: string, caption?: string) {
	const pictures = await getPictures();
	return drawFigures(names.map((name) => fromGallery(find(pictures, name, page), caption && escape(caption))));
}
