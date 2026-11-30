/**
 * System › Agents (`#/system/agents`, D-152, D-154): where the agent side of the gateway is configured.
 *
 * - **Model providers** — one list, held in the gateway's database. The operator's providers file
 *   (`TTK_MODEL_PROVIDERS_FILE`) seeds it once and is never written; from then on every provider — seeded or added
 *   here — is edited here, replaced as a whole by `PUT /api/v1/system/model-providers` and applied without a restart.
 *   A key typed here is sent once and sealed (AES-256-GCM) in the database; the page never receives it back. Without a
 *   data directory the file is used as is and the panel says why nothing can change; without `TTK_DB_KEY_FILE` no key
 *   can be stored.
 * - **Agents** (D-158) — every agent the gateway runs or routes to (the built-in model agent, SlopLord and the A2A
 *   peers), each with its default model, its protocols (A2A, A2UI) and its memory switch, held in
 *   the database and applied to the next task. The Agents screen's side panel shows this same tab.
 * - **A2A** — the public agent card and the two bindings, with the card's skills (what the gateway advertises).
 * - **Agent runtime** — the built-in agent, the peers and the A2UI actions, read from the card and the
 *   agent routes; their settings are environment variables, which the Configuration tab lists.
 *
 * The tab reads its routes once per visit and after every save; the diagnostics poll of the screen is untouched.
 */
import {
	type AgentCard,
	type AgentsConfig,
	type AgentSetting,
	api,
	isForbidden,
	type ManagedAgent,
	type ManagedProvider,
	type MemoryConfig,
	type ModelProvidersConfig,
	type ModelProvidersStoreInput,
	type ModelsProbeInput,
	type ProviderInput,
	type ProviderKeyInput,
} from './api.ts';
import { looksLikeEmbeddingModel } from '@tykotech/wire';
import { el, on } from './dom.ts';
import { invoke, mcp } from './mcp.ts';
import { SYSTEM_GLYPHS as G } from './system_facts.ts';
import {
	busy,
	button,
	confirmButton,
	copyButton,
	dot,
	iconButton,
	messageOf,
	openModal,
	panel,
	segmented,
	skeleton,
	tag,
	tip,
	toast,
} from './ui.ts';

type Navigate = (route: string) => void;

// --- pure ----------------------------------------------------------------------------------------------------------

/** A provider as the PUT body takes it, its key as given (`keep` by default). */
export function inputOf(provider: ManagedProvider, key: ProviderKeyInput = { mode: 'keep' }): ProviderInput {
	return {
		id: provider.id,
		kind: provider.kind,
		label: provider.label,
		base_url: provider.base_url,
		models: [...provider.models],
		// Sent as the gateway resolved it, so a PUT keeps each model's role; absent from an older gateway, it is guessed.
		...(provider.embedding_models === undefined ? {} : { embedding_models: [...provider.embedding_models] }),
		// An embedding-only provider has no default chat model, and an empty one would be refused.
		...(provider.default_model === '' ? {} : { default_model: provider.default_model }),
		...(Object.keys(provider.headers).length === 0 ? {} : { headers: { ...provider.headers } }),
		allow_http: provider.allow_http,
		max_tokens_param: provider.max_tokens_param,
		max_steps: provider.max_steps,
		max_output_tokens: provider.max_output_tokens,
		token_budget: provider.token_budget,
		key,
	};
}

/** The provider list as it stands, as the PUT takes it: every provider, each key kept, the default in force. */
export function storeOf(config: ModelProvidersConfig): ModelProvidersStoreInput {
	return { default: config.default, providers: config.providers.map((provider) => inputOf(provider)) };
}

/** The list with one provider added or replaced (by id). */
export function withProvider(store: ModelProvidersStoreInput, provider: ProviderInput): ModelProvidersStoreInput {
	const at = store.providers.findIndex((entry) => entry.id === provider.id);
	const providers = at < 0
		? [...store.providers, provider]
		: store.providers.map((entry, index) => index === at ? provider : entry);
	return { ...store, providers };
}

/** The list without a provider; a default that named it is cleared (a sole remaining provider becomes it). */
export function withoutProvider(store: ModelProvidersStoreInput, id: string): ModelProvidersStoreInput {
	return {
		...store,
		default: store.default === id ? null : store.default,
		providers: store.providers.filter((entry) => entry.id !== id),
	};
}

/** The host:port a base URL dials, scheme-defaulted, or `''` when it does not parse. */
export function netHostOf(baseUrl: string): string {
	const url = URL.parse(baseUrl);
	if (url === null) return '';
	const port = url.port !== '' ? url.port : url.protocol === 'http:' ? '80' : '443';
	return `${url.hostname}:${port}`;
}

/** `name: value` per line → a header map; blank lines are skipped; a line without a colon is an error. */
export function parseHeaders(text: string): Record<string, string> {
	const headers: Record<string, string> = {};
	text.split(/\r?\n/).forEach((line, index) => {
		const trimmed = line.trim();
		if (trimmed === '') return;
		const colon = trimmed.indexOf(':');
		if (colon <= 0) throw new Error(`Header line ${index + 1} needs the form name: value`);
		headers[trimmed.slice(0, colon).trim().toLowerCase()] = trimmed.slice(colon + 1).trim();
	});
	return headers;
}

/** One model name per line (or comma), trimmed, duplicates dropped, order kept. */
export function parseModels(text: string): string[] {
	return [...new Set(text.split(/[\n,]/).map((model) => model.trim()).filter(Boolean))];
}

/**
 * A provider id from its name: lower-case ASCII, `-` between words, a letter first, at most 32 characters
 * (`ID_PATTERN`), made unique among `taken` by a numeric suffix. The name is the label; the id is derived from it.
 */
export function idOf(name: string, taken: ReadonlySet<string>): string {
	const words = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-').replace(/-{2,}/g, '-').replace(/^[^a-z]+/, '');
	// 28 leaves room for a `-NN` suffix inside the 32 the id allows.
	const base = words.slice(0, 28).replace(/[-_]+$/, '') || 'provider';
	let candidate = base;
	for (let n = 2; taken.has(candidate); n++) candidate = `${base}-${n}`;
	return candidate;
}

/** One model in the editor's list: whether the provider is saved with it, and whether it embeds rather than chats. */
export interface ModelChoice {
	readonly name: string;
	readonly chosen: boolean;
	readonly embedding: boolean;
}

/** A saved provider's models as editor choices, all chosen, each with the role the gateway resolved (or guessed). */
export function choicesOf(provider: Pick<ManagedProvider, 'models' | 'embedding_models'>): ModelChoice[] {
	const embedding = embeddingOf(provider);
	return provider.models.map((name) => ({ name, chosen: true, embedding: embedding.has(name) }));
}

