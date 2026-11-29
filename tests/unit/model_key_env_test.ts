/**
 * The model-key names — `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `TTK_MODEL_API_KEY` — are blanked for every child the
 * server spawns (`CHILD_ENV_BLANKED`), refused in every shipped grant (rule T6), and never read by the server. The
 * container tier proves the blanks in a real Chromium environ.
 */
import { assert, assertEquals } from '@std/assert';
import { walk } from '@std/fs/walk';
import { CHILD_ENV_BLANKED, childEnvOverrides } from '@tykotech/mcp';
import { PROVIDER_KEY_VARIABLE } from '../../scripts/check_tasks.ts';

const MODEL_KEY_NAMES = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'TTK_MODEL_API_KEY'] as const;

// Each model-key name being blanked for children (`ownership_test.ts`) and refused by rule T6 (`check_tasks_test.ts`)
// is pinned where that rule lives; this file holds what neither does: the blank list and T6 agree on the spelling.
Deno.test('model-key names: T6 matches exactly the blanked names that are provider keys, by the same spelling', () => {
	for (const name of MODEL_KEY_NAMES) {
		assertEquals(childEnvOverrides()[name], '', `${name} is blanked`);
		assert(PROVIDER_KEY_VARIABLE.test(name), `${name} matches T6's provider-key spelling`);
	}
	for (const own of CHILD_ENV_BLANKED.filter((name) => name.startsWith('TTK_') && name !== 'TTK_MODEL_API_KEY')) {
		assert(!PROVIDER_KEY_VARIABLE.test(own), `${own} is a gateway secret the tasks may grant, not a provider key`);
	}
});

Deno.test('model-key names: the only mention in server code under packages/ is the blank list', async () => {
	// The vendored stack is included on purpose: a browser-side read would be the leak the blanks exist for.
	const mentions: string[] = [];
	for await (const entry of walk('packages', { exts: ['.ts'], includeDirs: false, skip: [/[\\/]dist[\\/]/] })) {
		if (entry.name.endsWith('_test.ts')) continue;
		const text = await Deno.readTextFile(entry.path);
		for (const name of MODEL_KEY_NAMES) {
			if (text.includes(name)) mentions.push(`${entry.path.replaceAll('\\', '/')}:${name}`);
		}
	}
	assertEquals(mentions.sort(), MODEL_KEY_NAMES.map((name) => `packages/mcp/src/registry.ts:${name}`));
});
