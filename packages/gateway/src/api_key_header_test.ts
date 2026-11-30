/** `X-API-Key`: a second carrier for the bearer credential slot, verified by the same chain under the same rules. */
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { SessionRegistry } from '@tykotech/mcp';
import { generateAdminUser } from './admin_auth.ts';
import { createGatewayApp } from './app.ts';
import { API_KEY_HEADER, generateAccountKey, generateApiKey, presentedCredential, VerifierChain } from './auth.ts';
import { loadConfig } from './config.ts';
import { createLogger } from './logger.ts';
import { LoginStore } from './logins.ts';
import { scratch } from './support_test.ts';
import { UserStore } from './users.ts';

const ORIGIN = 'http://127.0.0.1:8787';
const HOST = '127.0.0.1:8787';
const PROBLEM = 'https://tykotech.eu/problems/';

Deno.test('x-api-key: presentedCredential names the carrier, and refuses what is malformed or ambiguous', () => {
	const key = `ttk_${'A'.repeat(43)}`;
	const other = `ttk_${'B'.repeat(43)}`;
	const read = (headers: Record<string, string>) => presentedCredential(new Headers(headers));

	assertEquals(read({}), { kind: 'none' });
	assertEquals(read({ authorization: `Bearer ${key}` }), { kind: 'authorization' });
	assertEquals(read({ 'X-API-Key': key }), { kind: 'api-key', token: key }, 'the header name is case-insensitive');
	// The same key in both headers is one credential; the bearer gate reads it from Authorization as before.
	assertEquals(read({ authorization: `Bearer ${key}`, [API_KEY_HEADER]: key }), { kind: 'authorization' });
	assertEquals(read({ authorization: `bearer ${key}`, [API_KEY_HEADER]: key }), { kind: 'authorization' });

	const reasonOf = (headers: Record<string, string>): string | undefined => {
		const presented = read(headers);
		return presented.kind === 'refused' ? presented.reason : undefined;
	};
	// Empty, two keys folded into one value by a repeated header, whitespace inside, a scheme prefix.
	for (const value of ['', `${key}, ${other}`, `${key} ${other}`, `Bearer ${key}`, 'ttk_<key>']) {
		assertEquals(reasonOf({ [API_KEY_HEADER]: value }), 'malformed', JSON.stringify(value));
	}
	const folded = new Headers();
	folded.append(API_KEY_HEADER, key);
	folded.append(API_KEY_HEADER, other);
	assertEquals((presentedCredential(folded) as { reason?: string }).reason, 'malformed', 'two X-API-Key headers');
	assertEquals(reasonOf({ [API_KEY_HEADER]: `ttks_${'0'.repeat(64)}` }), 'sign-in-token');
	// Two different credentials, or anything in Authorization that is not exactly `Bearer <the same key>`.
	for (const authorization of [`Bearer ${other}`, `Basic ${btoa('u:p')}`, `Bearer ${key} extra`, '']) {
		assertEquals(reasonOf({ authorization, [API_KEY_HEADER]: key }), 'conflict', authorization);
	}
});

interface Fixture {
	readonly key: string;
	readonly narrow: string;
	readonly password: string;
	readonly verifier: VerifierChain;
	readonly lines: string[];
	request(
		path: string,
		init?: { method?: string; headers?: Record<string, string>; body?: unknown },
	): Promise<Response>;
	close(): Promise<void>;
}

async function fixture(users?: UserStore): Promise<Fixture> {
	const { record, password } = await generateAdminUser('root');
	const key = await generateApiKey('ops', ['mcp:invoke', 'view:watch', 'view:control', 'admin']);
	const narrow = await generateApiKey('reader', ['mcp:invoke']);
	const config = loadConfig({
		TTK_HOST: '127.0.0.1',
		TTK_PORT: '8787',
		TTK_ADMIN_USER: JSON.stringify(record),
		TTK_API_KEYS: JSON.stringify([key.record, narrow.record]),
	});
	const lines: string[] = [];
	const logger = createLogger({ level: 'warn', write: (line) => void lines.push(line) });
	const verifier = new VerifierChain({
		config,
		allowAnonymous: false,
		users: users ?? new UserStore({ dataDir: null, seed: config.adminUser }),
		logins: new LoginStore({ dataDir: null }),
		logger: { warn: (message) => logger.warn(message) },
	});
	const registry = new SessionRegistry({ reapIntervalMs: 0 });
	const gateway = createGatewayApp({ config, verifier, registry, version: 'test', logger });
	return {
		key: key.key,
		narrow: narrow.key,
		password,
		verifier,
		lines,
		request: async (path, init = {}) =>
			await gateway.app.request(`${ORIGIN}${path}`, {
				method: init.method ?? 'GET',
				headers: {
					host: HOST,
					...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
					...init.headers,
				},
				...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
			}),
		close: async () => {
			await gateway.close();
			await registry.shutdown();
		},
	};
}