/** `choices` with every listed name it lacks appended, unchosen, its role from the gateway's guess or the name rule. */
export function withListed(
	choices: readonly ModelChoice[],
	listed: readonly string[],
	embedding: ReadonlySet<string>,
): ModelChoice[] {
	const known = new Set(choices.map((choice) => choice.name));
	return [
		...choices,
		...listed.filter((name) => !known.has(name)).map((name) => ({
			name,
			chosen: false,
			embedding: embedding.has(name) || looksLikeEmbeddingModel(name),
		})),
	];
}

/**
 * The chosen models as the PUT takes them: every one, which of them embed, and the default — `preferred` while it is a
 * chosen chat model, else the first chosen chat model, else none (an embedding-only provider has no default).
 */
export function modelsOf(
	choices: readonly ModelChoice[],
	preferred: string,
): Pick<ProviderInput, 'models' | 'embedding_models' | 'default_model'> {
	const chosen = choices.filter((choice) => choice.chosen);
	const chat = chosen.filter((choice) => !choice.embedding).map((choice) => choice.name);
	const defaultModel = chat.includes(preferred) ? preferred : chat[0];
	return {
		models: chosen.map((choice) => choice.name),
		embedding_models: chosen.filter((choice) => choice.embedding).map((choice) => choice.name),
		...(defaultModel === undefined ? {} : { default_model: defaultModel }),
	};
}

/** The embedding models of a provider, as the gateway resolved them (guessed by name from an older gateway). */
export function embeddingOf(provider: Pick<ManagedProvider, 'models' | 'embedding_models'>): Set<string> {
	return new Set(provider.embedding_models ?? provider.models.filter(looksLikeEmbeddingModel));
}

/** Up to two initials of a provider's label, for its card's mark. */
export function monogram(label: string): string {
	const words = label.split(/[\s._/-]+/).filter(Boolean);
	const letters = words.length > 1 ? `${words[0]![0]}${words[1]![0]}` : (words[0] ?? '?').slice(0, 2);
	return letters.toUpperCase();
}

/** How a provider's key reads in a list — never the key itself. */
export function keyWords(key: ManagedProvider['key']): string {
	if (key.source === 'stored') return 'Key encrypted in the database';
	if (key.source === 'file' || key.source === 'inline') return 'Key in the providers file';
	return 'No key';
}

// --- form pieces ---------------------------------------------------------------------------------------------------

/**
 * A panel's empty or failed state: a title and a visible hint under it. Not the shared empty state of `ui.ts`: its
 * illustration would be a glyph this tab draws once per panel, and the tab repeats no glyph (FXD-N1).
 */
function panelNote(title: string, hint: string): HTMLElement {
	return el('div', { class: 'pv-empty' }, [
		el('span', { class: 'pv-empty-title', text: title }),
		el('span', { class: 'pv-empty-hint', text: hint }),
	]);
}

/** A labelled field: the label, the control, and an optional hint under it. */
function field(id: string, label: string, control: HTMLElement, hint?: string, wide = false): HTMLElement {
	return el('div', { class: `pv-field${wide ? ' wide' : ''}` }, [
		el('label', { class: 'pv-label', for: id, text: label }),
		control,
		...(hint === undefined ? [] : [el('span', { class: 'pv-hint', text: hint })]),
	]);
}

function input(id: string, value: string, placeholder = '', type = 'text'): HTMLInputElement {
	const node = el('input', { id, type, class: 'pv-input', placeholder, autocomplete: 'off', spellcheck: 'false' });
	node.value = value;
	return node;
}

function select(id: string, options: ReadonlyArray<readonly [string, string]>, value: string): HTMLSelectElement {
	const node = el(
		'select',
		{ id, class: 'pv-input' },
		options.map(([v, label]) => el('option', { value: v, text: label })),
	);
	node.value = value;
	return node;
}

/** A refusal shown in the dialog that caused it, in the server's words. */
function failureLine(): { node: HTMLElement; show(text: string): void; hide(): void } {
	const node = el('p', { class: 'pv-error', role: 'alert', hidden: true });
	return {
		node,
		show(text: string) {
			node.textContent = text;
			node.hidden = false;
		},
		hide() {
			node.hidden = true;
		},
	};
}

// --- the provider editor -------------------------------------------------------------------------------------------

/** What the editor needs of the tab: the providers as the server holds them, and the two writes it makes. */
interface EditorStore {
	/** The providers in force now (after any save the editor made). */
	current(): ModelProvidersConfig;
	/** Saves the list with `provider` added or replaced, says `words`, and resolves once the server holds it. */
	save(provider: ProviderInput, words: string): Promise<void>;
	/** Removes a provider: the new one the editor saved to list its models, when the editor is then abandoned. */
	discard(id: string, words: string): Promise<void>;
}

/**
 * Saved with a new provider that has no model yet, so it can be saved to list its models (the gateway asks at least one
 * of a saved provider); the editor's final save, or its discard, replaces it.
 */
const PENDING_MODEL = 'choose-a-model';

/** The list beyond which the model chips get a filter. */
const FILTER_FROM = 12;

/**
 * The provider editor: presets (for a new one), the name (the label; the id is derived from it once and then fixed),
 * the endpoint, the key, the models, and the advanced limits. The key is typed into a password field and sent once
 * (`set`, sealed in the database), kept as sealed (`keep`), or none; without a vault key only `keep` and `none` are
 * offered.
 *
 * The models are chosen, not typed: Load models asks the gateway what the provider lists (the key never reaches the
 * page) and shows each as a chip — pressed to keep it, with its role (chat or embedding, guessed by name and switchable)
 * and, among the chat models, the default. The gateway lists models only from a saved provider's host (the egress
 * rule), so a new provider at a new host is saved first and, if the editor is then closed without saving, removed
 * again. A model can still be added by name. A refusal stays in the dialog, under the form.
 */
