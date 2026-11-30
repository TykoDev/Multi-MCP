/**
 * `POST /api/v1/system/diagnostics/checks` — the System › Diagnostics tab's live checks, one per request, admin only.
 *
 * - `model`: one tiny call to a **saved** provider's model — a one-word chat reply, or one embedding for an embedding
 *   model — through the same clients and checks the agents and memory use (their `base_url` only, no redirect, bounded
 *   bodies, failures reported by class and never in the provider's words). A typed key is never accepted here.
 * - `url`: whether `browser_navigate` would open a URL under `TTK_ALLOWED_DOMAINS` — the same `assertNavigable`. Nothing
 *   is dialled.
 * - `sandbox`: the coding sandbox's `/healthz`, through the gateway's own client.
 *
 * Every answer has the same shape — `ok`, a one-line `summary`, `latency_ms` and a few scalar `details` — so the tab
 * renders all checks alike. A check that ran and failed is `ok: false` with status 200; a body that names no saved
 * provider or model is a `400` problem, because it is the request that is wrong, not the configuration.
 */
import { anthropicClient, ModelProviderError, openAiClient } from '@tykotech/agents';
import { assertNavigable, isToolError } from '@tykotech/mcp';
import type { SandboxClient } from '@tykotech/sandbox';
import * as z from 'zod';
import { modelGrantProven } from './expansion.ts';
import { MemoryError, probeEmbedding } from './memory.ts';
import type { ModelProvidersConfig } from './model_providers.ts';
import { HttpProblem } from './problem.ts';

/** The body cap: a check names at most a provider, a model and a URL. */
export const DIAGNOSTIC_CHECK_BODY_BYTES = 8192;

/** How long a model check may take end to end: a one-word reply, so far less than a task's call. */
const MODEL_CHECK_TIMEOUT_MS = 30_000;

/** The reply's length kept for the tab: enough to see the model answered, never a transcript. */
const REPLY_CHARS = 160;

const CheckSchema = z.discriminatedUnion('check', [
	z.object({ check: z.literal('model'), provider: z.string().min(1).max(64), model: z.string().min(1).max(256) })
		.strict(),
	z.object({ check: z.literal('url'), url: z.string().min(1).max(4096) }).strict(),
	z.object({ check: z.literal('sandbox') }).strict(),
]);

/** One check's answer. `details` are scalars only, so the tab can show them as facts without interpreting them. */
export interface DiagnosticCheckResult {
	readonly check: 'model' | 'url' | 'sandbox';
	readonly ok: boolean;
	readonly summary: string;
	readonly latency_ms: number;
	readonly details: Readonly<Record<string, string | number | boolean | null>>;
}

/** What the checks read: the providers in force, the browser allowlist and its scope, and the sandbox client. */
export interface DiagnosticCheckDeps {
	readonly providers: () => ModelProvidersConfig | null;
	readonly allowedDomains: readonly string[];
	readonly allowedDomainsScope: string;
	readonly sandbox?: SandboxClient;
	/** Tests: the provider calls' fetch. */
	readonly fetch?: typeof fetch;
}

/** Validates `body` and runs the one check it names. */
export async function runDiagnosticCheck(body: unknown, deps: DiagnosticCheckDeps): Promise<DiagnosticCheckResult> {
	const parsed = CheckSchema.safeParse(body);
	if (!parsed.success) {
		throw new HttpProblem(
			'invalid-request',
			'the body must be {check: model, provider, model}, {check: url, url} or {check: sandbox}',
		);
	}
	const input = parsed.data;
	if (input.check === 'url') return urlCheck(input.url, deps);
	if (input.check === 'sandbox') return await sandboxCheck(deps.sandbox);
	return await modelCheck(input.provider, input.model, deps);
}

/** The milliseconds since `start`, whole. */
function since(start: number): number {
	return Math.round(performance.now() - start);
}

