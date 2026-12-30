/**
 * Keeps the drawings on /wall/, in a Cloudflare D1 database. The site is plain files, so this small Worker
 * takes them in, hands them out, and lets the owner decide which ones go up.
 */
import { MOST, cleanDrawing, cleanText, isDrawn } from '../src/lib/doodle';

interface Limit {
	limit(options: { key: string }): Promise<{ success: boolean }>;
}
interface Statement {
	bind(...values: unknown[]): Statement;
	all<T>(): Promise<{ results: T[] }>;
	first<T>(): Promise<T | null>;
	run(): Promise<{ meta: { changes: number } }>;
}
interface Env {
	DB: { prepare(sql: string): Statement };
	/** The site first, then any other origin allowed to call this. */
	ORIGINS: string[];
	LOOK_FIRST: boolean;
	/** A secret, set with `wrangler secret put`. Never in the repo. */
	OWNER_KEY?: string;
	SENDS: Limit;
	TAPS: Limit;
}
interface Row {
	id: number;
	name: string;
	words: string;
	drawing: string;
	up: number;
	sent: string;
	stars: number;
}

/** How many come at once. */
const PAGE = 12;
/** When this many are waiting to be looked at, nobody can add to the pile. */
const PILE = 200;

const COLUMNS = 'id, name, words, drawing, up, sent, (SELECT COUNT(*) FROM stars WHERE sheet = sheets.id) AS stars';

const hash = async (text: string) => {
	const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
	return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};