function openEditor(store: EditorStore, existing: ManagedProvider | null): void {
	const isNew = existing === null;
	const opened = store.current();
	const sealable = opened.store.vault === 'unlocked';
	const taken = new Set(opened.providers.map((provider) => provider.id));
	/** The id once it can no longer change: an existing provider's, or a new one's after its first save. */
	let fixedId: string | null = existing?.id ?? null;
	/** A new provider the editor saved so its models could be listed, and not yet saved by the operator. */
	let pendingSave = false;

	// --- name (label and id), kind, endpoint
	const name = input('pv-name', existing?.label ?? '', 'OpenRouter');
	const idNote = el('span', { class: 'pv-hint pv-id-note' });
	const idNow = (): string => fixedId ?? idOf(name.value, taken);
	const paintId = (): void => {
		idNote.replaceChildren(
			el('span', { text: fixedId === null ? 'Saved as ' : 'Id ' }),
			el('code', { class: 'mono', text: idNow() }),
			el('span', { text: fixedId === null ? ': how tasks and agents name it.' : ', fixed once saved.' }),
		);
	};
	on(name, 'input', paintId);
	paintId();
	const kind = select(
		'pv-kind',
		[['openai', 'OpenAI-compatible'], ['anthropic', 'Anthropic']],
		existing?.kind ?? 'openai',
	);
	const baseUrl = input('pv-base-url', existing?.base_url ?? '', 'https://api.openai.com/v1', 'url');

	// --- the key: typed once and sealed, kept as sealed, or none. Sealing needs the vault's key (TTK_DB_KEY_FILE).
	const hasKey = existing !== null && existing.key.source !== 'none';
	const keyModes: Array<{ id: ProviderKeyInput['mode']; label: string }> = [
		...(hasKey ? [{ id: 'keep' as const, label: 'Keep current' }] : []),
		...(sealable ? [{ id: 'set' as const, label: hasKey ? 'Replace key' : 'Enter key' }] : []),
		{ id: 'none', label: 'No key' },
	];
	let keyMode: ProviderKeyInput['mode'] = keyModes[0]!.id;
	// `new-password`: the browser must not offer the operator's own sign-in password for this field.
	const keyValue = el('input', {
		id: 'pv-key-value',
		type: 'password',
		class: 'pv-input mono',
		autocomplete: 'new-password',
		spellcheck: 'false',
		maxlength: 512,
		placeholder: 'sk-…',
	});
	const keyValueField = field(
		'pv-key-value',
		'API key',
		keyValue,
		'Sent once, encrypted in the database (AES-256-GCM) and never shown again.',
		true,
	);
	const lockedNote = sealable ? null : el('p', {
		class: 'pv-warn',
		text: 'Keys cannot be stored: TTK_DB_KEY_FILE is not set. Create one with doctor --new-db-key and restart.',
	});
	const paintKey = (): void => {
		keyValueField.hidden = keyMode !== 'set';
	};
	const hostNote = el('p', { class: 'pv-warn', hidden: true });
	/** A kept key cannot follow its provider to a new host: say so before the server does. */
	const checkHost = (): void => {
		const moved = existing !== null && keyMode === 'keep' && netHostOf(baseUrl.value) !== netHostOf(existing.base_url);
		hostNote.hidden = !moved;
		hostNote.textContent = moved ? 'The endpoint moved to a new host: enter the key again, or choose No key.' : '';
	};
	on(baseUrl, 'input', checkHost);
	const keySwitch = segmented(keyModes, keyMode, (mode) => {
		keyMode = mode as ProviderKeyInput['mode'];
		paintKey();
		checkHost();
		if (keyMode === 'set') keyValue.focus();
	});
	keySwitch.node.setAttribute('aria-label', 'Key');
	paintKey();
	const keyNow = existing === null ? null : el('span', { class: 'pv-key-now', text: keyWords(existing.key) });
	const keyOf = (): ProviderKeyInput => {
		if (keyMode === 'set') {
			const value = keyValue.value.trim();
			if (value === '') throw new Error('Enter the API key, or choose No key');
			return { mode: 'set', value };
		}
		return keyMode === 'keep' ? { mode: 'keep' } : { mode: 'none' };
	};

	// --- advanced
	const allowHttp = el('input', { id: 'pv-allow-http', type: 'checkbox', class: 'pv-check' });
	allowHttp.checked = existing?.allow_http ?? false;
	const tokensParam = select('pv-tokens-param', [
		['max_tokens', 'max_tokens'],
		['max_completion_tokens', 'max_completion_tokens'],
	], existing?.max_tokens_param ?? 'max_tokens');
	const maxSteps = input('pv-max-steps', String(existing?.max_steps ?? 24), '24', 'number');
	const maxOutput = input('pv-max-output', String(existing?.max_output_tokens ?? 4096), '4096', 'number');
	const budget = input('pv-budget', String(existing?.token_budget ?? 400000), '400000', 'number');
	const headers = el('textarea', { id: 'pv-headers', class: 'pv-input mono', rows: 2, spellcheck: 'false' });
	headers.value = Object.entries(existing?.headers ?? {}).map(([header, value]) => `${header}: ${value}`).join('\n');

	// --- the models: chips, each pressed to keep it, with its role and (for a kept chat model) the default
	let choices: ModelChoice[] = existing === null ? [] : choicesOf(existing);
	let preferred = existing?.default_model ?? '';
	const status = el('span', { class: 'pv-hint pv-models-status', role: 'status', 'aria-live': 'polite' });
	const filter = el('input', {
		type: 'search',
		class: 'pv-input pv-models-filter',
		placeholder: 'Filter models',
		'aria-label': 'Filter models',
		autocomplete: 'off',
		spellcheck: 'false',
		hidden: true,
	});
	const chips = el('div', { class: 'pv-choices', role: 'group', 'aria-labelledby': 'pv-models-label' });
	const update = (name: string, patch: Partial<Omit<ModelChoice, 'name'>>): void => {
		choices = choices.map((choice) => choice.name === name ? { ...choice, ...patch } : choice);
		paintChoices();
	};
	function chipOf(choice: ModelChoice, isDefault: boolean): HTMLElement {
		const pick = el('button', {
			type: 'button',
			class: 'pv-choice-pick mono',
			'aria-pressed': String(choice.chosen),
			text: choice.name,
		});
		on(pick, 'click', () => update(choice.name, { chosen: !choice.chosen }));
		const parts: HTMLElement[] = [pick];
		if (choice.chosen) {
			// Words, no glyph: a chip per model must not repeat one (FXD-N1).
			const role = el('button', {
				type: 'button',
				class: 'pv-choice-role',
				'aria-pressed': String(choice.embedding),
				'aria-label': `${choice.name} is ${choice.embedding ? 'an embedding' : 'a chat'} model: switch`,
				text: choice.embedding ? 'embedding' : 'chat',
			});
			on(role, 'click', () => update(choice.name, { embedding: !choice.embedding }));
			parts.push(role);
			if (!choice.embedding) {
				const star = el('button', {
					type: 'button',
					class: 'pv-choice-default',
					'aria-pressed': String(isDefault),
					'aria-label': isDefault ? `${choice.name} is the default model` : `Make ${choice.name} the default model`,
					text: 'default',
				});
				on(star, 'click', () => {
					preferred = choice.name;
					paintChoices();
				});
				parts.push(star);
			}
		} else if (choice.embedding) {
			parts.push(el('span', { class: 'pv-choice-mark', text: 'embedding' }));
		}
		const classes = [
			'pv-choice',
			choice.chosen ? 'on' : '',
			choice.embedding ? 'embedding' : '',
			isDefault ? 'default' : '',
		]
			.filter(Boolean).join(' ');
		return el('div', { class: classes, 'data-model': choice.name }, parts);
	}
	function paintChoices(): void {
		const { default_model: defaultModel } = modelsOf(choices, preferred);
		const needle = filter.value.trim().toLowerCase();
		filter.hidden = choices.length <= FILTER_FROM;
		const shown = choices.filter((choice) => needle === '' || choice.name.toLowerCase().includes(needle));
		chips.replaceChildren(
			...(choices.length === 0
				? [el('span', { class: 'pv-choices-empty', text: 'No models yet: load them, or add one by name.' })]
				: shown.map((choice) => chipOf(choice, choice.name === defaultModel))),
		);
		const chosen = choices.filter((choice) => choice.chosen);
		const embedding = chosen.filter((choice) => choice.embedding).length;
		status.textContent = choices.length === 0 ? '' : [
			`${choices.length} listed`,
			`${chosen.length} chosen`,
			...(embedding === 0 ? [] : [`${embedding} embedding`]),
			...(defaultModel === undefined ? [] : [`default ${defaultModel}`]),
		].join(' · ');
	}
	on(filter, 'input', paintChoices);
	paintChoices();

	const addName = el('input', {
		id: 'pv-add-model',
		type: 'text',
		class: 'pv-input mono',
		placeholder: 'Add a model by name',
		'aria-label': 'Add a model by name',
		autocomplete: 'off',
		spellcheck: 'false',
		maxlength: 128,
	});
	const addModel = (): void => {
		const names = parseModels(addName.value);
		if (names.length === 0) return;
		const known = new Set(choices.map((choice) => choice.name));
		choices = [
			...choices.map((choice) => names.includes(choice.name) ? { ...choice, chosen: true } : choice),
			...names.filter((model) => !known.has(model)).map((model) => ({
				name: model,
				chosen: true,
				embedding: looksLikeEmbeddingModel(model),
			})),
		];
		addName.value = '';
		paintChoices();
	};
	const addButton = button({ label: 'Add', small: true });
	on(addButton, 'click', addModel);
	on(addName, 'keydown', (event) => {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		addModel();
	});

	/** The provider as the PUT takes it, from the form; `models` is the chosen list (it may be empty here). */
	const draftOf = (): ProviderInput => {
		const label = name.value.trim();
		if (label === '') throw new Error('Name the provider');
		const base = baseUrl.value.trim();
		if (base === '') throw new Error('Enter the base URL');
		const headerMap = parseHeaders(headers.value);
		return {
			id: idNow(),
			kind: kind.value as ProviderInput['kind'],
			label,
			base_url: base,
			...modelsOf(choices, preferred),
			...(Object.keys(headerMap).length === 0 ? {} : { headers: headerMap }),
			allow_http: allowHttp.checked,
			max_tokens_param: tokensParam.value as ProviderInput['max_tokens_param'],
			max_steps: Number(maxSteps.value),
			max_output_tokens: Number(maxOutput.value),
			token_budget: Number(budget.value),
			key: keyOf(),
		};
	};

	// --- Load models
	// Worded with its glyph from the table: the one Load on this screen (FXD-N1).
	const load = button({ label: 'Load models', icon: G.reloadModels, small: true });
	on(load, 'click', () => {
		status.textContent = '';
		void busy(load, async () => {
			const draft = draftOf();
			const host = netHostOf(draft.base_url);
			if (host === '') throw new Error('The base URL does not parse');
			const savedHosts = new Set(store.current().providers.map((provider) => netHostOf(provider.base_url)));
			if (!savedHosts.has(host)) {
				// Models are listed only from a saved provider's host (the egress rule): save a new one first.
				if (!isNew) {
					throw new Error(
						'The endpoint moved to a host no saved provider uses: save the provider, then load its models',
					);
				}
				const models = draft.models.length === 0 ? [PENDING_MODEL] : draft.models;
				await store.save({ ...draft, models }, `${draft.label} saved to list its models`);
				fixedId = draft.id;
				pendingSave = true;
				paintId();
			}
			const probe: ModelsProbeInput = {
				id: draft.id,
				kind: draft.kind,
				base_url: draft.base_url,
				...(draft.headers === undefined ? {} : { headers: draft.headers }),
				allow_http: draft.allow_http ?? false,
				key: draft.key,
			};
			const answer = await api.listProviderModels(probe);
			choices = withListed(choices, answer.models, new Set(answer.embedding_models ?? []));
			paintChoices();
			if (answer.models.length === 0) status.textContent = 'The provider lists no models: add one by name.';
		}).catch((cause) => {
			status.textContent = messageOf(cause);
		});
	});

	const failure = failureLine();
	// Worded, no glyph: the System screen's glyphs each mean one thing (FXD-N1), and a text button draws none.
	const submit = button({ label: isNew ? 'Add provider' : 'Save provider', variant: 'primary', type: 'submit' });
	const presets = el('div', { class: 'pv-presets', role: 'group', 'aria-label': 'Start from a preset' });
	if (isNew) {
		void import('./config_composer.ts').then(({ PROVIDER_PRESETS }) => {
			presets.replaceChildren(
				el('span', { class: 'pv-presets-label', text: 'Start from' }),
				...PROVIDER_PRESETS.map((preset) => {
					const chip = el('button', { type: 'button', class: 'pv-preset', text: preset.label });
					on(chip, 'click', () => {
						const draft = preset.draft;
						name.value = preset.label;
						paintId();
						kind.value = draft.kind;
						baseUrl.value = draft.baseUrl;
						choices = draft.models.map((model) => ({
							name: model,
							chosen: true,
							embedding: looksLikeEmbeddingModel(model),
						}));
						preferred = draft.defaultModel ?? '';
						paintChoices();
						tokensParam.value = draft.maxTokensParam ?? 'max_tokens';
						allowHttp.checked = draft.baseUrl.startsWith('http:') && !/^http:\/\/(127\.|localhost)/.test(draft.baseUrl);
						keyMode = draft.key.mode !== 'none' && sealable ? 'set' : 'none';
						keySwitch.set(keyMode);
						paintKey();
					});
					return chip;
				}),
			);
		});
	}

	const form = el('form', { class: 'pv-form' }, [
		...(isNew ? [presets] : []),
		el('div', { class: 'pv-grid' }, [
			el('div', { class: 'pv-field wide' }, [
				el('label', { class: 'pv-label', for: 'pv-name', text: 'Name' }),
				name,
				idNote,
			]),
			field('pv-kind', 'Kind', kind),
			field(
				'pv-base-url',
				'Base URL',
				baseUrl,
				'https for remote hosts; http only on loopback or with Allow http.',
				true,
			),
		]),
		el('section', { class: 'pv-key' }, [
			el('div', { class: 'pv-key-head' }, [
				el('span', { class: 'pv-label', text: 'API key' }),
				...(keyNow === null ? [] : [keyNow]),
			]),
			keySwitch.node,
			keyValueField,
			...(lockedNote === null ? [] : [lockedNote]),
			hostNote,
		]),
		el('section', { class: 'pv-models-field' }, [
			el('div', { class: 'pv-label-row' }, [
				el('span', { id: 'pv-models-label', class: 'pv-label', text: 'Models' }),
				load,
			]),
			el('span', {
				class: 'pv-hint',
				text: isNew
					? 'Load models lists what the provider serves (a new provider is saved first to do so). Press a model to ' +
						'keep it; mark one chat model the default. Embedding models serve agent memory.'
					: 'Load models lists what the provider serves. Press a model to keep it; mark one chat model the ' +
						'default. Embedding models serve agent memory.',
			}),
			status,
			filter,
			chips,
			el('div', { class: 'pv-add-model' }, [addName, addButton]),
		]),
		el('details', { class: 'pv-advanced' }, [
			el('summary', {}, [el('span', { text: 'Advanced' })]),
			el('div', { class: 'pv-grid' }, [
				el('label', { class: 'pv-toggle wide', for: 'pv-allow-http' }, [
					allowHttp,
					el('span', { text: 'Allow http to a private or named host (an API key is then sent in plaintext)' }),
				]),
				field('pv-tokens-param', 'Output limit parameter', tokensParam),
				field('pv-max-steps', 'Max steps', maxSteps, '1–64 tool steps per task.'),
				field('pv-max-output', 'Max output tokens', maxOutput, '256–32768 per reply.'),
				field('pv-budget', 'Token budget', budget, '1000–4000000 per task.'),
				field('pv-headers', 'Extra headers', headers, 'name: value per line; no credentials.', true),
			]),
		]),
		failure.node,
		el('div', { class: 'pv-actions' }, [submit]),
	]);
	const dialog = openModal(isNew ? 'Add model provider' : `Edit ${existing.label}`, [form]);
	dialog.node.classList.add('pv-modal');
	dialog.node.addEventListener('wa-after-hide', (event) => {
		if (event.target !== dialog.node) return;
		// The typed key lives in this one field: it is cleared when the dialog goes, whatever closed it.
		keyValue.value = '';
		// A new provider saved only to list its models, then abandoned, does not stay behind.
		if (pendingSave && fixedId !== null) {
			const label = name.value.trim() || fixedId;
			void store.discard(fixedId, `${label} was not added`).catch((cause) => toast(messageOf(cause), 'error'));
		}
	});
	on(form, 'submit', (event) => {
		event.preventDefault();
		failure.hide();
		let provider: ProviderInput;
		try {
			provider = draftOf();
			if (provider.models.length === 0) throw new Error('Choose at least one model: load them, or add one by name');
		} catch (cause) {
			failure.show(messageOf(cause));
			return;
		}
		void busy(submit, async () => {
			await store.save(provider, isNew ? `${provider.label} added` : `${provider.label} saved`);
			pendingSave = false;
			dialog.close();
		}).catch((cause) => failure.show(messageOf(cause)));
	});
	name.focus();
}

