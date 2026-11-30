/// <reference lib="deno.ns" />
/**
 * System › MCP › Connect (run system-ux-fixes): the endpoint a client dials and the snippets it is given — the
 * Streamable HTTP transport, the bearer credential as a placeholder (never a key), and no legacy SSE.
 */
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { clientSnippets, KEY_PLACEHOLDER, mcpEndpoint } from './system_connect.ts';

const PAGE = 'https://mcp.example.test';

Deno.test('system connect: the endpoint is /mcp under TTK_PUBLIC_URL, prefix kept', () => {
	assertEquals(mcpEndpoint('https://mcp.hq.example.eu', PAGE), 'https://mcp.hq.example.eu/mcp');
	assertEquals(mcpEndpoint('https://mcp.hq.example.eu/', PAGE), 'https://mcp.hq.example.eu/mcp');
	assertEquals(mcpEndpoint('https://example.eu/gateway', PAGE), 'https://example.eu/gateway/mcp');
	assertEquals(mcpEndpoint('http://127.0.0.1:8787', PAGE), 'http://127.0.0.1:8787/mcp');
});

Deno.test('system connect: a wildcard, unparsable or non-http public URL falls back to the page origin', () => {
	for (const value of [undefined, '', 'not a url', 'http://0.0.0.0:8787', 'http://[::]:8787', 'ftp://example.eu']) {
		assertEquals(mcpEndpoint(value, PAGE), `${PAGE}/mcp`, String(value));
	}
});

Deno.test('system connect: every snippet names the endpoint and Streamable HTTP, and carries no key', () => {
	const endpoint = 'https://mcp.hq.example.eu/mcp';
	const snippets = clientSnippets(endpoint);
	assertEquals(snippets.map((snippet) => snippet.id), ['claude-code', 'vscode', 'json', 'curl', 'stdio']);
	for (const snippet of snippets.filter((entry) => entry.id !== 'stdio')) {
		assertStringIncludes(snippet.text, endpoint, snippet.id);
		assertStringIncludes(snippet.text, `Bearer ${KEY_PLACEHOLDER}`, snippet.id);
		// The gateway serves no legacy HTTP+SSE transport: no snippet may point a client at it.
		assert(!/"sse"|--transport sse|\/sse\b/.test(snippet.text), `${snippet.id} names sse`);
		// Only the placeholder: nothing that looks like a minted key.
		assert(!/ttk_[A-Za-z0-9]{8,}/.test(snippet.text), `${snippet.id} carries a key`);
	}
	assertStringIncludes(snippets[0]!.text, '--transport http');
	assertEquals(JSON.parse(snippets[1]!.text).servers['multi-mcp'].type, 'http');
	assertEquals(JSON.parse(snippets[2]!.text).mcpServers['multi-mcp'].headers, {
		Authorization: `Bearer ${KEY_PLACEHOLDER}`,
	});
	assertStringIncludes(snippets[3]!.text, 'Accept: application/json, text/event-stream');
	assert(!snippets[4]!.text.includes('Bearer'), 'stdio takes no key');
});
