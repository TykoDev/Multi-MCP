/**
 * System › Compose (`#/system/compose`): the configuration composer as a page of its own — a preset picker across the
 * top, then the settings form (one group per catalogue section, the schema form inside, and the providers sub-form)
 * beside the four outputs (`.env`, the compose override, `providers.json` and the diff against the running values),
 * the outputs column kept in view while the form scrolls. It was a drawer from the context bar, where the two columns
 * did not fit; the content is the same.
 *
 * The composer makes no request (frontend §2(a), G4): it reads a form and runs the pure generators in
 * `config_composer.ts`, which the screen loads on first use and hands in. The values are applied by restarting.
 */
import type { SystemDiagnostics } from './api.ts';
import {
	runningValues,
	SECTION_WORDS,
	SECTIONS,
	settingOf,
	type SettingSection,
	settingsSchema,
} from './config_catalog.ts';
import type { ConfigPreset, ProviderDraft } from './config_composer.ts';
import { clear, el, on } from './dom.ts';
import { schemaForm } from './schema_form.ts';
import { button, copyButton, diffView, jsonView, messageOf, tag, textView, tip } from './ui.ts';

type Composer = typeof import('./config_composer.ts');

/** A words-only tag beside a configuration row or a diff row; the reach tag is the one with a tone. */
export function rowTag(text: string, tone = '', explain?: string): HTMLElement {
	const node = tag(text, undefined, tone);
	if (tone !== '') node.classList.add('reach');
	return explain === undefined ? node : tip(node, explain);
}

/** The kit controls a form seeds by value after render (`schemaForm` seeds selects and switches from `default`). */
function seedInputs(root: HTMLElement, prefix: string, values: Readonly<Record<string, string>>): void {
	for (const [name, value] of Object.entries(values)) {
		const control = root.querySelector(`#${prefix}${name}`);
		if (control instanceof HTMLElement && (control.localName === 'wa-input' || control.localName === 'wa-textarea')) {
			(control as HTMLElement & { value: string }).value = value;
		}
	}
}

/** A labelled kit input for the providers sub-form. */
function providerInput(label: string, value: string, hint: string, onInput: (value: string) => void): HTMLElement {
	const input = el('wa-input', { label, value, hint, size: 's' });
	on(input, 'input', () => onInput((input as HTMLElement & { value: string }).value));
	return input;
}

/** A labelled kit select for the providers sub-form. */
function providerSelect(
	label: string,
	value: string,
	options: ReadonlyArray<{ readonly id: string; readonly label: string }>,
	onChange: (value: string) => void,
): HTMLElement {
	const select = el(
		'wa-select',
		{ label, value, size: 's' },
		options.map((option) => el('wa-option', { value: option.id, text: option.label })),
	);
	on(select, 'change', () => onChange((select as HTMLElement & { value: string }).value));
	return select;
}

/**
 * The Compose tab's content (frontend §2(a)), seeded from the running values the diagnostics report. Everything is
 * derived from the form by the pure generators; the note at the top says how it is applied. Nothing is sent (G4).
 */