Deno.test('x-api-key: an API key in X-API-Key authenticates REST and /mcp like the same key as a bearer', async () => {
	const f = await fixture();
	try {
		const me = await f.request('/api/v1/auth/me', { headers: { 'X-API-Key': f.key } });
		assertEquals(me.status, 200);
		const body = await me.json() as { user: { id: string; scopes: string[] }; csrf?: string };
		assertEquals(body.user.id, 'ops');
		assertEquals(body.user.scopes.sort(), ['admin', 'mcp:invoke', 'view:control', 'view:watch']);
		assertEquals(body.csrf, undefined, 'a header credential is not a cookie: no CSRF value');
		assert(me.headers.get('x-ratelimit-remaining') !== null, 'charged to the same per-principal budget');

		// A change needs neither CSRF nor Origin: like Authorization, no browser attaches the header on its own.
		const ticket = await f.request('/api/v1/live/ticket', {
			method: 'POST',
			headers: { 'x-api-key': f.key },
			body: {},
		});
		assertEquals(ticket.status, 201);
		await ticket.body?.cancel();

		const listed = await f.request('/mcp', {
			method: 'POST',
			headers: { 'x-api-key': f.key, accept: 'application/json, text/event-stream' },
			body: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
		});
		assertEquals(listed.status, 200);
		assertStringIncludes(await listed.text(), 'browser_navigate');

		// The same key in both headers is accepted as one credential.
		const both = await f.request('/api/v1/auth/me', {
			headers: { authorization: `Bearer ${f.key}`, 'x-api-key': f.key },
		});
		assertEquals(both.status, 200);
		await both.body?.cancel();
	} finally {
		await f.close();
	}
});

Deno.test('x-api-key: scopes, rejection and revocation are the bearer rules exactly', async () => {
	const f = await fixture();
	try {
		// The key's own scopes, not more: a key without `admin` is refused an admin route.
		const forbidden = await f.request('/api/v1/users', { headers: { 'x-api-key': f.narrow } });
		assertEquals(forbidden.status, 403);
		assertEquals((await forbidden.json()).type, `${PROBLEM}forbidden-scope`);

		// A well-formed key that is not one gets the bearer gate's own answer, and the log keeps only its prefix.
		const unknown = `ttk_${'Z'.repeat(43)}`;
		const rejected = await f.request('/api/v1/auth/me', { headers: { 'x-api-key': unknown } });
		assertEquals(rejected.status, 401);
		assertStringIncludes(rejected.headers.get('www-authenticate') ?? '', 'Bearer');
		assertEquals((await rejected.json()).error, 'invalid_token');
		assert(f.lines.some((line) => line.includes('rejected credential ttk_ZZZZ')), f.lines.join('\n'));
		assertEquals(f.lines.some((line) => line.includes(unknown)), false, 'the key itself is never logged');

		// A key taken out of the record set stops working in this header at once, as it does as a bearer.
		const narrowOnly = f.verifier.apiKeyRecords.filter((record) => record.id === 'reader');
		assert(f.verifier.replaceApiKeys(narrowOnly));
		const revoked = await f.request('/api/v1/auth/me', { headers: { 'x-api-key': f.key } });
		assertEquals(revoked.status, 401);
		await revoked.body?.cancel();
	} finally {
		await f.close();
	}
});

