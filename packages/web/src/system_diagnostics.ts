/**
 * System › Diagnostics (`#/system/diagnostics`): live checks an administrator runs to test the configuration, each
 * a card with its inputs, a Run button and its last result — whether it passed, one line on why, how long it took,
 * and a few facts. It replaces the Raw modal's diagnostics document, which showed values but tested nothing.
 *
 * - **MCP endpoint** — from this page, as a client would: a `ping` and a fresh `tools/list` over `POST /mcp`.
 * - **Model provider** — one tiny call to a saved provider's model, by the gateway: a one-word chat reply, or one
 *   embedding for an embedding model (the models agent memory can use).
 * - **Browser reach** — whether `browser_navigate` would open a URL under `TTK_ALLOWED_DOMAINS`; nothing is dialled.
 * - **Coding sandbox** — the sandbox service's health check, by the gateway.
 *
 * The last three are `POST /api/v1/system/diagnostics/checks` (admin). Nothing runs until a Run is pressed.
 */
import { api, type DiagnosticCheckInput, type DiagnosticCheckResult, type ModelProvidersConfig } from './api.ts';
import { el, on } from './dom.ts';
import { mcp, rpc } from './mcp.ts';
import { SYSTEM_GLYPHS as G } from './system_facts.ts';
import { busy, button, dot, messageOf, panel, tag } from './ui.ts';

/** What a card shows of a check: the gateway's answer without its `check` name, or the page's own MCP check. */
type CheckOutcome = Omit<DiagnosticCheckResult, 'check'>;

/** One check as a card: its title, what it tests, its inputs, and how to run it. */
interface CheckCard {
	readonly node: HTMLElement;
	/** Runs the check (also from Run all); resolves once its result is shown. */
	run(): Promise<void>;
}

/** The result area of a card: empty until the first run, then the last result. */
function resultArea(): { node: HTMLElement; show(result: CheckOutcome): void; fail(text: string): void } {
	const node = el('div', { class: 'sys-check-result', role: 'status', 'aria-live': 'polite' }, [
		el('span', { class: 'sys-check-idle', text: 'Not run yet.' }),
	]);
	return {
		node,
		show(result) {
			const facts = Object.entries(result.details).filter(([, value]) => value !== null && value !== '');
			node.replaceChildren(
				el('div', { class: `sys-check-line ${result.ok ? 'ok' : 'warn'}` }, [
					dot(result.ok ? 'live' : 'warn', result.ok ? 'Passed' : 'Failed'),
					el('span', { class: 'sys-check-verdict', text: result.ok ? 'Passed' : 'Failed' }),
					el('span', { class: 'sys-check-summary', text: result.summary }),
					el('span', { class: 'sys-check-latency mono', text: `${result.latency_ms} ms` }),
				]),
				...(facts.length === 0 ? [] : [
					el(
						'div',
						{ class: 'sys-check-facts' },
						facts.map(([key, value]) => tag(`${key.replaceAll('_', ' ')}: ${String(value)}`)),
					),
				]),
			);
		},
		fail(text) {
			node.replaceChildren(
				el('div', { class: 'sys-check-line warn' }, [
					dot('warn', 'Could not run'),
					el('span', { class: 'sys-check-verdict', text: 'Could not run' }),
					el('span', { class: 'sys-check-summary', text }),
				]),
			);
		},
	};
}

/** A card shell: title, description, the inputs, a Run button and the result area. */
function card(
	id: string,
	title: string,
	about: string,
	inputs: HTMLElement[],
	check: () => Promise<CheckOutcome>,
): CheckCard {
	const result = resultArea();
	// Worded, no glyph: a Run per card would repeat one (FXD-N1).
	const runButton = button({ label: 'Run', small: true });
	const run = (): Promise<void> =>
		busy(runButton, async () => {
			try {
				result.show(await check());
			} catch (cause) {
				result.fail(messageOf(cause));
			}
		});
	on(runButton, 'click', () => void run());
	const node = el('section', { class: 'sys-check', 'data-check': id, 'aria-labelledby': `sys-check-${id}` }, [
		el('h3', { id: `sys-check-${id}`, class: 'sys-check-title', text: title }),
		el('p', { class: 'sys-check-about', text: about }),
		el('div', { class: 'sys-check-inputs' }, [...inputs, runButton]),
		result.node,
	]);
	return { node, run };
}

/** The milliseconds since `start`, whole. */
function since(start: number): number {
	return Math.round(performance.now() - start);
}