// --- the agents (D-158) -------------------------------------------------------------------------------------------

/** The protocols an agent may be offered over, in the order the dialog shows them, with why one does not apply. */
const PROTOCOLS: ReadonlyArray<readonly ['a2a' | 'a2ui', string, string, string]> = [
	['a2a', 'A2A', 'Offered to A2A clients: its skill on the agent card, its tasks accepted over A2A.', ''],
	[
		'a2ui',
		'A2UI',
		'May publish A2UI surfaces (the a2ui_* tools), with the caller’s a2ui:publish.',
		'The external agent’s tools are its own.',
	],
];

/** The words for an agent's default model: the choice, or what the providers' default resolves to. */
export function modelWords(setting: AgentSetting, config: Pick<AgentsConfig, 'default_model'>): string {
	if (setting.model !== null) return `${setting.model.provider} · ${setting.model.model}`;
	const fallback = config.default_model;
	return fallback === null ? 'Providers’ default (none set)' : `Default · ${fallback.provider} · ${fallback.model}`;
}

/** The protocols an agent is on, as the row's tags read them. */
export function protocolsOn(agent: ManagedAgent): string[] {
	const setting = agent.settings;
	if (setting === null) return agent.kind === 'peer' ? ['A2A'] : [];
	return PROTOCOLS.filter(([key]) => agent.applies[key] && setting[key]).map(([, label]) => label);
}

