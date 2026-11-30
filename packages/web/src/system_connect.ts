/**
 * System › MCP › Connect: how an MCP client reaches this gateway — the exact endpoint (from `TTK_PUBLIC_URL`), the
 * transport it speaks, the credential it takes, and a ready configuration for the common clients.
 *
 * The facts are the gateway's own (`docs/reference/mcp.md` § Transports): `/mcp` speaks **Streamable HTTP** only —
 * stateless per request, with `Mcp-Session-Id` sessions for 2025-era clients — and never the legacy HTTP+SSE transport
 * (`/sse` plus a message endpoint); stdio is a local subprocess. The credential is one of the gateway's own bearer keys
 * holding `mcp:invoke`; there is no OAuth flow. No key is ever shown here: every snippet carries the `ttk_<your-key>`
 * placeholder and the panel links to Users, where a key is minted and shown once.
 */
import { el } from './dom.ts';
import { SYSTEM_GLYPHS as G } from './system_facts.ts';
import { button, copyButton, panel, tag } from './ui.ts';

type Navigate = (route: string) => void;

/** The placeholder every snippet carries in place of a key — never a real one. */
export const KEY_PLACEHOLDER = 'ttk_<your-key>';

/** The name the snippets register the server under. */
const SERVER_NAME = 'multi-mcp';

/**
 * The MCP endpoint a client dials: `/mcp` under the public URL (`TTK_PUBLIC_URL`). A wildcard bind is no address a
 * client can use, so this page's own origin stands in for it.
 */
export function mcpEndpoint(publicUrl: string | undefined, pageOrigin: string): string {
	const parsed = publicUrl === undefined ? null : URL.parse(publicUrl);
	if (
		parsed === null || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
		parsed.hostname === '0.0.0.0' || parsed.hostname === '[::]'
	) {
		return new URL('/mcp', pageOrigin).href;
	}
	// Relative to the public URL's path with a trailing slash, so a gateway published under a prefix keeps it.
	return new URL('mcp', `${parsed.origin}${parsed.pathname.replace(/\/?$/, '/')}`).href;
}

/** One client's configuration: a tab's name, where it goes, and the text to paste. */
export interface ClientSnippet {
	readonly id: string;
	readonly label: string;
	readonly where: string;
	readonly text: string;
}

/** The ready configurations for `endpoint`, each with the key placeholder. */
export function clientSnippets(endpoint: string): ClientSnippet[] {
	const auth = `Bearer ${KEY_PLACEHOLDER}`;
	const json = (value: unknown): string => JSON.stringify(value, null, 2);
	return [
		{
			id: 'claude-code',
			label: 'Claude Code',
			where: 'Run in a terminal; --transport http is Streamable HTTP.',
			text: `claude mcp add --transport http ${SERVER_NAME} ${endpoint} --header "Authorization: ${auth}"`,
		},
		{
			id: 'vscode',
			label: 'VS Code',
			where: '.vscode/mcp.json in the workspace (or the user mcp.json).',
			text: json({ servers: { [SERVER_NAME]: { type: 'http', url: endpoint, headers: { Authorization: auth } } } }),
		},
		{
			id: 'json',
			label: 'Cursor and others',
			where: 'The mcpServers file of Cursor, Windsurf and other Streamable HTTP clients.',
			text: json({ mcpServers: { [SERVER_NAME]: { type: 'http', url: endpoint, headers: { Authorization: auth } } } }),
		},
		{
			id: 'curl',
			label: 'curl',
			where: 'A one-shot check: lists the tools this key is served (stateless, no initialize needed).',
			text: [
				`curl -sS ${endpoint} \\`,
				`  -H 'Authorization: ${auth}' \\`,
				`  -H 'Content-Type: application/json' \\`,
				`  -H 'Accept: application/json, text/event-stream' \\`,
				`  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
			].join('\n'),
		},
		{
			id: 'stdio',
			label: 'stdio (local)',
			where: 'A checkout on the client machine; no key — scopes come from TTK_ANON_SCOPES.',
			text: `claude mcp add ${SERVER_NAME} -- deno task --cwd /absolute/path/to/multi-mcp stdio`,
		},
	];
}

/** A labelled value in mono with its copy button. */
function copyRow(key: string, value: string, explain: string): HTMLElement {
	return el('div', { class: 'sys-connect-row' }, [
		el('span', { class: 'sys-connect-key', text: key }),
		el('span', { class: 'sys-connect-value' }, [
			el('code', { class: 'mono', text: value }),
			copyButton(() => value, `Copy ${key.toLowerCase()}`),
		]),
		el('span', { class: 'sys-connect-hint', text: explain }),
	]);
}

/** A labelled set of words, no copy (the transport facts). */
function factRow(key: string, values: Node[], explain: string): HTMLElement {
	return el('div', { class: 'sys-connect-row' }, [
		el('span', { class: 'sys-connect-key', text: key }),
		el('span', { class: 'sys-connect-value' }, values),
		el('span', { class: 'sys-connect-hint', text: explain }),
	]);
}

/**
 * The Connect panel: endpoint, transport and authentication as rows, then one tab per client with its snippet. The
 * endpoint comes from the diagnostics' `publicUrl`; until they answer, the page's own origin stands in.
 */
export function connectPanel(publicUrl: string | undefined, navigate: Navigate): HTMLElement {
	const endpoint = mcpEndpoint(publicUrl, location.origin);
	const snippets = clientSnippets(endpoint);
	const keys = button({ label: 'Create an API key', small: true });
	keys.addEventListener('click', () => navigate('#/users'));
	const tabs = el('wa-tab-group', { class: 'sys-connect-tabs' }, [
		...snippets.map((snippet) => el('wa-tab', { panel: `connect-${snippet.id}`, text: snippet.label })),
		...snippets.map((snippet) =>
			el('wa-tab-panel', { name: `connect-${snippet.id}` }, [
				el('p', { class: 'sys-connect-where', text: snippet.where }),
				el('div', { class: 'sys-json' }, [
					copyButton(() => snippet.text, `Copy the ${snippet.label} configuration`),
					el('pre', { class: 'code', text: snippet.text }),
				]),
			])
		),
	]);
	const node = panel('Connect a client', G.connect, [
		el('div', { class: 'sys-connect-facts' }, [
			copyRow('Endpoint', endpoint, 'The MCP server URL, from TTK_PUBLIC_URL. Point every HTTP client here.'),
			factRow(
				'Transport',
				[tag('Streamable HTTP', undefined, 'accent'), tag('type: http'), tag('POST · GET · DELETE')],
				'Stateless per request; 2025-era clients get an Mcp-Session-Id session. The legacy HTTP+SSE transport ' +
					'(/sse) is not served: choose streamable-http (or http) in the client, never sse.',
			),
			copyRow(
				'Authorization',
				`Bearer ${KEY_PLACEHOLDER}`,
				'Send it on every request. The key needs the mcp:invoke scope; a missing or invalid key answers 401, ' +
					'one without the scope 403. There is no OAuth flow.',
			),
		]),
		tabs,
	], [keys]);
	// The full width of the MCP tab's grid, above Tool access and Events.
	node.classList.add('sys-connect-panel');
	return node;
}
