/// <reference lib="deno.ns" />
/**
 * D-152, D-154: the pure parts of System › Agents — the provider list as the PUT takes it (every provider, every kept
 * key `keep`, never a key value), the edits made to it, the host a kept key is bound to, and the editor's readings of
 * models and headers.
 */
import { assert, assertEquals, assertThrows } from '@std/assert';
import type { ManagedAgent, ManagedProvider, ModelProvidersConfig } from './api.ts';
import {
	choicesOf,
	embeddingOf,
	idOf,
	inputOf,
	keyWords,
	modelsOf,
	modelWords,
	monogram,
	netHostOf,
	parseHeaders,
	parseModels,
	protocolsOn,
	storeOf,
	withListed,
	withoutProvider,
	withProvider,
} from './system_agents.ts';

const BASE: Omit<ManagedProvider, 'id' | 'label' | 'origin' | 'key' | 'models' | 'default_model'> = {
	kind: 'openai',
	base_url: 'https://openrouter.ai/api/v1',
	headers: {},
	allow_http: false,
	max_tokens_param: 'max_tokens',
	max_steps: 24,
	max_output_tokens: 4096,
	token_budget: 400000,
	host: 'openrouter.ai:443',
	reachable: true,
};

const FILE_PROVIDER: ManagedProvider = {
	...BASE,
	id: 'local',
	label: 'Local Ollama',
	base_url: 'http://127.0.0.1:11434/v1',
	models: ['llama3.2', 'qwen2.5-coder'],
	default_model: 'llama3.2',
	origin: 'seed',
	key: { source: 'none' },
};
const ADDED: ManagedProvider = {
	...BASE,
	id: 'openrouter',
	label: 'OpenRouter',
	models: ['a', 'b'],
	default_model: 'b',
	origin: 'admin',
	key: { source: 'stored' },
};

const CONFIG: ModelProvidersConfig = {
	seed: { file: '/run/secrets/ttk_model_providers', seeded_at: '2026-10-07T00:00:00.000Z' },
	store: { available: true, database: '/data/ttk.db', vault: 'unlocked' },
	default: 'local',
	providers: [FILE_PROVIDER, ADDED],
};

Deno.test('system agents (D-154): the list holds every provider, keys kept, the default in force', () => {
	const store = storeOf(CONFIG);
	assertEquals(store.providers.map((provider) => provider.id), ['local', 'openrouter'], 'seeded ones included');
	assertEquals(store.providers.map((provider) => provider.key), [{ mode: 'keep' }, { mode: 'keep' }]);
	assertEquals(store.default, 'local');
	// Nothing in the body could carry a key value unless one was typed.
	assertEquals(JSON.stringify(store).includes('"value"'), false);
});

Deno.test('system agents (D-154): adding, replacing and removing a provider', () => {
	const store = storeOf(CONFIG);
	const added = withProvider(store, { ...inputOf(ADDED), id: 'openai', key: { mode: 'set', value: 'sk-test' } });
	assertEquals(added.providers.map((provider) => provider.id), ['local', 'openrouter', 'openai']);
	const replaced = withProvider(added, { ...inputOf(ADDED), label: 'OR' });
	assertEquals(replaced.providers.map((provider) => provider.label), ['Local Ollama', 'OR', 'OpenRouter']);
	const chosen = { ...replaced, default: 'openrouter' };
	assertEquals(withoutProvider(chosen, 'openrouter').default, null, 'a removed default is cleared');
	assertEquals(withoutProvider(chosen, 'openrouter').providers.map((provider) => provider.id), ['local', 'openai']);
	assertEquals(withoutProvider(chosen, 'local').default, 'openrouter', 'another default stands');
});

Deno.test('system agents (D-152): the host a kept key is bound to is scheme-defaulted host:port', () => {
	assertEquals(netHostOf('https://openrouter.ai/api/v1'), 'openrouter.ai:443');
	assertEquals(netHostOf('http://127.0.0.1:11434/v1'), '127.0.0.1:11434');
	assertEquals(netHostOf('http://example.test/v1'), 'example.test:80');
	assertEquals(netHostOf('not a url'), '');
});

Deno.test('system agents (D-152): models one per line or comma, headers name: value per line', () => {
	assertEquals(parseModels(' gpt-4.1 \n\ngpt-4.1, o3\n'), ['gpt-4.1', 'o3']);
	assertEquals(parseHeaders('OpenAI-Organization: org-1\n\nx-title:  Tyko '), {
		'openai-organization': 'org-1',
		'x-title': 'Tyko',
	});
	assertThrows(() => parseHeaders('no colon here'), Error, 'line 1');
});

Deno.test('system agents (D-154): a key is told by its source, never its value; a card by its initials', () => {
	assertEquals(keyWords({ source: 'file' }), 'Key in the providers file');
	assertEquals(keyWords({ source: 'inline' }), 'Key in the providers file');
	assertEquals(keyWords({ source: 'stored' }), 'Key encrypted in the database');
	assertEquals(keyWords({ source: 'none' }), 'No key');
	assertEquals(monogram('Local Ollama'), 'LO');
	assertEquals(monogram('openrouter'), 'OP');
	assertEquals(monogram(''), '?');
});

