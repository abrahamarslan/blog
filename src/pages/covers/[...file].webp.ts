import { existsSync, readdirSync } from 'node:fs';
import type { APIRoute, GetStaticPaths } from 'astro';
import { PDF_FOLDERS, drawCover } from '../../lib/pdf-pages';

// The first page of each PDF. It's what the viewer shows until someone uses it.
export const getStaticPaths = (() =>
	PDF_FOLDERS.filter((folder) => existsSync(`public/${folder}`)).flatMap((folder) =>
		readdirSync(`public/${folder}`, { recursive: true, encoding: 'utf8' })
			.filter((name) => /\.pdf$/i.test(name))
			.map((name) => ({ params: { file: `${folder}/${name.replace(/\.pdf$/i, '')}` }, props: { pdf: `/${folder}/${name}` } })),
	)) satisfies GetStaticPaths;

export const GET: APIRoute<{ pdf: string }> = async ({ props }) => new Response(new Uint8Array(await drawCover(props.pdf)), { headers: { 'Content-Type': 'image/webp' } });