/** The drawing is already JSON, so it goes in as it is. */
const write = ({ drawing, up, ...rest }: Row) => `${JSON.stringify({ ...rest, up: up === 1 }).slice(0, -1)},"drawing":${drawing}}`;

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const { pathname, searchParams } = new URL(request.url);
		const { method } = request;
		const origin = request.headers.get('Origin') ?? '';
		const known = env.ORIGINS.includes(origin);
		const headers: Record<string, string> = {
			Vary: 'Origin',
			'Cache-Control': 'no-store',
			'Content-Type': 'application/json; charset=utf-8',
			'X-Content-Type-Options': 'nosniff',
			'X-Robots-Tag': 'noindex',
		};
		if (known) {
			headers['Access-Control-Allow-Origin'] = origin;
			headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
			headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE';
			headers['Access-Control-Max-Age'] = '86400';
		}
		const reply = (body: string, status = 200) => new Response(body, { status, headers });
		const problem = (status: number, error: string) => reply(JSON.stringify({ error }), status);
		const list = (rows: Row[], next?: number) => reply(`{"sheets":[${rows.map(write).join(',')}],"next":${next ?? null}}`);

		if (method === 'OPTIONS') return new Response(null, { status: 204, headers });
		if (pathname === '/') return Response.redirect(`${env.ORIGINS[0]}/wall/`, 302);
		if (method !== 'GET' && !known) return problem(403, 'Drawings only come from the wall itself.');

		const visitor = request.headers.get('CF-Connecting-IP') ?? '';
		const tooMany = () => problem(429, 'That’s a lot at once. Please wait a minute.');
		const key = request.headers.get('Authorization')?.match(/^Bearer (.{16,200})$/)?.[1];

		try {
			/* ---------- Sending one ---------- */
			if (method === 'POST' && pathname === '/sheets') {
				if (!(await env.SENDS.limit({ key: visitor })).success) return tooMany();
				const tooBig = () => problem(413, 'That drawing is too big to pin. Undo a few strokes.');
				if (Number(request.headers.get('Content-Length')) > MOST.bytes) return tooBig();
				const text = await request.text();
				if (text.length > MOST.bytes) return tooBig();
				let sent: Record<string, unknown>;
				try {
					sent = JSON.parse(text);
				} catch {
					return problem(400, 'That didn’t come through. Please try again.');
				}
				// Only a bot fills in the hidden field. Let it think it worked.
				if (sent?.website) return reply('{"id":0,"key":"","up":false}');
				const drawing = cleanDrawing(sent?.drawing);
				if (!drawing) return problem(400, 'That drawing didn’t come through. Please try again.');
				if (!isDrawn(drawing.strokes)) return problem(400, 'Draw something first. One line is enough.');
				const { waiting } = (await env.DB.prepare('SELECT COUNT(*) AS waiting FROM sheets WHERE up = 0').first<{ waiting: number }>())!;
				if (waiting >= PILE) return problem(503, 'So many are waiting that there’s no room for more today. Your drawing is still here, so try again tomorrow.');
				const secret = [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
				const up = env.LOOK_FIRST ? 0 : 1;
				const row = await env.DB.prepare('INSERT INTO sheets (name, words, drawing, key_hash, up) VALUES (?, ?, ?, ?, ?) RETURNING id')
					.bind(cleanText(sent.name, MOST.name), cleanText(sent.words, MOST.words), JSON.stringify(drawing), await hash(secret), up)
					.first<{ id: number }>();
				return reply(JSON.stringify({ id: row!.id, key: secret, up: up === 1 }), 201);
			}

			if (!(await env.TAPS.limit({ key: visitor })).success) return tooMany();

			/* ---------- The wall ---------- */
			if (method === 'GET' && pathname === '/sheets') {
				const before = Number(searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
				const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM sheets WHERE up = 1 AND id < ? ORDER BY id DESC LIMIT ?`).bind(before, PAGE + 1).all<Row>();
				const page = results.slice(0, PAGE);
				return list(page, results.length > PAGE ? page.at(-1)!.id : undefined);
			}

			const isOwner = async () => {
				if (!key || !env.OWNER_KEY) return false;
				return (await hash(key)) === (await hash(env.OWNER_KEY));
			};

			/* ---------- The owner's pile, the oldest first ---------- */
			if (method === 'GET' && pathname === '/waiting') {
				if (!(await isOwner())) {
					if (!(await env.SENDS.limit({ key: visitor })).success) return tooMany();
					return problem(401, 'That isn’t the key.');
				}
				const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM sheets WHERE up = 0 ORDER BY id LIMIT ?`).bind(PAGE).all<Row>();
				return list(results);
			}

			const [, digits, part] = pathname.match(/^\/sheets\/(\d{1,15})(?:\/(star|up))?$/) ?? [];
			const id = Number(digits);
			const gone = () => problem(404, 'That one isn’t on the wall any more.');
			if (!digits) return problem(404, 'There’s nothing here.');

			/* ---------- One of them ---------- */
			if (part === 'star' && (method === 'PUT' || method === 'DELETE')) {
				const who = searchParams.get('who') ?? '';
				if (!/^[\da-f-]{36}$/.test(who)) return problem(400, 'That didn’t come through. Please try again.');
				await (method === 'PUT'
					? env.DB.prepare('INSERT OR IGNORE INTO stars (sheet, who) SELECT id, ? FROM sheets WHERE id = ? AND up = 1').bind(who, id)
					: env.DB.prepare('DELETE FROM stars WHERE who = ? AND sheet = ?').bind(who, id)
				).run();
				const row = await env.DB.prepare('SELECT COUNT(*) AS stars FROM stars WHERE sheet = ?').bind(id).first<{ stars: number }>();
				return reply(JSON.stringify(row));
			}
			if (part === 'up' && method === 'PUT') {
				if (!(await isOwner())) return problem(401, 'That isn’t the key.');
				const { meta } = await env.DB.prepare('UPDATE sheets SET up = 1 WHERE id = ?').bind(id).run();
				return meta.changes ? reply('{"ok":true}') : gone();
			}
			if (!part && (method === 'GET' || method === 'DELETE')) {
				// The sender's key works for their own drawing, and the owner's for all of them.
				const may = [(await isOwner()) ? 1 : 0, key ? await hash(key) : ''];
				if (method === 'GET') {
					const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM sheets WHERE id = ? AND (up = 1 OR ? OR key_hash = ?)`).bind(id, ...may).first<Row>();
					return row ? reply(write(row)) : gone();
				}
				const { meta } = await env.DB.prepare('DELETE FROM sheets WHERE id = ? AND (? OR key_hash = ?)').bind(id, ...may).run();
				return meta.changes ? reply('{"ok":true}') : gone();
			}
			return problem(405, 'There’s nothing here.');
		} catch (error) {
			console.error(error);
			return problem(500, 'That didn’t work, and it’s on my end. Please try again shortly.');
		}
	},
};