export function composeTab(composer: Composer, diag: SystemDiagnostics): HTMLElement {
	const seed = runningValues(diag.config, diag);
	let providers: ProviderDraft[] = [];
	let forms: Array<{ read(): Record<string, unknown> }> = [];
	let scheduled = false;

	// --- outputs
	// `textView` of nothing is an empty `pre.code`; the class is not spelled here (the glyph-literal pin).
	const envPre = textView('');
	const composePre = textView('');
	const providersHost = el('div', { class: 'sys-json' });
	const diffHost = el('div');
	const diffTab = el('wa-tab', { panel: 'changes', text: 'Diff' });
	const fault = el('wa-callout', { class: 'sys-composer-fault', variant: 'danger', size: 's', hidden: true });
	let outputs = { env: '', compose: '', providersFile: '' };
	const out = el('section', { class: 'sys-compose-card sys-composer-out', 'aria-label': 'Generated files' }, [
		el('h3', { class: 'sys-compose-heading', text: 'Output' }),
		fault,
		el('wa-tab-group', {}, [
			el('wa-tab', { panel: 'env', text: '.env' }),
			el('wa-tab', { panel: 'compose', text: 'compose' }),
			el('wa-tab', { panel: 'providers', text: 'providers.json' }),
			diffTab,
			el('wa-tab-panel', { name: 'env' }, [
				el('div', { class: 'sys-json' }, [copyButton(() => outputs.env, 'Copy .env'), envPre]),
			]),
			el('wa-tab-panel', { name: 'compose' }, [
				el('div', { class: 'sys-json' }, [copyButton(() => outputs.compose, 'Copy compose override'), composePre]),
			]),
			el('wa-tab-panel', { name: 'providers' }, [providersHost]),
			el('wa-tab-panel', { name: 'changes' }, [diffHost]),
		]),
	]);

	function recompute(): void {
		scheduled = false;
		let read: Record<string, unknown> = {};
		try {
			for (const form of forms) read = { ...read, ...form.read() };
			fault.hidden = true;
		} catch (cause) {
			fault.textContent = messageOf(cause);
			fault.hidden = false;
			return;
		}
		const result = composer.composeOutputs(read, providers, diag);
		outputs = result;
		envPre.textContent = result.env;
		composePre.textContent = result.compose;
		providersHost.replaceChildren(
			copyButton(() => outputs.providersFile, 'Copy providers.json'),
			jsonView(result.providersFile),
		);
		diffHost.replaceChildren(diffView(result.diff.map((row) => ({
			key: row.key,
			before: row.before,
			after: row.after,
			tags: [
				...(row.compare === 'cannot compare'
					? [rowTag('cannot compare', '', 'The diagnostics do not report it.')]
					: []),
				...(row.reach ? [rowTag('widens reach', 'warn')] : []),
			],
		}))));
		diffTab.textContent = result.diff.length === 0 ? 'Diff' : `Diff (${result.diff.length})`;
	}
	function schedule(): void {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(recompute);
	}

	// --- the settings form, one group per section
	const formHost = el('div', { class: 'sys-composer-form' });
	function renderForm(values: Readonly<Record<string, string>>, open: ReadonlySet<SettingSection>): void {
		clear(formHost);
		forms = [];
		for (const section of SECTIONS) {
			const schema = settingsSchema(section, values);
			const names = Object.keys(schema.properties ?? {});
			if (names.length === 0) continue;
			const form = schemaForm(schema, 'cfg-');
			seedInputs(form.node, 'cfg-', values);
			forms.push(form);
			const touched = names.filter((name) => values[name] !== undefined).length;
			formHost.append(el('wa-details', { class: 'sys-section', open: open.has(section) }, [
				el('span', { slot: 'summary' }, [
					el('span', { text: SECTION_WORDS[section] }),
					...(touched === 0 ? [] : [el('span', { class: 'sys-section-count', text: String(touched) })]),
				]),
				form.node,
			]));
		}
	}

	// --- the providers sub-form
	const providerList = el('div', { class: 'sys-provider-list' });
	function renderProviders(): void {
		clear(providerList);
		providers.forEach((draft, index) => {
			const current = (): ProviderDraft => providers[index] ?? draft;
			const update = (patch: Partial<ProviderDraft>): void => {
				providers[index] = { ...current(), ...patch };
				schedule();
			};
			const keyPath = providerInput(
				'Key file path',
				composer.keyPathOf(draft.key) ?? '',
				'An absolute path the server reads; the key never enters this page.',
				(value) => update({ key: composer.providerKey(current().key.mode, value) }),
			);
			keyPath.hidden = composer.keyPathOf(draft.key) === undefined;
			const remove = button({ label: 'Remove', variant: 'ghost', small: true });
			remove.classList.add('destructive');
			on(remove, 'click', () => {
				providers = providers.filter((_, at) => at !== index);
				renderProviders();
				schedule();
			});
			providerList.append(el('div', { class: 'sys-provider-card' }, [
				providerInput('Id', draft.id, 'Lower-case letters, digits, - and _.', (value) => update({ id: value })),
				providerSelect('Kind', draft.kind, [
					{ id: 'openai', label: 'OpenAI-compatible' },
					{ id: 'anthropic', label: 'Anthropic' },
				], (value) => update({ kind: value === 'anthropic' ? 'anthropic' : 'openai' })),
				providerInput(
					'Base URL',
					draft.baseUrl,
					'https://, or http:// on loopback or a private host.',
					(value) => update({ baseUrl: value }),
				),
				providerInput(
					'Models',
					draft.models.join(', '),
					'Comma-separated model ids.',
					(value) => update({ models: value.split(',').map((item) => item.trim()).filter((item) => item !== '') }),
				),
				providerInput(
					'Default model',
					draft.defaultModel ?? '',
					'One of the models.',
					(value) => update({ defaultModel: value === '' ? undefined : value }),
				),
				providerSelect('Key', draft.key.mode, composer.KEY_MODES, (value) => {
					const key = composer.providerKey(value, composer.keyPathOf(current().key) ?? '');
					update({ key });
					keyPath.hidden = composer.keyPathOf(key) === undefined;
				}),
				keyPath,
				el('div', { class: 'sys-provider-foot' }, [
					el('span', { text: 'No key is typed here: the file carries REPLACE_WITH_KEY or a path.' }),
					remove,
				]),
			]));
		});
	}
	const providerAdd = el(
		'div',
		{ class: 'sys-provider-add' },
		composer.PROVIDER_PRESETS.map((entry) => {
			const add = button({ label: `+ ${entry.label}`, small: true });
			on(add, 'click', () => {
				providers.push({ ...entry.draft, models: [...entry.draft.models] });
				renderProviders();
				schedule();
			});
			return add;
		}),
	);
	const providersSection = el('wa-details', { class: 'sys-section sys-providers-form' }, [
		el('span', { slot: 'summary', text: 'Model providers file' }),
		providerAdd,
		providerList,
	]);

	// --- presets: native radio tiles (the Users scope-tile pattern)
	function choose(next: ConfigPreset): void {
		providers = (next.providers ?? []).map((draft) => ({ ...draft, models: [...draft.models] }));
		const values = composer.applyPreset(seed, next);
		// The first section (reachability) and the sections the preset touches open; the rest stay folded.
		const open = new Set<SettingSection>(SECTIONS.slice(0, 1));
		for (const name of Object.keys(next.values)) {
			const section = settingOf(name)?.section;
			if (section !== undefined) open.add(section);
		}
		renderForm(values, open);
		renderProviders();
		providersSection.open = providers.length > 0;
		schedule();
	}
	const presetTiles = el(
		'div',
		{ class: 'sys-preset-tiles' },
		composer.PRESETS.map((entry, index) => {
			const box = el('input', {
				type: 'radio',
				name: 'sys-preset',
				value: entry.id,
				class: 'sys-preset-box sr-only',
				checked: index === 0,
			});
			on(box, 'change', () => {
				if (box.checked) choose(entry);
			});
			return el('label', { class: 'sys-preset' }, [
				box,
				el('span', { class: 'sys-preset-name', text: entry.label }),
				el('span', { class: 'sys-preset-hint', text: entry.explain }),
			]);
		}),
	);
	const presets = el('fieldset', { class: 'sys-presets' }, [
		el('legend', { class: 'sys-presets-legend', text: 'Start from a preset' }),
		presetTiles,
	]);

	const node = el('div', { class: 'sys-compose' }, [
		el('p', { class: 'sys-composer-apply' }, [
			el('span', { text: 'Apply by restarting with these values. Nothing is sent from this page.' }),
		]),
		presets,
		el('div', { class: 'sys-compose-grid' }, [
			el('section', { class: 'sys-compose-card', 'aria-label': 'Settings' }, [
				el('h3', { class: 'sys-compose-heading', text: 'Settings' }),
				formHost,
				providersSection,
			]),
			out,
		]),
	]);
	on(node, 'input', schedule);
	on(node, 'change', schedule);
	on(node, 'click', schedule);
	choose(composer.PRESETS[0]!);
	return node;
}
