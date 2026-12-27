/**
 * Adds a reader to the newsletter. The site is plain files, so this small Cloudflare Worker holds the
 * Resend key. Resend stores the readers, sends the emails and handles unsubscribes and bounces.
 */
interface Env {
	/** A secret, set with `wrangler secret put`. Never in the repo. */
	RESEND_API_KEY: string;
	SEGMENT_ID: string;
	/** The site first, then any other origin allowed to call this. */
	ORIGINS: string[];
	LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const resend = async (env: Env, method: string, path: string, body?: object) => {
	const response = await fetch(`https://api.resend.com${path}`, {
		method,
		headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
		body: body && JSON.stringify(body),
		signal: AbortSignal.timeout(8000),
	});
	if (!response.ok && response.status !== 404) {
		throw new Error(`Resend answered ${response.status} to ${method}: ${await response.text()}`);
	}
	return response.ok;
};

/** Works for new readers, for people already on the list, and for anyone coming back. */
const subscribe = async (env: Env, email: string) => {
	const contact = `/contacts/${encodeURIComponent(email)}`;
	const known = await resend(env, 'PATCH', contact, { unsubscribed: false });
	const added = known
		? await resend(env, 'POST', `${contact}/segments/${env.SEGMENT_ID}`)
		: await resend(env, 'POST', '/contacts', { email, unsubscribed: false, segments: [{ id: env.SEGMENT_ID }] });
	if (!added) throw new Error('Resend has no such segment. Check SEGMENT_ID.');
};

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const origin = request.headers.get('Origin') ?? '';
		const headers: Record<string, string> = { Vary: 'Origin' };
		if (env.ORIGINS.includes(origin)) {
			headers['Access-Control-Allow-Origin'] = origin;
			headers['Access-Control-Allow-Headers'] = 'Content-Type';
		}
		if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
		if (request.method !== 'POST') return Response.redirect(env.ORIGINS[0], 302);

		const isJson = (request.headers.get('Content-Type') ?? '').includes('application/json');
		const answer = (status: number, error?: string) => {
			if (isJson) return Response.json(error ? { error } : { ok: true }, { status, headers });
			// Without JavaScript the form posts itself. The footer shows its thanks at #joined.
			if (error) return new Response(error, { status });
			return new Response(null, { status: 303, headers: { Location: `${env.ORIGINS[0]}/#joined` } });
		};

		let fields: Record<string, unknown>;
		try {
			fields = isJson ? await request.json() : Object.fromEntries(await request.formData());
		} catch {
			return answer(400, 'That didn’t come through. Please try again.');
		}
		// Only a bot fills in the hidden field. Let it think it worked.
		if (fields?.website) return answer(200);

		const email = String(fields?.email ?? '').trim().toLowerCase();
		if (!EMAIL.test(email) || email.length > 254) return answer(400, 'That doesn’t look like an email address.');

		const { success } = await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' });
		if (!success) return answer(429, 'Too many tries. Please wait a minute.');

		try {
			await subscribe(env, email);
		} catch (error) {
			console.error(error);
			return answer(502, 'That didn’t work, and it’s on my end. Please try again shortly.');
		}
		return answer(200);
	},
};
