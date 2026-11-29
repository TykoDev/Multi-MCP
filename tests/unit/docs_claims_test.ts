/**
 * What `README.md`, `docs/` and `AGENTS.md` claim about the tool surface, pinned to the code: every tool is named
 * somewhere, every stated tool count is the count the code defines, and the per-credential counts are what the code
 * composes for the default Compose stack. Reads every Markdown file, so pages can move or merge.
 */
import { assert, assertEquals } from '@std/assert';
import { walk } from '@std/fs/walk';
import {
	CATALOG,
	DEFAULT_SCOPES,
	type ExtensionActions,
	extensionTools,
	LibraryStore,
	libraryTools,
	type Scope,
	SCOPES,
	STACK_SCOPES,
	type ToolAvailability,
} from '@tykotech/mcp';
import { TOOL_GROUPS } from '../../packages/mcp/src/tool_groups.ts';

async function docs(): Promise<Array<[string, string]>> {
	const files: Array<[string, string]> = [['README.md', await Deno.readTextFile('README.md')]];
	for await (const entry of walk('docs', { exts: ['.md'], includeDirs: false })) {
		files.push([entry.path, await Deno.readTextFile(entry.path)]);
	}
	return files;
}

const library = libraryTools(new LibraryStore({ dataDir: 'tests/.scratch/never-created' }));

/** The extension tools composed when every service is configured; `agent_delegate` only with A2A peers. */
function extension(peers = true): ReturnType<typeof extensionTools> {
	const action = () => Promise.resolve({});
	return extensionTools(
		new Proxy({}, { get: (_, name) => peers || name !== 'agent_delegate' ? action : undefined }) as ExtensionActions,
	);
}

Deno.test('docs: every tool is named, and every stated tool count matches the code', async () => {
	const files = await docs();
	const counts: Record<string, number> = {
		'**N browser tools**': CATALOG.length,
		'**N tools**': CATALOG.length + library.length + extension().length,
		'N library tools': library.length,
		'N extension tools': extension().length,
	};
	const wrong: string[] = [];
	const stated = new Set<string>();
	for (const [path, text] of files) {
		for (const match of text.matchAll(/(\*\*)?(\d+) (browser |library |extension )?tools\b(\*\*)?/g)) {
			const bold = match[1] !== undefined && match[4] !== undefined;
			const kind = `${bold ? '**' : ''}N ${match[3] ?? ''}tools${bold ? '**' : ''}`;
			if (!(kind in counts)) continue;
			stated.add(kind);
			if (Number(match[2]) !== counts[kind]) wrong.push(`${path}: "${match[0]}", the code defines ${counts[kind]}`);
		}
	}
	assertEquals(wrong, []);
	assert(stated.has('**N browser tools**'), 'no file states the browser tool count');

	const text = files.filter(([path]) => path !== 'README.md').map(([, body]) => body).join('\n');
	const names = [...CATALOG, ...library, ...extension()].map((tool) => tool.name);
	assertEquals(names.length, counts['**N tools**']);
	assertEquals(names.filter((name) => !text.includes(name)), [], 'a callable tool is not named in docs/');
});

Deno.test('docs: the per-credential tool counts are what the code composes for the default Compose stack', async () => {
	// One line per paragraph, so a claim reads the same wherever the formatter wrapped it.
	const flat = async (path: string): Promise<string> => (await Deno.readTextFile(path)).replace(/\s+/g, ' ');
	const [reference, agents] = await Promise.all([flat('docs/reference/mcp.md'), flat('AGENTS.md')]);
	const stated = (path: string, text: string, pattern: RegExp): number => {
		const match = pattern.exec(text);
		assert(match !== null, `${path} no longer says ${pattern}`);
		return Number(match[1]);
	};
	// The default Compose stack: the data volume, ffmpeg, the image's unscoped net grant, a sandbox that is up and
	// clones, the database key (signed links), MCP Apps and the human handoff; no A2A peers.
	const stack: ToolAvailability = {
		persistence: true,
		recording: true,
		egress: true,
		headRouting: null,
		services: { sandbox: true },
		signedLinks: true,
		mcpApps: true,
		handoff: true,
		sandboxClone: true,
	};
	/** What a credential holding `scopes` sees in the flat list, as the server filters the composed tools. */
	const sees = (scopes: readonly Scope[], availability = stack, peers = false): number =>
		[...CATALOG, ...library, ...extension(peers)].filter((tool) =>
			(tool.scope === undefined || scopes.includes(tool.scope)) && (tool.available?.(availability) ?? true)
		).length;
	const code = {
		default: sees(DEFAULT_SCOPES),
		// A plain `docker run` names no TTK_DB_KEY_FILE, so signed links are off.
		withoutLinks: sees(DEFAULT_SCOPES, { ...stack, signedLinks: false }),
		stack: sees(STACK_SCOPES),
		every: sees(SCOPES),
	};
	assertEquals(
		{
			default: stated('mcp.md', reference, /\| Default grant \(no `scopes` named\) \| (\d+) \|/),
			withoutLinks: stated('mcp.md', reference, /signed links are off and the default grant sees (\d+)\./),
			stack: stated('mcp.md', reference, /\| `setup`'s `client` key \(the stack scopes\) \| (\d+) \|/),
			every: stated('mcp.md', reference, /\| Every scope \| (\d+) \|/),
		},
		code,
		'docs/reference/mcp.md',
	);
	assertEquals(
		{
			default: stated('AGENTS.md', agents, /A default key sees (\d+) in the default Compose stack/),
			withoutLinks: stated('AGENTS.md', agents, /\((\d+) in a plain `docker run` without `TTK_DB_KEY_FILE`/),
			stack: stated('AGENTS.md', agents, /`setup`'s `client` key \(the stack scopes\) sees (\d+);/),
			every: stated('AGENTS.md', agents, /every scope sees (\d+) \(`agent_delegate` appears only/),
		},
		code,
		'AGENTS.md',
	);
	// A listed peer adds `agent_delegate` to the two counts that hold `agent:invoke`, as both files say.
	assertEquals(
		[sees(DEFAULT_SCOPES, stack, true), sees(STACK_SCOPES, stack, true), sees(SCOPES, stack, true)],
		[code.default, code.stack + 1, code.every + 1],
	);
	assert(reference.includes('the two counts with `agent:invoke` grow by one'), 'mcp.md: the peer sentence');
	// AGENTS.md's totals, which the walk above (README.md and docs/) does not read.
	assertEquals(
		[
			stated('AGENTS.md', agents, /(\d+) tools: \d+ browser catalog tools/),
			stated('AGENTS.md', agents, /(\d+) browser catalog tools/),
			stated('AGENTS.md', agents, /(\d+) library tools/),
			stated('AGENTS.md', agents, /(\d+) extension tools/),
		],
		[CATALOG.length + library.length + extension().length, CATALOG.length, library.length, extension().length],
	);
	// The grouped list: one `use_<group>` entry tool per group.
	const entries = TOOL_GROUPS.map((group) => `use_${group}`);
	assertEquals([...reference.matchAll(/\| `(use_[a-z0-9]+)` \|/g)].map((match) => match[1]), entries, 'mcp.md table');
	const word = /list (\w+) `use_<group>` entry tools/.exec(agents)?.[1] ?? '';
	const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
	assertEquals(NUMBERS.indexOf(word), entries.length, `AGENTS.md says "${word}" entry tools`);
});