/**
 * The settings dialog of one agent: its default model, its protocols and its memory. A field that does not apply is
 * shown, disabled, with the reason — so every agent reads the same — and only the fields that apply are sent.
 */
function openAgentEditor(
	config: AgentsConfig,
	agent: ManagedAgent,
	save: (patch: Partial<AgentSetting>) => Promise<void>,
): void {
	const setting = agent.settings!;
	const writable = config.store.writable;
	const toggle = (name: string, label: string, on: boolean, enabled: boolean, hint: string): {
		node: HTMLElement;
		input: HTMLInputElement;
	} => {
		const input = el('input', { id: `ag-set-${name}`, type: 'checkbox', class: 'pv-check' });
		input.checked = on;
		input.disabled = !enabled || !writable;
		return {
			input,
			node: el('label', { class: `pv-toggle ag-set-toggle${enabled ? '' : ' na'}`, for: `ag-set-${name}` }, [
				input,
				el('span', { class: 'ag-set-text' }, [
					el('span', { class: 'ag-set-name', text: label }),
					el('span', { class: 'pv-hint', text: hint }),
				]),
			]),
		};
	};

	const fallback = config.default_model;
	const model = select('ag-set-model', [
		[
			'',
			fallback === null
				? 'Providers’ default (none set)'
				: `Providers’ default · ${fallback.provider} · ${fallback.model}`,
		],
		...config.models.map((entry) =>
			[
				`${entry.provider}\u0000${entry.model}`,
				`${entry.provider_label} · ${entry.model}${entry.reachable ? '' : ' (not reachable)'}`,
			] as const
		),
		// A stale choice stays selectable as itself, so saving other fields never silently drops it.
		...(agent.stale === true && setting.model !== null
			? [[`${setting.model.provider}\u0000${setting.model.model}`, `${modelWords(setting, config)} (removed)`] as const]
			: []),
	], setting.model === null ? '' : `${setting.model.provider}\u0000${setting.model.model}`);
	model.disabled = !agent.applies.model || !writable;

	const protocols = PROTOCOLS.map(([key, label, hint, na]) =>
		[key, toggle(key, label, setting[key], agent.applies[key], agent.applies[key] ? hint : na)] as const
	);
	const memory = toggle(
		'memory',
		'Agent memory',
		setting.memory,
		agent.applies.memory,
		!agent.applies.memory
			? 'The external agent keeps its own memory.'
			: config.memory_available
			? 'May save and search notes with the memory_* tools.'
			: 'No memory store here (TTK_DATA_DIR is not set): the switch is kept for when there is one.',
	);

	const failure = failureLine();
	const submit = button({ label: 'Save agent', variant: 'primary', type: 'submit' });
	submit.disabled = !writable;
	const form = el('form', { class: 'pv-form ag-set-form' }, [
		el('p', { class: 'pv-hint', text: agent.description }),
		...(agent.available ? [] : [el('p', { class: 'pv-warn', text: `Not available here: ${agent.reason ?? ''}` })]),
		...(writable ? [] : [el('p', { class: 'pv-warn', text: config.store.reason ?? 'Settings cannot change here.' })]),
		field(
			'ag-set-model',
			'Default model',
			model,
			agent.applies.model
				? 'Used when a task names no model. A request that names one still gets it.'
				: 'The external agent chooses its own model.',
			true,
		),
		el('fieldset', { class: 'ag-set-group' }, [
			el('legend', { class: 'pv-label', text: 'Protocols' }),
			...protocols.map(([, entry]) => entry.node),
		]),
		el('fieldset', { class: 'ag-set-group' }, [el('legend', { class: 'pv-label', text: 'Memory' }), memory.node]),
		failure.node,
		el('div', { class: 'pv-actions' }, [submit]),
	]);
	const dialog = openModal(`${agent.name} settings`, [form]);
	dialog.node.classList.add('pv-modal');
	on(form, 'submit', (event) => {
		event.preventDefault();
		failure.hide();
		const patch: Record<string, unknown> = {};
		if (agent.applies.model) {
			const [provider, name] = model.value.split('\u0000');
			patch.model = model.value === '' ? null : { provider, model: name };
		}
		for (const [key, entry] of protocols) if (agent.applies[key]) patch[key] = entry.input.checked;
		if (agent.applies.memory) patch.memory = memory.input.checked;
		void busy(submit, async () => {
			await save(patch as Partial<AgentSetting>);
			dialog.close();
		}).catch((cause) => failure.show(messageOf(cause)));
	});
	(agent.applies.model ? model : protocols[0]![1].input).focus();
}

