# Connecting clients

How to connect an MCP client (over Streamable HTTP or stdio) or an A2A agent to Multi-MCP, and what to call first.
Prerequisite: a running server ([Installation](../getting-started/01-installation.md)). Every tool and the transports in
detail: [MCP reference](../reference/mcp.md).

| Transport            | Endpoint                                 | Credential                                          |
| -------------------- | ---------------------------------------- | --------------------------------------------------- |
| MCP, Streamable HTTP | `http://<host>:8787/mcp`                 | `Authorization: Bearer ttk_…` or `X-API-Key: ttk_…` |
| MCP, stdio           | `deno task stdio` / `multi-mcp stdio`    | none (scopes from `TTK_ANON_SCOPES`)                |
| A2A 1.0              | `/a2a` (JSON-RPC), `/a2a/v1` (HTTP+JSON) | Either header, a key with `agent:invoke`            |

## HTTP

The `client` key `setup` printed holds every scope the stack's features need. Give each client its own key with the
scopes it needs; `--save` adds it to `secrets/ttk_api_keys.json`, which the gateway reloads live:

```sh
deno task doctor --new-key my-client --scopes mcp:invoke,view:watch --save
```

**Claude Code**

```sh
claude mcp add --transport http multi-mcp http://127.0.0.1:8787/mcp --header "Authorization: Bearer ttk_<key>"
```

**Any Streamable HTTP client**

```json
{
	"mcpServers": {
		"multi-mcp": {
			"type": "http",
			"url": "http://127.0.0.1:8787/mcp",
			"headers": { "Authorization": "Bearer ttk_<key>" }
		}
	}
}
```

**A client or gateway that sends API keys as `X-API-Key`** — the same key, verified the same way, with the same scopes
and rate limit:

```sh
curl -H "X-API-Key: ttk_<key>" http://127.0.0.1:8787/api/v1/auth/me
```

Send one of the two headers. Both at once are accepted only when they carry the same key, and a `ttks_` sign-in token
goes only in `Authorization: Bearer`; anything else is `400 invalid-request`.

2025-era clients get a session that is told to re-list its tools after a deploy or a scope change
(`TTK_MCP_STATEFUL=false` turns sessions off). On those sessions and on stdio the list starts with one entry tool per
group (`use_browser`, `use_library`, `use_sandbox`, `use_agent`, `use_memory`, `use_a2ui`); calling one adds that
group's tools ([tool groups](../reference/mcp.md#tool-groups)). A client that does not re-list on `tools/list_changed`
needs `TTK_MCP_TOOL_GROUPS=false`.

## stdio

The client starts the server as a subprocess. `deno task stdio` opens the same `ttk.db` as `deno task dev` (providers,
sealed keys, browser secrets, memory), read once at start. Nobody authenticates on stdio.

```sh
claude mcp add multi-mcp -- deno task --cwd /absolute/path/to/multi-mcp stdio
```

```json
{
	"mcpServers": {
		"multi-mcp": { "command": "deno", "args": ["task", "--cwd", "/absolute/path/to/multi-mcp", "stdio"] }
	}
}
```

stdio callers hold `TTK_ANON_SCOPES` (default `mcp:invoke,view:watch,view:control,files:read`). Add what you need:

| Add                            | For                                                         |
| ------------------------------ | ----------------------------------------------------------- |
| `files:write`                  | Memory and library writes                                   |
| `agent:invoke`, `model:invoke` | The built-in model agent                                    |
| `sandbox:execute`              | Coding workspaces (needs `TTK_SANDBOX_URL`)                 |
| `task`, `evaluate`, `admin`    | `browser_run_task`, `browser_evaluate`, `browser_close_all` |

Not on stdio: live view, MCP Apps, event streams, recording, signed links, `browser_request_human`. The task grants
loopback network only, so `browser_head` is withheld and only local model providers are reachable. stdio reads
`secrets/` as your user ([permissions](../../secrets/README.md#permissions)).

## First calls

1. `tools/list`, then read `ttk://capabilities`: what is withheld and why. On a grouped connection, call `use_browser`.
2. `browser_navigate`, then `browser_get_state`. Pass element `index` and `state_token` to interaction tools.
3. After the page changes, read state again; a stale token answers `element-not-found`.
4. Wait with `browser_wait_for`, not by polling.

How sessions, files and the allowlist behave: [Browser sessions](../reference/mcp.md#browser-sessions).

| Client declares  | Effect                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| Sampling         | `browser_extract_content` and `browser_run_task` run on your model (`sampling.tools` gets tools). |
| Form elicitation | The seven destructive tools ask for confirmation; `browser_fill_secret` offers permitted secrets. |
| URL elicitation  | `browser_request_human` shows the live-view link to the user.                                     |
| MCP Apps         | `browser_live_view`, `a2ui_publish` and `sandbox_session_open` render live inside the host.       |

For MCP Apps, add the host's sandbox hostname to `TTK_ALLOWED_ORIGINS` and serve the gateway on an `https`
`TTK_PUBLIC_URL` the host can reach.
