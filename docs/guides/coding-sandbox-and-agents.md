# Coding sandbox and agents

How to use the coding sandbox, run agent tasks, configure model providers, and work with SlopLord, agent memory, A2A and
A2UI surfaces. The routes: [API endpoints › Agents and A2A](../reference/api-endpoints.md#agents-and-a2a); the tools:
[MCP reference › Extension tools](../reference/mcp.md#extension-tools).

The default Compose stack runs the coding sandbox and the agents, and the `client` key and `admin` account `setup`
creates hold their scopes. A key you mint yourself needs them named:

```sh
deno task doctor --new-key coder --save \
  --scopes mcp:invoke,sandbox:execute,agent:invoke,model:invoke,a2ui:publish,files:read,files:write
```

```mermaid
flowchart LR
  C[Caller] -->|A2A, REST, agent_* tools, Agents screen| RT[Task runtime]
  RT -->|tool task| T[MCP tools<br/>caller's scopes]
  RT -->|text task| BA[Built-in model agent]
  RT -->|delegation| PEER[A2A peer]
  BA --> LLM[Model provider]
  BA --> T
  T --> SB[Sandbox cages]
```

## Coding sandbox

The `sandbox` service runs beside the gateway with no published port, reachable only on an internal network, with
workspaces in the `ttk-code` volume. Outside Compose, set `TTK_SANDBOX_URL` and `TTK_SANDBOX_TOKEN_FILE` on the gateway.
Each command runs in a fresh cage ([isolation](../concepts/security-model.md#coding-workspaces)) with a private home
where package caches persist; `/tmp` is emptied per command and output is kept up to 1 MiB.

| Tool                            | Does                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `sandbox_create`                | New git workspace from up to 64 text files (256 KiB), or from a file-share folder.          |
| `sandbox_clone`                 | Workspace from git: `url` on an allowed host, or an operator `remote` id.                   |
| `sandbox_list`                  | Your workspaces, or one workspace's files.                                                  |
| `sandbox_read`, `sandbox_write` | UTF-8 files up to 256 KiB.                                                                  |
| `sandbox_exec`                  | A shell command (default 5 min, max 15). `network: "registries"` allows package registries. |
| `sandbox_diff`                  | Patch against the initial commit, new files included.                                       |
| `sandbox_session_*`             | A live line-mode shell (one per workspace; 30 min idle, 4 h total).                         |
| `sandbox_delete`                | Delete a workspace (asks for confirmation).                                                 |

- **Network.** Cages have only loopback. Registries mode allows HTTPS to npm, JSR/Deno, PyPI, crates.io and the Go
  proxy, on public addresses only, and only when the TLS handshake names the same host.
- **Clones.** Public clones from `TTK_SANDBOX_GIT_HOSTS` (Compose: GitHub, GitLab, Bitbucket, Codeberg). Credentialed
  remotes go in `secrets/ttk_git_remotes` (`[{ "id", "url", "username"?, "token"? }]`; restart the sandbox after an
  edit); the credential never enters a cage. https only; no hooks or submodules.
- **Budgets.** 1.5 GiB per workspace, 6 GiB per owner, 1 GiB free space kept; over budget, only cleanup works.
- **Ownership.** A workspace belongs to its creator; others get not-found. 128 per principal.
- **Fair share.** One owner holds at most 2 live shells and 1 running command or diff (4 more queue); past that the
  sandbox answers `busy`.
- **Docker backend.** Hosts that forbid unprivileged user namespaces can run one hardened container per workspace with
  `docker-compose.sandbox-docker.yml` ([overlay](../reference/docker-reference.md#overlays)). **It gives the sandbox
  service the Docker socket, which is root on the host.**

With MCP Apps, `sandbox_session_open` shows a terminal under the tool call: **Attach** streams the shell's output and
lets the person type lines into it.

## Agent tasks

One owner-isolated runtime serves A2A, `/api/v1/agent/tasks`, the `agent_*` tools and the Agents screen.

| Kind       | Started by                                                 | Runs                                    |
| ---------- | ---------------------------------------------------------- | --------------------------------------- |
| Tool       | A2A `data` part `{ tool, arguments }`, or `agent_run_tool` | One MCP tool with the caller's scopes.  |
| Text       | A2A `text` part, `POST /api/v1/agent/tasks`, Agents screen | The built-in model agent (or SlopLord). |
| Delegation | `agent_delegate`, or a peer chosen on the Agents screen    | A message to an A2A peer.               |

States: `SUBMITTED` → `WORKING` → `COMPLETED` / `FAILED` / `CANCELED` / `REJECTED`, with `INPUT_REQUIRED` while a task
waits for its owner's [approval](#sloplord). Limits: 256 tasks kept (32 per owner), 4 running (2 per owner), text and
delegation tasks `TTK_AGENT_TASK_TIMEOUT_S` (600 s), finished tasks kept `TTK_AGENT_TASK_RETENTION_S` (24 h). Each task
keeps a bounded run log (`GET /api/v1/agent/tasks/{id}/log`, [shape](../reference/api-endpoints.md#agents-and-a2a)), and
`GET /api/v1/agent/tasks?workspace_id=<id>` lists the tasks that name one workspace. With `TTK_DATA_DIR` tasks and their
logs persist; unfinished ones come back failed after a restart, and a pending approval ends.

## Model providers

The built-in model agent runs text tasks inside the gateway: it sends the prompt to a provider, runs each tool the model
calls with the caller's current scopes, and stops when the model answers.

| `kind`      | Request                                                                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai`    | `POST {base_url}/chat/completions` with `Authorization: Bearer`; `/v1` is added to a bare origin (OpenAI-compatible: OpenAI, Ollama, vLLM, OpenRouter, …). |
| `anthropic` | `POST {base_url}/messages` with `x-api-key`; `/v1` is added unless `base_url` ends in it.                                                                  |

**Add one in the web app** (System › Agents › **Add provider**). Or seed them from a file: write
`secrets/ttk_model_providers.json` and mount it with a `docker-compose.override.yml` of your own:

```yaml
services:
  multi-mcp:
    environment:
      TTK_MODEL_PROVIDERS_FILE: /run/secrets/ttk_model_providers
    secrets: [ttk_model_providers]
secrets:
  ttk_model_providers:
    file: ./secrets/ttk_model_providers.json
```

```json
{
	"version": 1,
	"default": "openai-main",
	"providers": [
		{
			"id": "openai-main",
			"kind": "openai",
			"base_url": "https://api.openai.com/v1",
			"models": ["gpt-4.1", "text-embedding-3-small"],
			"api_key": "sk-…",
			"max_tokens_param": "max_completion_tokens"
		},
		{ "id": "ollama", "kind": "openai", "base_url": "http://127.0.0.1:11434/v1", "models": ["llama3.1"] }
	]
}
```

The file is copied in once; afterwards the database is the source (`ttk seed --force --only providers` re-copies).

| Field                                            | Rule                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                                             | `^[a-z][a-z0-9_-]{0,31}$`                                                                                                                        |
| `kind`                                           | `openai` or `anthropic` (which needs a key)                                                                                                      |
| `base_url`                                       | `https:` anywhere; `http:` to loopback; `http:` to a private host or service name with `allow_http`, a key included.                             |
| `models`, `default_model`                        | 1–64 model names; the default is a chat model, the first one when omitted.                                                                       |
| `embedding_models`                               | Which of `models` embed (agent memory only, never a task or the default); omitted, those named `embed`, `bge`, `gte`, `e5`, `minilm` or `mpnet`. |
| `api_key` / `api_key_file`                       | One or the other (`api_key_file` an absolute path); sealed in the database for `base_url`'s host only. Needs `TTK_DB_KEY_FILE`.                  |
| `headers`                                        | ≤8 non-credential headers; `host` is refused.                                                                                                    |
| `max_tokens_param`                               | `max_tokens` (default) or `max_completion_tokens`.                                                                                               |
| `max_steps`, `max_output_tokens`, `token_budget` | Defaults 24, 4096, 400 000.                                                                                                                      |

`http:` off loopback sends the key unencrypted, and the start-up log warns; `http:` to a public or link-local address is
refused whatever the flag. A text task may name `provider` (and `model`); without one it uses the agent's own default
model, else the default provider for a caller holding `model:invoke`, else fails with `-32004`. Never put a key in the
environment: the server does not read `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `TTK_MODEL_API_KEY`.

## SlopLord

The built-in coding agent: always present, nothing to configure. It runs on the built-in model agent with a fixed prompt
(create or reuse a workspace, write files, run commands, iterate until tests pass) and a fixed tool list (sandbox,
memory and file-share tools; `a2ui_*` too when its A2UI switch is on), each still filtered by your scopes. It may also
remove a workspace with `sandbox_delete`, but only with your approval: the task pauses in `INPUT_REQUIRED` and the
Agents chat shows **Approve** / **Deny permission** (or `POST /api/v1/agent/tasks/{id}/permission`). A denial, five
minutes without an answer, or a cancel leaves the workspace in place, and the agent is told so. It needs the coding
sandbox, a reachable default model provider, and `agent:invoke`, `model:invoke`, `mcp:invoke` and `sandbox:execute`
(`files:*` for share and memory). Reach it as its own A2A agent (`/a2a/agents/sloplord`), with
`metadata: { "agent": "sloplord" }` on `/a2a`, `{ "message", "agent": "sloplord" }` on `POST /api/v1/agent/tasks`, or
**SlopLord (coding)** on the Agents screen.

## Agent memory

An owner-scoped vector store in `ttk.db` (needs `TTK_DATA_DIR`): `memory_save` (`files:write`; up to 32 items
`{ id?, text, metadata? }`, creates the collection), `memory_search` (best matches first, optional metadata filter),
`memory_list` (your collections and the default embedder) and `memory_delete` (items, or the whole collection; asks).
The default embedder `builtin:lexical-512` is offline and matches shared words. For semantic search, list an embedding
model (e.g. `text-embedding-3-small`, `openai/text-embedding-3-large`) on a provider and make it the default in System ›
Agents › **Agent memory** (or `PUT /api/v1/system/memory`). Any provider's embedding models are offered, whatever its
`kind`: the gateway calls OpenAI-shaped `POST {base_url}/embeddings` with `Authorization: Bearer`. A model is an
embedding model when `embedding_models` lists it, or by its name when that field is omitted; the editor's **embedding**
toggle sets it. Embedding models are never offered to a task or as a default model. A collection keeps the embedder it
was created with. System › Diagnostics › **Model provider** checks an embedding model with one embedding.

## A2A

```sh
curl -s http://127.0.0.1:8787/a2a \
  -H "Authorization: Bearer ttk_…" -H "A2A-Version: 1.0" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"SendMessage","params":{"message":{"messageId":"m-1","role":"ROLE_USER",
       "parts":[{"data":{"tool":"browser_navigate","arguments":{"url":"https://example.com"}}}]}}}'
```

- Read `/.well-known/agent-card.json`, then send JSON-RPC to `/a2a` or HTTP+JSON under `/a2a/v1`
  ([routes](../reference/api-endpoints.md#agents-and-a2a)). A `data` part runs one MCP tool; a `text` part runs the
  built-in model agent. The extended card lists one skill per tool the caller could run.
- A repeated `messageId` returns the original task. Streams end after 30 minutes; ending a stream never cancels the
  task.
- **Push notifications** are off unless `TTK_A2A_PUSH_ALLOWED_HOSTS` lists webhook hosts (`https:` only, never private
  addresses).
- **Peers.** `TTK_AGENT_PEERS_FILE` lists other A2A agents for `agent_delegate`, `agent_peers` and the Agents screen;
  without it `agent_delegate` is absent. No peer ships with the stack: write the file, mount the peer's bearer token as
  a file secret beside it, and point the gateway at it ([secrets/README.md](../../secrets/README.md#a2a-peers)):

  ```json
  [{ "id": "reviewer", "url": "https://reviewer.example.com", "token_file": "/run/secrets/reviewer_token" }]
  ```

  The token is the peer's own API key for this gateway, scoped there to what you want delegated. Every local owner
  reaches a peer with the same token, so a delegated tool call is restricted
  ([delegation](../reference/mcp.md#extension-tools)). A peer's agent card must name the origin it is dialled at.

## A2UI surfaces

Small declarative UIs owned by their publisher, shown with their workspace (Sessions › Workspaces › **Surfaces**), in
Resources › Surfaces and, with MCP Apps, under the tool call (**Follow live** keeps it current). Publish one A2UI v0.9
message at a time with `a2ui_publish`; `workspaceId` (optional, a `sandbox_create` workspace id) links the surface to a
workspace, and `PATCH /api/v1/a2ui/surfaces/{id}` with `{ "workspaceId": <id> | null }` attaches or detaches it later
(what **Attach here** and **Detach from this workspace** send):

```json
{ "version": "v0.9", "createSurface": { "surfaceId": "build", "catalogId": "https://tykotech.eu/a2ui/catalog/v0.9" } }
```

```json
{
	"version": "v0.9",
	"updateComponents": {
		"surfaceId": "build",
		"components": [
			{ "id": "root", "component": "Column", "children": ["title"] },
			{ "id": "title", "component": "Text", "text": "Ready to deploy", "variant": "h2" }
		]
	}
}
```

Components: `Column`, `Row`, `List`, `Card`, `Tabs`, `Modal`, `Divider`, `Text`, `Image`, `Icon`, `Video`,
`AudioPlayer`, `Button`, `TextField`, `CheckBox`, `Slider`, `DateTimeInput`, `ChoicePicker`, `Html` (rendered in a
sandboxed iframe, no scripts). Media are `data:` URLs or `ttk://share/` paths, never remote URLs. Buttons act only
through `cancelTask` or operator actions declared in `TTK_A2UI_ACTIONS`. Limits: 256 components, 32 surfaces per owner.

A text, label or title may be computed on the page with the catalog functions `formatString` and `formatNumber`:
`{ "call": "formatString", "args": { "value": "${/number} = ${/roman/${/number}}" } }` reads the data model by JSON
pointer, nested expressions first, so a table in the model works as a lookup; `\${` is a literal `${`. Nothing else is
evaluated. A message may also arrive as JSON text, without `version` or `catalogId`, or naming the A2UI basic catalog
(`https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json` or `…/v0_9/basic_catalog.json`). A refusal names the
field (`message.createSurface.catalogId: …`) or the cause.

## Troubleshooting

| Symptom                                                                                   | Fix                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sandbox` never healthy; `sandbox_*` tools missing                                        | `docker compose logs sandbox`. The host must allow unprivileged user namespaces, or use the Docker backend.                                                                                                                                                           |
| `bwrap: Failed to make / slave: Permission denied`, or `unable to apply apparmor profile` | An AppArmor host (Ubuntu, Debian): `deno task setup --only apparmor`, or load the profile by hand ([how](../reference/docker-reference.md#sandbox-apparmor-profile)).                                                                                                 |
| `sandbox_*` tools withheld                                                                | `tools_withheld` says why: grant `sandbox:execute`, or the sandbox is unreachable.                                                                                                                                                                                    |
| `-32004 Text execution requires a model provider`                                         | Add a provider with a default and grant `model:invoke`.                                                                                                                                                                                                               |
| Saving a key: `409 conflict`                                                              | `TTK_DB_KEY_FILE` is not set: run `deno task setup` and restart.                                                                                                                                                                                                      |
| Edited providers file has no effect                                                       | The database is the source: `ttk seed --force --only providers`, then restart.                                                                                                                                                                                        |
| `memory_*` tools missing                                                                  | Set `TTK_DATA_DIR`; grant `files:read` / `files:write`.                                                                                                                                                                                                               |
| A LAN host (a model provider) unreachable from the stack                                  | Docker's address pool ran out and handed a network your LAN's range (`docker network inspect multi-mcp_sandbox-egress`). Pin `default` and `sandbox-egress` to free subnets in your `docker-compose.override.yml` ([how](../reference/docker-reference.md#overlays)). |