/**
 * D-158: every agent this gateway runs or routes to — the built-in model agent, SlopLord and
 * the A2A peers — one row each: its mark, whether it can run here, its default model, its protocols and its memory,
 * and Edit (the settings dialog). A peer is configured where it runs, so it has no Edit. Used by this tab and by the
 * Agents screen's side panel; `onSaved` lets the host refresh what depends on the settings.
 */
export function agentRoster(onSaved?: () => void): { node: HTMLElement; load(): Promise<void> } {
	const node = el('div', { class: 'ag-roster' }, [skeleton(3)]);
	let config: AgentsConfig | null = null;

	function row(agent: ManagedAgent): HTMLElement {
		const current = config!;
		const setting = agent.settings;
		const tags = protocolsOn(agent);
		const memoryOn = setting !== null && agent.applies.memory && setting.memory;
		const actions: HTMLElement[] = [];
		if (setting !== null) {
			actions.push(iconButton('edit', `Edit ${agent.name}`, () =>
				openAgentEditor(current, agent, async (patch) => {
					config = await api.saveAgentSettings({ [agent.id]: patch });
					paint();
					toast(`${agent.name} saved`, 'ok');
					onSaved?.();
				}), { small: true }));
		}
		return el('article', { class: `ag-roster-row ${agent.kind}`, 'data-agent': agent.id }, [
			// A monogram, as a provider card's: one glyph per row would repeat (FXD-N1).
			el('span', { class: `pv-kind ag-roster-mark ${agent.kind}`, 'aria-hidden': 'true', text: monogram(agent.name) }),
			el('div', { class: 'ag-roster-main' }, [
				el('div', { class: 'ag-roster-name' }, [
					el('span', { text: agent.name }),
					el('span', { class: `pv-reach ${agent.available ? 'ok' : 'warn'}` }, [
						dot(agent.available ? 'live' : 'warn', agent.available ? 'Available' : agent.reason ?? 'Unavailable'),
						el('span', { text: agent.available ? 'Available' : 'Unavailable' }),
					]),
				]),
				el('div', { class: 'ag-roster-facts' }, [
					...(setting !== null && agent.applies.model
						? [
							tip(
								tag(modelWords(setting, current), undefined, agent.stale === true ? 'warn' : ''),
								agent.stale === true
									? 'Its provider or model was removed: the providers’ default runs instead'
									: 'Default model',
								'top',
							),
						]
						: []),
					...tags.map((label) => tag(label, undefined, 'accent')),
					...(memoryOn ? [tag('Memory', undefined, 'ok')] : []),
					...(agent.kind === 'peer' ? [tip(tag('Remote'), agent.description, 'top')] : []),
				]),
			]),
			el('div', { class: 'pv-card-actions' }, actions),
		]);
	}

	function paint(): void {
		const current = config;
		if (current === null) return;
		node.replaceChildren(
			...(current.store.writable ? [] : [el('p', { class: 'pv-warn', text: current.store.reason ?? '' })]),
			el('div', { class: 'ag-roster-list' }, current.agents.map(row)),
		);
	}

	async function load(): Promise<void> {
		try {
			config = await api.agentsConfig();
			paint();
		} catch (cause) {
			const forbidden = isForbidden(cause);
			node.replaceChildren(
				panelNote(
					forbidden ? 'Needs the admin scope' : 'Agents unavailable',
					forbidden ? 'Managing agents is an administrator task.' : messageOf(cause),
				),
			);
		}
	}

	return { node, load };
}

// --- the tab -------------------------------------------------------------------------------------------------------

/** One fact row of a side panel: name over value, the value in mono when it is data. */
function factRow(name: string, value: string | Node, mono = true): HTMLElement {
	return el('div', { class: 'pv-fact' }, [
		el('span', { class: 'pv-fact-name', text: name }),
		typeof value === 'string' ? el('span', { class: `pv-fact-value${mono ? ' mono' : ''}`, text: value }) : value,
	]);
}

function onOff(on: boolean, yes: string, no: string): HTMLElement {
	return el('span', { class: `pv-state ${on ? 'on' : 'off'}` }, [
		dot(on ? 'live' : '', on ? yes : no),
		el('span', { text: on ? yes : no }),
	]);
}

/** One source of providers in the status strip: what it is, what the page may do with it, and where it lives. */
function sourceRow(title: string, detail: string, path: string | null, tone: 'ok' | 'locked' | 'off'): HTMLElement {
	return el('div', { class: `pv-source ${tone}` }, [
		el('div', { class: 'pv-source-text' }, [
			el('span', { class: 'pv-source-title' }, [
				dot(tone === 'ok' ? 'live' : tone === 'locked' ? 'warn' : '', title),
				el('span', {
					text: title,
				}),
			]),
			el('span', { class: 'pv-source-hint', text: detail }),
		]),
		...(path === null ? [] : [
			el('span', { class: 'pv-file' }, [
				el('code', { class: 'mono', text: path }),
				copyButton(() => path, `Copy ${title.toLowerCase()} path`),
			]),
		]),
	]);
}

/**
 * The tab's content. `onChange` (D-158) is told after every saved change — the Agents screen's side panel hosts this
 * same content and refreshes its composer's targets from it.
 */