Deno.test('x-api-key: malformed, sign-in and conflicting values fail closed with invalid-request', async () => {
	const f = await fixture();
	try {
		const login = await f.request('/api/v1/auth/login', {
			method: 'POST',
			body: { username: 'root', password: f.password },
		});
		const session = ((await login.json()) as { token: string }).token;
		assert(session.startsWith('ttks_'));

		const refusals: Array<[Record<string, string>, string]> = [
			[{ 'x-api-key': '' }, 'exactly one API key'],
			[{ 'x-api-key': `${f.key}, ${f.narrow}` }, 'exactly one API key'],
			[{ 'x-api-key': session }, 'Authorization: Bearer'],
			// A good bearer beside a different key is refused, not resolved by precedence — whichever one is valid.
			[{ authorization: `Bearer ${f.key}`, 'x-api-key': f.narrow }, 'not two different ones'],
			[{ authorization: `Bearer ${session}`, 'x-api-key': f.key }, 'not two different ones'],
		];
		for (const [headers, detail] of refusals) {
			const response = await f.request('/api/v1/auth/me', { headers });
			assertEquals(response.status, 400, JSON.stringify(Object.keys(headers)));
			const problem = await response.json() as { type: string; detail: string };
			assertEquals(problem.type, `${PROBLEM}invalid-request`);
			assertStringIncludes(problem.detail, detail);
		}
		assert(f.lines.some((line) => line.includes('auth.credential_refused') && line.includes('"conflict"')));
		for (const secret of [f.key, f.narrow, session]) {
			assertEquals(f.lines.some((line) => line.includes(secret)), false, 'no credential reaches the log');
		}
		// The sign-in token still works where sign-ins are read.
		const bearer = await f.request('/api/v1/auth/me', { headers: { authorization: `Bearer ${session}` } });
		assertEquals(bearer.status, 200);
		await bearer.body?.cancel();
	} finally {
		await f.close();
	}
});

Deno.test('x-api-key: beside a sign-in cookie the header decides, and the cookie is never read', async () => {
	const f = await fixture();
	try {
		const login = await f.request('/api/v1/auth/login', {
			method: 'POST',
			headers: { origin: ORIGIN },
			body: { username: 'root', password: f.password, session: 'cookie' },
		});
		assertEquals(login.status, 200);
		const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]!;
		await login.body?.cancel();

		const me = await f.request('/api/v1/auth/me', { headers: { cookie, 'x-api-key': f.narrow } });
		assertEquals(me.status, 200);
		const body = await me.json() as { user: { id: string }; csrf?: string };
		assertEquals(body.user.id, 'reader', 'the header, not the administrator cookie');
		assertEquals(body.csrf, undefined);

		// A bad key beside a good cookie is refused: the cookie is no fallback for a header that failed.
		const bad = await f.request('/api/v1/auth/me', { headers: { cookie, 'x-api-key': `ttk_${'Q'.repeat(43)}` } });
		assertEquals(bad.status, 401);
		await bad.body?.cancel();
		const malformed = await f.request('/api/v1/auth/me', { headers: { cookie, 'x-api-key': '' } });
		assertEquals(malformed.status, 400);
		await malformed.body?.cancel();
	} finally {
		await f.close();
	}
});

Deno.test('x-api-key: an account key in X-API-Key acts as its account, narrowed to the key', async () => {
	const dir = await scratch('x-api-key-');
	try {
		const { record } = await generateAdminUser('root');
		const users = new UserStore({ dataDir: dir, seed: record });
		await users.create({ username: 'alice', password: 'correct horse', scopes: ['mcp:invoke', 'view:watch'] });
		const minted = await generateAccountKey();
		await users.addKey('alice', {
			id: minted.id,
			prefix: minted.prefix,
			sha256: minted.sha256,
			scopes: ['mcp:invoke'],
		});
		const f = await fixture(users);
		try {
			const me = await f.request('/api/v1/auth/me', { headers: { 'x-api-key': minted.secret } });
			assertEquals(me.status, 200);
			const body = await me.json() as { user: { id: string; username: string; scopes: string[] } };
			assertEquals(body.user.id, 'admin:alice');
			assertEquals(body.user.username, 'alice');
			assertEquals(body.user.scopes, ['mcp:invoke']);
		} finally {
			await f.close();
		}
	} finally {
		await Deno.remove(dir, { recursive: true });
	}
});