function urlCheck(raw: string, deps: DiagnosticCheckDeps): DiagnosticCheckResult {
	const start = performance.now();
	const reach = deps.allowedDomains.length === 0 ? 'any site' : `${deps.allowedDomains.length} allowed domains`;
	try {
		const url = assertNavigable(raw, deps.allowedDomains);
		return {
			check: 'url',
			ok: true,
			summary: `The browser may open ${url.hostname}.`,
			latency_ms: since(start),
			details: {
				host: url.hostname,
				scheme: url.protocol.slice(0, -1),
				allowlist: reach,
				scope: deps.allowedDomainsScope,
			},
		};
	} catch (cause) {
		if (!isToolError(cause)) throw cause;
		return {
			check: 'url',
			ok: false,
			summary: cause.message,
			latency_ms: since(start),
			details: { code: cause.code, allowlist: reach, scope: deps.allowedDomainsScope },
		};
	}
}

async function sandboxCheck(sandbox: SandboxClient | undefined): Promise<DiagnosticCheckResult> {
	if (sandbox === undefined) {
		return {
			check: 'sandbox',
			ok: false,
			summary: 'No coding sandbox is configured: set TTK_SANDBOX_URL and its bearer.',
			latency_ms: 0,
			details: { configured: false },
		};
	}
	const start = performance.now();
	const ready = await sandbox.ready();
	return {
		check: 'sandbox',
		ok: ready,
		summary: ready
			? 'The coding sandbox answered its health check.'
			: 'The coding sandbox did not answer its health check.',
		latency_ms: since(start),
		details: { configured: true, backend: sandbox.backend ?? null, clone: sandbox.clone ?? null },
	};
}

async function modelCheck(
	providerId: string,
	model: string,
	deps: DiagnosticCheckDeps,
): Promise<DiagnosticCheckResult> {
	// Only a saved provider, by id: the check never takes a URL or a key, so it dials nothing the store does not.
	const settings = deps.providers()?.providers.find((entry) => entry.id === providerId);
	if (settings === undefined) throw new HttpProblem('invalid-request', 'provider: not a saved provider');
	const embedding = settings.embeddingModels.includes(model);
	if (!embedding && !settings.models.includes(model)) {
		throw new HttpProblem('invalid-request', 'model: not one of the provider’s models');
	}
	const role = embedding ? 'embedding' : 'chat';
	if (modelGrantProven([settings]).get(settings.id) !== true) {
		return {
			check: 'model',
			ok: false,
			summary: 'This process has no outbound net grant for the provider host.',
			latency_ms: 0,
			details: { role, provider: settings.id, model },
		};
	}
	const start = performance.now();
	const signal = AbortSignal.timeout(MODEL_CHECK_TIMEOUT_MS);
	try {
		if (embedding) {
			const { dims } = await probeEmbedding(
				settings,
				model,
				signal,
				deps.fetch === undefined ? {} : { fetch: deps.fetch },
			);
			return {
				check: 'model',
				ok: true,
				summary: `${model} returned a ${dims}-dimension embedding.`,
				latency_ms: since(start),
				details: { role, provider: settings.id, model, dims },
			};
		}
		const options = { settings, ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }) };
		const client = settings.kind === 'anthropic' ? anthropicClient(options) : openAiClient(options);
		const turn = await client.complete({
			model,
			messages: [{ role: 'user', text: 'Reply with the single word: pong' }],
			tools: [],
			maxOutputTokens: 256,
		}, signal);
		// The client's redactor strips its own key from anything the model echoed.
		const reply = (client.redact?.(turn.text) ?? turn.text).trim().slice(0, REPLY_CHARS);
		return {
			check: 'model',
			ok: true,
			summary: reply === '' ? `${model} answered (stop: ${turn.stop}) with no text.` : `${model} answered.`,
			latency_ms: since(start),
			details: {
				role,
				provider: settings.id,
				model,
				reply,
				stop: turn.stop,
				input_tokens: turn.usage.input,
				output_tokens: turn.usage.output,
			},
		};
	} catch (cause) {
		const summary = cause instanceof ModelProviderError || cause instanceof MemoryError
			? cause.message
			: cause instanceof DOMException && cause.name === 'TimeoutError'
			? 'the provider did not answer in time'
			: undefined;
		if (summary === undefined) throw cause;
		return {
			check: 'model',
			ok: false,
			summary,
			latency_ms: since(start),
			details: { role, provider: settings.id, model },
		};
	}
}
