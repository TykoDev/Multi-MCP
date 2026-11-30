/** System › Diagnostics checks: the model, URL and sandbox checks, and the admin route that runs them. */
import { assert, assertEquals, assertRejects } from '@std/assert';
import { SessionRegistry } from '@tykotech/mcp';
import { createGatewayApp } from './app.ts';
import { generateApiKey, VerifierChain } from './auth.ts';
import { loadConfig } from './config.ts';
import { runDiagnosticCheck } from './diagnostics_checks.ts';
import { createLogger } from './logger.ts';
import type { ModelProvidersConfig, ModelProviderSettings } from './model_providers.ts';
import { HttpProblem } from './problem.ts';

const ORIGIN = 'http://127.0.0.1:8787';
const KEY = 'sk-diag-0123456789abcdefghijklmnop';

/** A stub OpenAI-compatible provider on 127.0.0.1: one-word chat replies and three-dimension embeddings. */
function stubProvider(status = 200): { url: string; paths: string[]; close(): Promise<void> } {
	const paths: string[] = [];
	const server = Deno.serve({ hostname: '127.0.0.1', port: 0, onListen: () => {} }, async (request) => {
		const path = new URL(request.url).pathname;
		paths.push(path);
		await request.body?.cancel();
		if (status !== 200) {
			return new Response(`{"error":"${KEY}"}`, { status, headers: { 'content-type': 'application/json' } });
		}
		if (path.endsWith('/embeddings')) return Response.json({ data: [{ index: 0, embedding: [0.1, 0.2, 0.3] }] });
		return Response.json({
			choices: [{ message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
			usage: { prompt_tokens: 7, completion_tokens: 1 },
		});
	});
	return { url: `http://127.0.0.1:${server.addr.port}/v1`, paths, close: () => server.shutdown() };
}

function providers(baseUrl: string): ModelProvidersConfig {
	const settings: ModelProviderSettings = {
		id: 'gw',
		kind: 'openai',
		label: 'Gateway',
		baseUrl,
		host: new URL(baseUrl).host,
		models: ['chat-x'],
		embeddingModels: ['text-embedding-3-large'],
		defaultModel: 'chat-x',
		apiKey: KEY,
		keySource: 'stored',
		headers: {},
		allowHttp: false,
		maxTokensParam: 'max_tokens',
		maxSteps: 8,
		maxOutputTokens: 512,
		tokenBudget: 10_000,
	};
	return { default: 'gw', providers: [settings] };
}

Deno.test('diagnostics: a model check calls a saved chat or embedding model and reports by class on failure', async () => {
	const stub = stubProvider();
	const failing = stubProvider(401);
	try {
		const deps = { providers: () => providers(stub.url), allowedDomains: [], allowedDomainsScope: 'documents' };
		const chat = await runDiagnosticCheck({ check: 'model', provider: 'gw', model: 'chat-x' }, deps);
		assertEquals([chat.ok, chat.details.role, chat.details.reply, chat.details.output_tokens], [
			true,
			'chat',
			'pong',
			1,
		]);
		const embed = await runDiagnosticCheck({ check: 'model', provider: 'gw', model: 'text-embedding-3-large' }, deps);
		assertEquals([embed.ok, embed.details.role, embed.details.dims], [true, 'embedding', 3]);
		assertEquals(stub.paths, ['/v1/chat/completions', '/v1/embeddings']);

		// Only saved providers and their listed models: the check takes no URL or key of its own.
		for (
			const body of [{ check: 'model', provider: 'other', model: 'chat-x' }, {
				check: 'model',
				provider: 'gw',
				model: 'nope',
			}]
		) {
			await assertRejects(() => runDiagnosticCheck(body, deps), HttpProblem);
		}
		// A refused call is ok: false, in the client's fixed words — never the body, which here quotes the key.
		const refused = await runDiagnosticCheck(
			{ check: 'model', provider: 'gw', model: 'chat-x' },
			{ ...deps, providers: () => providers(failing.url) },
		);
		assertEquals(refused.ok, false);
		assert(!JSON.stringify(refused).includes(KEY));
	} finally {
		await stub.close();
		await failing.close();
	}
});

Deno.test('diagnostics: a URL check applies the browser allowlist without dialling; no sandbox reads as not configured', async () => {
	const deps = { providers: () => null, allowedDomains: ['example.com'], allowedDomainsScope: 'documents' };
	const allowed = await runDiagnosticCheck({ check: 'url', url: 'https://docs.example.com/a' }, deps);
	assertEquals([allowed.ok, allowed.details.host, allowed.details.allowlist], [
		true,
		'docs.example.com',
		'1 allowed domains',
	]);
	const blocked = await runDiagnosticCheck({ check: 'url', url: 'https://evil-example.com/' }, deps);
	assertEquals([blocked.ok, blocked.details.code], [false, 'navigation-blocked']);
	const scheme = await runDiagnosticCheck({ check: 'url', url: 'file:///etc/passwd' }, deps);
	assertEquals([scheme.ok, scheme.details.code], [false, 'navigation-blocked']);
	const sandbox = await runDiagnosticCheck({ check: 'sandbox' }, deps);
	assertEquals([sandbox.ok, sandbox.details.configured], [false, false]);
	for (const body of [{}, { check: 'shell' }, { check: 'url' }, { check: 'sandbox', extra: 1 }]) {
		await assertRejects(() => runDiagnosticCheck(body, deps), HttpProblem);
	}
});

Deno.test('diagnostics: the checks route needs admin and answers a check result', async () => {
	const admin = await generateApiKey('admin', ['admin', 'mcp:invoke']);
	const reader = await generateApiKey('reader', ['mcp:invoke']);
	const config = loadConfig({
		TTK_HOST: '127.0.0.1',
		TTK_PORT: '8787',
		TTK_API_KEYS: JSON.stringify([admin.record, reader.record]),
	});
	const verifier = new VerifierChain({ config, allowAnonymous: false });
	const registry = new SessionRegistry({ reapIntervalMs: 0 });
	const gateway = createGatewayApp({
		config,
		verifier,
		registry,
		version: 'test',
		logger: createLogger({ level: 'error' }),
	});
	const post = (token: string, body: unknown) =>
		gateway.app.request(`${ORIGIN}/api/v1/system/diagnostics/checks`, {
			method: 'POST',
			headers: { host: '127.0.0.1:8787', authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			body: JSON.stringify(body),
		});
	try {
		const forbidden = await post(reader.key, { check: 'url', url: 'https://example.com/' });
		assertEquals(forbidden.status, 403);
		await forbidden.body?.cancel();
		const ok = await post(admin.key, { check: 'url', url: 'https://example.com/' });
		assertEquals(ok.status, 200);
		assertEquals((await ok.json()).ok, true);
		const bad = await post(admin.key, { check: 'model', provider: 'none', model: 'x' });
		assertEquals(bad.status, 400);
		assertEquals((await bad.json()).type, 'https://tykotech.eu/problems/invalid-request');
	} finally {
		await gateway.close();
		await registry.shutdown();
	}
});
