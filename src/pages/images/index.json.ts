import type { APIRoute } from 'astro';
import { getPictures } from '../../lib/images';

/** Every picture and what's known about it, for the wall and the viewer. */
export const GET: APIRoute = async () => Response.json(await getPictures());