export function agentsTab(navigate: Navigate, onChange?: () => void): { node: HTMLElement; load(): Promise<void> } {
	const providersBody = el('div', { class: 'pv-body' }, [skeleton(3)]);
	const providersActions = el('div', { class: 'pv-head-actions' });
	const providersPanel = panel('Model providers', G.providersPanel, [providersBody], [providersActions]);
	providersPanel.classList.add('sys-providers');
	// D-158: the agents first — what runs — then the providers they run on.
	const roster = agentRoster(onChange);
	const agentsPanel = panel('Agents', G.agentsPanel, [roster.node]);
	agentsPanel.classList.add('sys-agent-roster');
	const a2aBody = el('div', { class: 'pv-side-body' }, [skeleton(2)]);
	const runtimeBody = el('div', { class: 'pv-side-body' }, [skeleton(2)]);
	const a2a = panel('A2A', G.a2a, [a2aBody], [
		iconButton(G.agentResources, 'Open the agents in Resources', () => navigate('#/resources/agents/a2a'), {
			small: true,
		}),
	]);
	const runtime = panel('Agent runtime', G.agentRuntime, [runtimeBody]);
	const memoryBody = el('div', { class: 'pv-side-body' }, [skeleton(2)]);
	const memory = panel('Agent memory', G.memoryPanel, [memoryBody]);
	const node = el('div', { class: 'sys-grid sys-agents' }, [
		el('div', { class: 'sys-side' }, [agentsPanel, providersPanel]),
		el('div', { class: 'sys-side' }, [memory, a2a, runtime]),
	]);

	let config: ModelProvidersConfig | null = null;

	/** Replaces the store with `next`, shows what the server now holds, and says so. */
	async function saveStore(next: ModelProvidersStoreInput, words: string): Promise<void> {
		config = await api.saveModelProviders(next);
		paintProviders();
		toast(words, 'ok');
		// D-158: the agents' model choices are the providers' models.
		void roster.load();
		onChange?.();
		// A provider's models are the memory's provider embedders: the choice list follows the providers.
		void api.memoryConfig().then((value) => paintMemory(value, null), () => {});
	}

	/** The editor's view of the list: always the one in force, so a save it made first is built on. */
	const editorStore: EditorStore = {
		current: () => config!,
		save: (provider, words) => saveStore(withProvider(storeOf(config!), provider), words),
		discard: (id, words) => saveStore(withoutProvider(storeOf(config!), id), words),
	};

	function providerCard(provider: ManagedProvider, manageable: boolean): HTMLElement {
		const current = config!;
		const store = storeOf(current);
		const isDefault = current.default === provider.id;
		const seeded = provider.origin === 'seed';
		const actions: HTMLElement[] = [];
		if (manageable) {
			if (!isDefault) {
				const makeDefault = iconButton('check', `Make ${provider.label} the default`, undefined, { small: true });
				on(makeDefault, 'click', () =>
					void busy(
						makeDefault,
						() => saveStore({ ...store, default: provider.id }, `${provider.label} is the default`),
					).catch((cause) => toast(messageOf(cause), 'error')));
				actions.push(makeDefault);
			}
			actions.push(
				iconButton('edit', `Edit ${provider.label}`, () => openEditor(editorStore, provider), { small: true }),
				confirmButton(
					{ label: `Remove ${provider.label}`, icon: 'trash', small: true, iconOnly: true },
					() => saveStore(withoutProvider(store, provider.id), `${provider.label} removed`),
				),
			);
		}
		const origin = seeded
			? tip(tag('From providers file'), 'Seeded from TTK_MODEL_PROVIDERS_FILE; the file itself is never written', 'top')
			: tip(tag('Added here', undefined, 'accent'), 'Added in the web app', 'top');
		return el('article', { class: `pv-card${isDefault ? ' default' : ''}` }, [
			el('header', { class: 'pv-card-head' }, [
				// A monogram, not a glyph: a card per provider must not repeat a glyph (FXD-N1, D-152 amended).
				el('span', { class: `pv-kind ${provider.kind}`, 'aria-hidden': 'true', text: monogram(provider.label) }),
				el('div', { class: 'pv-card-title' }, [
					el('div', { class: 'pv-card-name' }, [
						el('span', { text: provider.label }),
						...(isDefault ? [tag('default', undefined, 'ok')] : []),
					]),
					el('div', { class: 'pv-card-sub' }, [
						el('code', { class: 'mono', text: provider.id }),
						el('span', { text: provider.kind === 'anthropic' ? 'Anthropic' : 'OpenAI-compatible' }),
						origin,
					]),
				]),
				el('span', { class: `pv-reach ${provider.reachable ? 'ok' : 'warn'}` }, [
					dot(
						provider.reachable ? 'live' : 'warn',
						provider.reachable ? 'Reachable' : provider.reason ?? 'Not reachable',
					),
					el('span', { text: provider.reachable ? 'Reachable' : 'Not reachable' }),
				]),
				el('div', { class: 'pv-card-actions' }, actions),
			]),
			el('div', { class: 'pv-card-body' }, [
				el('div', { class: 'pv-endpoint' }, [
					el('code', { class: 'mono', text: provider.base_url }),
					copyButton(() => provider.base_url, 'Copy base URL'),
				]),
				el(
					'div',
					{ class: 'pv-models' },
					provider.models.map((model) => {
						// An embedding model serves agent memory, never a task: marked so, and never the default.
						const embedding = embeddingOf(provider).has(model);
						return el('span', {
							class: `pv-model mono${model === provider.default_model ? ' on' : ''}${embedding ? ' embedding' : ''}`,
							text: model,
							'data-tip': model === provider.default_model
								? 'Default model'
								: embedding
								? 'Embedding model: offered to agent memory'
								: undefined,
						});
					}),
				),
				el('div', { class: 'pv-meta' }, [
					el('span', { class: `pv-key-source ${provider.key.source}`, text: keyWords(provider.key) }),
					el('span', { text: `${provider.max_steps} steps` }),
					el('span', { text: `${provider.max_output_tokens.toLocaleString()} out` }),
					el('span', { text: `${provider.token_budget.toLocaleString()} budget` }),
					...(provider.allow_http ? [tag('http', undefined, 'warn')] : []),
				]),
			]),
		]);
	}

	function paintProviders(): void {
		const current = config;
		if (current === null) return;
		const manageable = current.store.available;
		// Worded, no glyph: `plus` is the origins overlay's Add on this screen (FXD-N1).
		const add = button({ label: 'Add provider', variant: 'primary', small: true });
		on(add, 'click', () => openEditor(editorStore, null));
		add.disabled = !manageable;
		// A disabled button takes no pointer: the reason rides on a wrapper (the menuButton pattern).
		providersActions.replaceChildren(
			manageable
				? add
				: tip(el('span', { class: 'menu-item-gate' }, [add]), current.store.reason ?? 'Providers cannot change here'),
		);

		const vault = current.store.vault;
		const sources = el('div', { class: 'pv-sources' }, [
			sourceRow(
				'Database',
				!manageable
					? current.store.reason ?? 'Providers cannot change here.'
					: vault === 'unlocked'
					? 'Holds every provider; keys are encrypted (AES-256-GCM). Changes apply without a restart.'
					: 'Holds every provider. No TTK_DB_KEY_FILE: keys cannot be stored (doctor --new-db-key).',
				current.store.database,
				!manageable ? 'off' : vault === 'unlocked' ? 'ok' : 'locked',
			),
			sourceRow(
				'Providers file',
				current.seed.file === null
					? 'TTK_MODEL_PROVIDERS_FILE is not set: every provider is added here.'
					: current.seed.seeded_at === null
					? 'Used as is: there is no database to seed. Never written.'
					: `Seed only: copied in ${
						new Date(current.seed.seeded_at).toLocaleString()
					}; never written. seed --force copies it again.`,
				current.seed.file,
				current.seed.file === null ? 'off' : 'locked',
			),
		]);
		const list = current.providers;
		providersBody.replaceChildren(
			sources,
			list.length === 0
				? panelNote(
					'No model providers yet',
					manageable
						? 'Add one — OpenAI, Anthropic, Ollama, vLLM, OpenRouter or any OpenAI-compatible endpoint.'
						: 'Set TTK_DATA_DIR to add providers here, or mount a providers file.',
				)
				: el('div', { class: 'pv-list' }, list.map((provider) => providerCard(provider, manageable))),
		);
	}

	/**
	 * D-154: the embedder new memory collections use, and what is stored per embedder (counts only). A collection keeps
	 * the embedder it was created with, so changing the default never mixes vector spaces.
	 */
	function paintMemory(value: MemoryConfig | null, error: string | null): void {
		if (value === null) {
			memoryBody.replaceChildren(el('p', { class: 'muted', text: error ?? 'Agent memory is unavailable.' }));
			return;
		}
		const picker = select(
			'pv-embedder',
			value.embedders.map((embedder) => [embedder.id, embedder.label] as const),
			value.embedder,
		);
		on(picker, 'change', () => {
			const chosen = picker.value;
			picker.disabled = true;
			void api.saveMemoryConfig(chosen).then((next) => {
				paintMemory(next, null);
				toast('Memory embedder saved', 'ok');
			}).catch((cause) => {
				picker.value = value.embedder;
				picker.disabled = false;
				toast(messageOf(cause), 'error');
			});
		});
		const items = value.totals.reduce((sum, total) => sum + total.items, 0);
		const collections = value.totals.reduce((sum, total) => sum + total.collections, 0);
		memoryBody.replaceChildren(
			factRow('Embedder for new collections', picker, false),
			factRow('Stored', `${collections} collections · ${items} items`, false),
			el('p', {
				class: 'pv-hint',
				text: 'Built-in is lexical (word overlap), offline and free. A provider model gives semantic search: keep ' +
					'an embedding model (e.g. text-embedding-3-large) on any provider, marked embedding, to offer it here.',
			}),
		);
	}

	function paintA2a(card: AgentCard | null, error: string | null): void {
		if (card === null) {
			a2aBody.replaceChildren(el('p', { class: 'muted', text: error ?? 'The agent card could not be read.' }));
			return;
		}
		const caps = card.capabilities ?? {};
		const url = (path: string): string => new URL(path, location.origin).href;
		const endpoint = (name: string, path: string): HTMLElement =>
			factRow(
				name,
				el('span', { class: 'pv-fact-value mono pv-copy' }, [
					el('span', { text: url(path) }),
					copyButton(() => url(path), `Copy ${name}`),
				]),
			);
		a2aBody.replaceChildren(
			factRow('Agent', card.name ?? '—', false),
			endpoint('Agent card', '/.well-known/agent-card.json'),
			endpoint('JSON-RPC', '/a2a'),
			endpoint('HTTP+JSON', '/a2a/v1'),
			// D-156: the built-in coding agent's own A2A agent; its card says whether this deployment can run it.
			endpoint('SlopLord card', '/a2a/agents/sloplord/.well-known/agent-card.json'),
			endpoint('SlopLord JSON-RPC', '/a2a/agents/sloplord'),
			factRow(
				'Push notifications',
				onOff(caps.pushNotifications === true, 'Offered', 'Off — TTK_A2A_PUSH_ALLOWED_HOSTS'),
			),
			factRow(
				'Skills',
				el(
					'span',
					{ class: 'pv-skills' },
					(card.skills ?? []).map((skill) => tip(tag(skill.name ?? skill.id), skill.description ?? skill.id)),
				),
			),
		);
	}

	function paintRuntime(
		card: AgentCard | null,
		peers: string[] | null,
		actions: string[] | null,
		why: string | null,
	): void {
		const skills = new Set((card?.skills ?? []).map((skill) => skill.id));
		runtimeBody.replaceChildren(
			factRow('Built-in model agent', onOff(skills.has('builtin-model'), 'On', 'Off — no reachable provider')),
			factRow(
				'A2A peers',
				peers === null
					? el('span', { class: 'muted', text: why ?? 'Needs agent:invoke to read' })
					: peers.length === 0
					? onOff(false, '', 'None — TTK_AGENT_PEERS_FILE')
					: el('span', { class: 'pv-skills' }, peers.map((peer) => tag(peer))),
			),
			factRow(
				'A2UI actions',
				actions === null
					? el('span', { class: 'muted', text: why ?? 'Needs agent:invoke to read' })
					: el('span', { class: 'pv-skills' }, actions.map((name) => el('code', { class: 'pv-code', text: name }))),
			),
		);
	}

	async function load(): Promise<void> {
		void roster.load();
		const [providers, card, actions, memoryConfig] = await Promise.allSettled([
			api.modelProviders(),
			api.agentCard(),
			api.listActionNames(),
			api.memoryConfig(),
		]);
		paintMemory(
			memoryConfig.status === 'fulfilled' ? memoryConfig.value : null,
			memoryConfig.status === 'rejected' ? messageOf(memoryConfig.reason) : null,
		);
		if (providers.status === 'fulfilled') {
			config = providers.value;
			paintProviders();
		} else {
			const forbidden = isForbidden(providers.reason);
			providersActions.replaceChildren();
			providersBody.replaceChildren(
				panelNote(
					forbidden ? 'Needs the admin scope' : 'Providers unavailable',
					forbidden ? 'Managing model providers is an administrator task.' : messageOf(providers.reason),
				),
			);
		}
		const cardValue = card.status === 'fulfilled' ? card.value : null;
		paintA2a(cardValue, card.status === 'rejected' ? messageOf(card.reason) : null);
		let peers: string[] | null = null;
		let why: string | null = null;
		try {
			if ((await mcp.tools()).some((entry) => entry.name === 'agent_peers')) {
				const { result } = await invoke<{ result: { peers: Array<{ id: string }> } }>('agent_peers', {});
				peers = result.peers.map((peer) => peer.id);
			} else why = 'Needs agent:invoke to read';
		} catch (cause) {
			why = messageOf(cause);
		}
		paintRuntime(cardValue, peers, actions.status === 'fulfilled' ? actions.value.names : null, why);
	}

	return { node, load };
}