/** The MCP endpoint check, from this page: `ping`, then a fresh tool list with this sign-in's credential. */
function mcpCard(): CheckCard {
	return card(
		'mcp',
		'MCP endpoint',
		'Calls /mcp from this page as a client would: a ping, then a fresh tools/list with your credential.',
		[],
		async (): Promise<CheckOutcome> => {
			const start = performance.now();
			try {
				await rpc('ping');
				const tools = await mcp.tools(true);
				return {
					ok: true,
					summary: `/mcp answered and served ${tools.length} tools.`,
					latency_ms: since(start),
					details: { tools: tools.length, transport: 'streamable-http' },
				};
			} catch (cause) {
				return { ok: false, summary: messageOf(cause), latency_ms: since(start), details: {} };
			}
		},
	);
}

/** The model check: a saved provider's chat or embedding model, chosen from one list. */
function modelCard(providers: ModelProvidersConfig | null): CheckCard {
	const picker = el('select', { class: 'pv-input sys-check-select', 'aria-label': 'Model to test' });
	for (const provider of providers?.providers ?? []) {
		const embedding = new Set(provider.embedding_models ?? []);
		const group = el('optgroup', { label: provider.label });
		for (const model of provider.models) {
			const role = embedding.has(model) ? ' (embedding)' : model === provider.default_model ? ' (default)' : '';
			group.append(el('option', { value: `${provider.id}\u0000${model}`, text: `${model}${role}` }));
		}
		picker.append(group);
	}
	const fallback = providers?.providers.find((provider) => provider.id === providers.default) ??
		providers?.providers[0];
	if (fallback !== undefined) picker.value = `${fallback.id}\u0000${fallback.default_model}`;
	// An embedding-only provider has no default model: the first model stands in, so Run always has one.
	if (picker.selectedIndex < 0 && picker.options.length > 0) picker.selectedIndex = 0;
	const empty = (providers?.providers.length ?? 0) === 0;
	picker.disabled = empty;
	return card(
		'model',
		'Model provider',
		empty
			? 'No model provider is saved: add one in System › Agents.'
			: 'One tiny call to the chosen model through the gateway: a one-word reply, or one embedding.',
		[picker],
		() => {
			const [provider = '', model = ''] = picker.value.split('\u0000');
			if (provider === '') return Promise.reject(new Error('Choose a model first'));
			return api.diagnosticCheck({ check: 'model', provider, model });
		},
	);
}

/** The browser-reach check: a URL judged by the allowlist, never opened. */
function urlCard(): CheckCard {
	const url = el('input', {
		type: 'url',
		class: 'pv-input mono sys-check-url',
		placeholder: 'https://example.com/page',
		'aria-label': 'URL to judge',
		autocomplete: 'off',
		spellcheck: 'false',
	});
	url.value = 'https://example.com/';
	const check = card(
		'url',
		'Browser reach',
		'Whether browser_navigate may open this URL under TTK_ALLOWED_DOMAINS. Nothing is requested.',
		[url],
		() => api.diagnosticCheck({ check: 'url', url: url.value.trim() } satisfies DiagnosticCheckInput),
	);
	on(url, 'keydown', (event) => {
		if (event.key === 'Enter') void check.run();
	});
	return check;
}

/** The sandbox check: the service's health, through the gateway's client. */
function sandboxCard(): CheckCard {
	return card(
		'sandbox',
		'Coding sandbox',
		'Asks the sandbox service for its health (TTK_SANDBOX_URL), as the gateway does before a workspace call.',
		[],
		() => api.diagnosticCheck({ check: 'sandbox' }),
	);
}

/**
 * The tab's content: one panel of checks with Run all in its head. The providers are read once, for the model list;
 * a failed read leaves the model card saying so, and the other checks still run.
 */
export function diagnosticsTab(): { node: HTMLElement; load(): Promise<void> } {
	const grid = el('div', { class: 'sys-checks' });
	const runAll = button({ label: 'Run all', variant: 'primary', small: true });
	let cards: CheckCard[] = [];
	on(runAll, 'click', () => {
		void busy(runAll, async () => {
			await Promise.all(cards.map((entry) => entry.run()));
		});
	});
	const node = el('div', { class: 'sys-diagnostics' }, [
		panel('Live checks', G.checks, [
			el('p', {
				class: 'sys-checks-intro',
				text: 'Test the configuration as it runs now. Each check runs only when you press Run; the model check ' +
					'spends a few tokens on the provider.',
			}),
			grid,
		], [runAll]),
	]);
	async function load(): Promise<void> {
		const providers = await api.modelProviders().catch(() => null);
		cards = [mcpCard(), modelCard(providers), urlCard(), sandboxCard()];
		grid.replaceChildren(...cards.map((entry) => entry.node));
	}
	return { node, load };
}