Deno.test('system agents (D-158): an agent row reads its default model and the protocols it is on', () => {
	const setting = { model: null, a2a: true, a2ui: true, memory: true };
	const fallback = { default_model: { provider: 'local', model: 'm1' } };
	assertEquals(modelWords(setting, fallback), 'Default · local · m1');
	assertEquals(modelWords(setting, { default_model: null }), 'Providers’ default (none set)');
	assertEquals(modelWords({ ...setting, model: { provider: 'vllm', model: 'qwen' } }, fallback), 'vllm · qwen');
	const agent = (over: Partial<ManagedAgent>): ManagedAgent => ({
		id: 'builtin',
		name: 'Built-in model agent',
		description: '',
		kind: 'builtin',
		available: true,
		applies: { model: true, a2a: true, a2ui: true, memory: true },
		settings: setting,
		...over,
	});
	assertEquals(protocolsOn(agent({})), ['A2A', 'A2UI']);
	// A switch that does not apply is never shown as on, whatever it holds.
	assertEquals(protocolsOn(agent({ applies: { model: true, a2a: true, a2ui: false, memory: true } })), ['A2A']);
	assertEquals(protocolsOn(agent({ kind: 'peer', settings: null })), ['A2A']);
});

Deno.test('system agents (run system-ux-fixes): one Name field — the id is derived from it, unique and valid', () => {
	const none = new Set<string>();
	assertEquals(idOf('OpenRouter', none), 'openrouter');
	assertEquals(idOf('Local Ollama', none), 'local-ollama');
	assertEquals(idOf('Crème  brûlée / v2', none), 'creme-brulee-v2');
	// A letter first (ID_PATTERN), a fallback for a name with no letters, and a suffix on a collision.
	assertEquals(idOf('42 Labs', none), 'labs');
	assertEquals(idOf('***', none), 'provider');
	assertEquals(idOf('OpenRouter', new Set(['openrouter', 'openrouter-2'])), 'openrouter-3');
	const long = idOf('A very long provider name that runs past the limit', new Set(['a-very-long-provider-name-th']));
	assert(/^[a-z][a-z0-9_-]{0,31}$/.test(long), long);
	assertEquals(long, 'a-very-long-provider-name-th-2');
});

Deno.test('system agents (run system-ux-fixes): the model chips — roles, the default, and what the PUT carries', () => {
	const provider = {
		models: ['gpt-4o', 'openai/text-embedding-3-large', 'TykoTech/qwen3-vl-embedding-8b'],
		embedding_models: ['openai/text-embedding-3-large', 'TykoTech/qwen3-vl-embedding-8b'],
	};
	const saved = choicesOf(provider);
	assertEquals(saved.map((choice) => [choice.name, choice.chosen, choice.embedding]), [
		['gpt-4o', true, false],
		['openai/text-embedding-3-large', true, true],
		['TykoTech/qwen3-vl-embedding-8b', true, true],
	]);
	// An older gateway sends no roles: the name rule stands in.
	assertEquals([...embeddingOf({ models: provider.models })], provider.embedding_models);
	// A load appends what the list lacks, unchosen; a known name keeps its state.
	const loaded = withListed(
		saved,
		['gpt-4o', 'gpt-4o-mini', 'nomic-embed-text', 'odd-embedder'],
		new Set(['odd-embedder']),
	);
	assertEquals(loaded.slice(3).map((choice) => [choice.name, choice.chosen, choice.embedding]), [
		['gpt-4o-mini', false, false],
		['nomic-embed-text', false, true],
		['odd-embedder', false, true],
	]);
	assertEquals(modelsOf(loaded, 'gpt-4o'), {
		models: provider.models,
		embedding_models: provider.embedding_models,
		default_model: 'gpt-4o',
	});
	// The default follows the chosen chat models: never an embedding model, the first chat model when unset or gone.
	const mini = loaded.map((choice) => choice.name === 'gpt-4o-mini' ? { ...choice, chosen: true } : choice);
	assertEquals(modelsOf(mini, 'gpt-4o-mini').default_model, 'gpt-4o-mini');
	assertEquals(modelsOf(mini, 'openai/text-embedding-3-large').default_model, 'gpt-4o');
	const embeddingOnly = loaded.map((choice) => choice.name === 'gpt-4o' ? { ...choice, chosen: false } : choice);
	assertEquals(modelsOf(embeddingOnly, 'gpt-4o'), {
		models: provider.embedding_models,
		embedding_models: provider.embedding_models,
	});
});

Deno.test('system agents (run system-ux-fixes): a PUT keeps each model role and omits an empty default', () => {
	const embeddingOnly: ManagedProvider = {
		...FILE_PROVIDER,
		models: ['nomic-embed-text'],
		embedding_models: ['nomic-embed-text'],
		default_model: '',
	};
	const input = inputOf(embeddingOnly);
	assertEquals(input.embedding_models, ['nomic-embed-text']);
	assertEquals('default_model' in input, false);
	// From an older gateway (no roles), the PUT leaves them to the gateway's name rule.
	assertEquals('embedding_models' in inputOf(FILE_PROVIDER), false);
});
