import type { APIRoute } from 'astro';
import { NO_AI } from '../../consts';

/** The reservation European copyright law asks for, where its readers look. See https://www.w3.org/2022/tdmrep. */
export const GET: APIRoute = ({ site }) =>
	Response.json(NO_AI ? [{ location: '/', 'tdm-reservation': 1, 'tdm-policy': new URL('/terms/', site).href }] : []);
