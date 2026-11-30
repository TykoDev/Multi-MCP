# Functionality, capabilities and purpose

The inventory of what Multi-MCP (`multi-mcp` 0.2.0) actually does, derived from the code: the tool catalog
(`packages/mcp/src/catalog/`, `library_tools.ts`, `extension_tools.ts`), the gateway's routes (`packages/gateway/src/`),
the web app's router (`packages/web/src/app.ts`), the CLI (`packages/cli/mod.ts`), the sandbox service
(`packages/sandbox/`) and the agent runtime (`packages/agents/`). Every entry names where it is implemented. Where the
documentation or changelog says something the code does not do, it is flagged under
[Gaps and partial implementations](#gaps-and-partial-implementations) and [Discrepancies](#discrepancies).

The exact parameters of every tool are in the [MCP reference](../reference/mcp.md); every route is in
[API endpoints](../reference/api-endpoints.md); how the parts fit together is in the
[architectural overview](architectural-overview.md) and its three diagrams
([logic flow](../assets/diagrams/logic-flow.svg), [data flow](../assets/diagrams/data-flow.svg),
[resource flow](../assets/diagrams/resource-flow.svg)).

## Application purpose

**Multi-MCP gives AI assistants a real, server-side, sandboxed Chromium browser they drive through MCP tools, and gives
the people supervising them a live view of that same browser in which they can watch and take over.** Around the browser
it adds a private coding sandbox, an agent runtime (a built-in model agent, a coding agent and A2A 1.0
interoperability), a file and prompt library, a vector memory, and an encrypted state database — all behind one
credential and scope model.

The problem it solves: an assistant that needs to browse, fill forms, download files or write and test code otherwise
needs a browser and a shell on someone's own machine, unsupervised. Multi-MCP moves both into isolated containers, keeps
credentials out of the model's sight, and lets a person step in (a CAPTCHA, a sign-in, a decision) without breaking the
model's session.

Target users:

- **MCP clients and the models behind them** (Claude Code, Claude Desktop, any Streamable HTTP or stdio client), which
  call the tools.
- **Operators and administrators**, who deploy the stack, manage accounts, keys, model providers and settings in the web
  app.
- **Supervisors**, people who watch sessions live, take control, record, and answer the agents' approval requests.
- **Other agents**, which reach the server over A2A 1.0.

Primary use cases:

1. **Browser automation for a model:** navigate, perceive the page as an indexed element table, act on elements, read
   network and console logs, download and print files.
2. **Human-in-the-loop browsing:** watch a model's browser live, take control with an exclusive lock, hand back, record
   a WebM video.
3. **Credentials without exposure:** let a model type a stored password by name on the domains it is pinned to, never
   seeing the value.
4. **Coding in a sandbox:** create or clone a git workspace, write files, run commands in a fresh network-less cage,
   diff, open a live shell.
5. **Agent tasks:** run a tool or a text prompt as an owner-isolated background task, on a configured model provider or
   the SlopLord coding agent, with approvals for destructive steps.
6. **Agent interoperability:** expose the server as an A2A 1.0 agent and delegate to A2A peers.
7. **Shared knowledge:** keep files, skills, prompt templates and a vector memory that models read through tools,
   resources and MCP prompts.
8. **Administration:** manage accounts, API keys, scopes, origins, model providers and agent settings, and inspect the
   running configuration.

## Capability map

| #  | Feature                        | Capability                                                                                                                         | Purpose                                                 | Primary users                    | Implementation location                                                                                                                                                            |
| -- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1  | Browser navigation             | Load URLs, go back, wait for navigation/selector/text/network idle/download/dialog/state change                                    | Move the model's browser                                | MCP clients                      | `packages/mcp/src/catalog/navigation.ts`, `tools/`                                                                                                                                 |
| 2  | Page perception                | Indexed element table with `state_token`, find/rank elements, hit-test, frames, locators, HTML, screenshot, a11y tree, performance | Let a model see and address the page                    | MCP clients                      | `catalog/perception.ts`, `catalog/media.ts`, `find.ts`, `hittest.ts`, `locators.ts`, `ax_tree.ts`, `packages/browser/src/dom/`                                                     |
| 3  | Page interaction               | Click, double/right click, hover, type, key, fill, select, upload, drag, scroll, dialogs                                           | Act on the page                                         | MCP clients                      | `catalog/interaction.ts`, `page_actions.ts`                                                                                                                                        |
| 4  | Model-borrowing tools          | `browser_extract_content`, `browser_run_task` through MCP sampling                                                                 | Page Q&A and autonomous tasks on the client's own model | MCP clients                      | `packages/mcp/src/agent.ts`                                                                                                                                                        |
| 5  | Page JavaScript                | `browser_evaluate` (1 s, 64 KiB, audited)                                                                                          | Escape hatch for what tools cannot do                   | MCP clients (`evaluate`)         | `page_eval.ts`, `audit.ts`                                                                                                                                                         |
| 6  | Browser sessions               | Create, list, close, tabs, viewport/locale/UA options, idle reaper, owner isolation, profiles, storage states                      | Isolated, long-lived browsers per caller                | MCP clients, admins              | `packages/mcp/src/registry.ts`, `catalog/session.ts`                                                                                                                               |
| 7  | Files and downloads            | Downloads, session files, PDF, signed no-bearer links, server-side `HEAD`, file policy                                             | Get artifacts out of the browser                        | MCP clients                      | `catalog/files.ts`, `files.ts`, `head.ts`, `packages/gateway/src/signed_links.ts`                                                                                                  |
| 8  | Network and console inspection | Request log, HAR 1.2 export, console log, event stream                                                                             | Debug what the page did                                 | MCP clients                      | `catalog/inspection.ts`, `network_log.ts`, `events.ts`, `packages/gateway/src/eventstream.ts`                                                                                      |
| 9  | Browser secrets                | `<secret>name</secret>` in type/fill, `browser_fill_secret`, origin pinning, redaction, audit                                      | Type credentials the model never sees                   | Operators, MCP clients           | `packages/mcp/src/secrets.ts`, `packages/gateway/src/secrets.ts`, `vault.ts`                                                                                                       |
| 10 | Navigation allowlist           | `TTK_ALLOWED_DOMAINS` enforced in the server and inside Chromium; `scope=all` disables WebRTC                                      | Keep the browser on approved sites                      | Operators                        | `packages/browser/src/security/`, `packages/browser/src/browser/webrtc_lockdown.ts`, `packages/mcp/src/head.ts`                                                                    |
| 11 | Live view                      | Ticket-gated WebSocket JPEG screencast, mouse/keyboard/wheel/IME input, tabs, address bar, highlight                               | Let people watch and drive                              | Supervisors                      | `packages/gateway/src/liveview.ts`, `tickets.ts`, `packages/wire/src/messages.ts`, `packages/web/src/viewer*.ts`                                                                   |
| 12 | Takeover lock and handoff      | Exclusive control lock; `browser_request_human` link; tools answer `human-has-control`                                             | Safe human intervention                                 | Supervisors, MCP clients         | `registry.ts` (`assertUnlocked`), `catalog/session.ts`                                                                                                                             |
| 13 | Recording                      | WebM recording of the screencast via ffmpeg, within the disk budget                                                                | Evidence and review                                     | Supervisors, MCP clients         | `packages/gateway/src/recorder.ts`, `disk_budget.ts`                                                                                                                               |
| 14 | MCP Apps embeds                | `ui://` live view, A2UI surface and terminal embeds inside the MCP host                                                            | Show live state inside the chat                         | MCP hosts                        | `packages/mcp/src/ui_resources.ts`, `packages/gateway/src/mcp_apps.ts`, `embed_streams.ts`, `packages/web/src/embed_*.ts`                                                          |
| 15 | File share                     | Browse, read, write, move, delete files under `<TTK_DATA_DIR>/share`; REST upload/download                                         | Persist and exchange files                              | MCP clients, people              | `packages/mcp/src/library.ts`, `library_tools.ts`, `packages/gateway/src/share.ts`                                                                                                 |
| 16 | Skills and prompt templates    | CRUD of `SKILL.md` skills and `{{argument}}` templates; served as MCP prompts                                                      | Reusable instructions                                   | MCP clients, operators           | `library.ts`, `library_tools.ts`, `server.ts`                                                                                                                                      |
| 17 | Coding sandbox                 | Workspaces from files or git, read/write, exec in a fresh bubblewrap cage, diff, live shell, Docker backend                        | Run model-written code safely                           | MCP clients, SlopLord            | `packages/sandbox/`, `packages/gateway/src/sandbox_sessions.ts`, `extension_tools.ts`                                                                                              |
| 18 | Agent task runtime             | Owner-isolated tool, text and delegation tasks; states, limits, run log, cancel, approvals                                         | Background and long-running work                        | MCP clients, A2A callers, people | `packages/agents/src/runtime.ts`, `durable.ts`, `packages/gateway/src/expansion.ts`, `taskable.ts`                                                                                 |
| 19 | Built-in model agent           | Tool-calling loop on an OpenAI-compatible or Anthropic provider, with the caller's scopes                                          | Run text tasks server-side                              | Operators, people                | `packages/agents/src/model/loop.ts`, `providers.ts`, `transport.ts`, `packages/gateway/src/model_providers*.ts`                                                                    |
| 20 | SlopLord coding agent          | Fixed prompt and tool list over the sandbox, memory and share; approval-gated `sandbox_delete`                                     | Autonomous coding to passing tests                      | People, A2A callers              | `packages/agents/src/settings.ts`, `packages/gateway/src/expansion.ts`                                                                                                             |
| 21 | A2A 1.0                        | Agent cards, JSON-RPC and HTTP+JSON bindings, streaming, push notifications, peers and delegation                                  | Interoperate with other agents                          | Other agents                     | `packages/agents/src/a2a.ts`, `push.ts`, `packages/gateway/src/expansion.ts`                                                                                                       |
| 22 | A2UI surfaces                  | Publish A2UI v0.9 surfaces, attach to workspaces, operator button actions, `Html` in a sandboxed iframe                            | Small declarative UIs from agents                       | Agents, people                   | `packages/gateway/src/a2ui.ts`, `packages/wire/src/a2ui*.ts`, `packages/web/src/a2ui.ts`                                                                                           |
| 23 | Agent memory                   | Owner-scoped vector collections in `ttk.db`; lexical or provider embeddings; cosine search                                         | Recall across tasks                                     | MCP clients, agents              | `packages/gateway/src/memory.ts`, `memory_tools.ts`                                                                                                                                |
| 24 | Authentication                 | API keys (`ttk_`), password accounts, sign-in sessions (`ttks_`), HttpOnly cookie + CSRF, loopback anonymous                       | Identify every caller                                   | Everyone                         | `packages/gateway/src/auth.ts`, `admin_auth.ts`, `users.ts`, `logins.ts`, `session_cookie.ts`, `login_guard.ts`, `keyreload.ts`                                                    |
| 25 | Authorization (scopes)         | 14 scopes; per-request MCP server built from them; withheld tools listed with reasons; REST scope checks                           | Least privilege per credential                          | Everyone                         | `packages/mcp/src/scopes.ts`, `dispatch.ts`, `capabilities.ts`, `packages/gateway/src/app.ts` (`needs`)                                                                            |
| 26 | Account administration         | Users, account keys, password reset, sign-out everywhere, last-admin protection, offline `--grant`                                 | Manage who can do what                                  | Administrators                   | `packages/gateway/src/users.ts`, `app.ts`, `packages/web/src/users_view.ts`, `packages/cli/mod.ts`                                                                                 |
| 27 | Encrypted state                | SQLite `ttk.db` with AES-256-GCM sealed secrets; seeding from files; secret providers (Vault, 1Password)                           | Keep secrets at rest safely                             | Operators                        | `database.ts`, `vault.ts`, `seed.ts`, `secret_providers.ts`                                                                                                                        |
| 28 | Configuration and diagnostics  | Fail-fast `TTK_*` parsing, `doctor`, diagnostics, live checks, usage meters, settings catalogue, Compose tab                       | Operate and troubleshoot                                | Operators                        | `packages/gateway/src/config.ts`, `overview.ts`, `browser_memory.ts`, `diagnostics_checks.ts`, `packages/web/src/config_catalog.ts`, `config_composer.ts`, `system_diagnostics.ts` |
| 29 | Transports and tool groups     | Stateless Streamable HTTP, stateful 2025-era sessions, stdio; `use_<group>` entry tools                                            | Serve every kind of MCP client                          | MCP clients                      | `packages/gateway/src/app.ts`, `stateful.ts`, `packages/mcp/src/server.ts`, `tool_groups.ts`                                                                                       |
| 30 | Web control plane              | Single-page app: Sessions, Live View, Workspaces, Resources, Agents, Users, System                                                 | Human interface to everything above                     | People                           | `packages/web/src/`, `packages/gateway/src/static.ts`                                                                                                                              |
| 31 | Operations tooling             | `serve`, `stdio`, `setup`, `seed`, `doctor`, `version`; start scripts; health checks; metrics                                      | Install, run and maintain                               | Operators                        | `packages/cli/mod.ts`, `start.*`, `scripts/healthcheck.ts`, `packages/gateway/src/metrics.ts`                                                                                      |

## Functional domains

### 1. Browser automation

- **What it does.** Gives each caller one or more Chromium sessions and **57 browser tools** to drive them. A model
  reads the page with `browser_get_state` (URL, title, tabs and every interactive element numbered, plus a
  `state_token`), then acts by `index` + `state_token`; a stale token answers `element-not-found` instead of acting on
  the wrong element.
- **Why.** Pixel- or selector-guessing is brittle; a stable, merged DOM/layout/accessibility table makes model actions
  reliable and verifiable.
- **How.** The vendored `packages/browser` (sessions, tabs, watchdogs, DOM serializer) over `packages/cdp` (CDP client
  and launcher) and `packages/bus` (typed event bus). `packages/mcp/src/registry.ts` is the sole owner of sessions. The
  dispatcher (`dispatch.ts`) checks scope, availability, arguments and confirmation, then calls the handler in
  `packages/mcp/src/tools/`; results are validated against `OUTPUT` in `schemas.ts`.
- **Entry points.** MCP `tools/call` on `/mcp` or stdio; A2A `data` parts and `agent_run_tool` (as tasks); the web app's
  Resources › Tools forms; `GET`/`POST`/`DELETE /api/v1/sessions*`.

Tools by group:

| Group       | Tools                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation  | `browser_navigate`, `browser_go_back`, `browser_wait_for`                                                                                                                                                                                                                                                                                                              |
| Interaction | `browser_click`, `browser_double_click`, `browser_right_click`, `browser_hover`, `browser_type`, `browser_press_key`, `browser_fill`, `browser_select_option`, `browser_upload_file`, `browser_drag`, `browser_scroll`, `browser_scroll_to`, `browser_scroll_into_view`, `browser_handle_dialog`, `browser_fill_secret`, `browser_evaluate`, `browser_run_task`        |
| Perception  | `browser_get_state`, `browser_find`, `browser_element_at`, `browser_get_frames`, `browser_locator_candidates`, `browser_verify_locator`, `browser_get_html`, `browser_screenshot`, `browser_extract_content`                                                                                                                                                           |
| Media       | `browser_pdf`, `browser_file_link`, `browser_accessibility_snapshot`, `browser_performance`                                                                                                                                                                                                                                                                            |
| Sessions    | `browser_get_session`, `browser_set_viewport`, `browser_set_session_options`, `browser_list_tabs`, `browser_switch_tab`, `browser_close_tab`, `browser_storage_state`, `browser_record`, `browser_list_sessions`, `browser_close_session`, `browser_close_all`, `browser_health`, `browser_audit`, `browser_request_human`, `browser_live_view`, `browser_live_ticket` |
| Files       | `browser_list_files`, `browser_get_file`, `browser_download`, `browser_head`, `browser_file_policy`                                                                                                                                                                                                                                                                    |
| Inspection  | `browser_network_log`, `browser_console_log`, `browser_har_export`                                                                                                                                                                                                                                                                                                     |

Session lifecycle: a tool without `session_id` uses the caller's `default` session, created on first use; at most
`TTK_MAX_SESSIONS` (8); closed after `TTK_SESSION_TTL_S` (1800 s) idle by a background reaper (`registry.ts`,
`setInterval` sweep, unref'd), never while a viewer watches; `owner` mode (default) binds a session to its creator,
`shared` mode opens all to every `mcp:invoke` holder.

### 2. Human supervision: live view, takeover, handoff, recording

- **What it does.** Streams a session's screen as JPEG frames over a WebSocket; a viewer holding `view:control` takes
  the exclusive lock and drives mouse, keyboard, wheel, IME composition, tabs and the address bar. While the lock is
  held, every mutating tool answers `human-has-control` (closing still works); read-only tools keep working.
  `browser_request_human` hands the model a `#/view/<session>` link to give a person. `browser_record` encodes the same
  screencast to WebM with ffmpeg.
- **Why.** CAPTCHAs, sign-ins and judgement calls need a person; the lock prevents model and person fighting over the
  page.
- **How.** `packages/gateway/src/liveview.ts` (sockets, one CDP screencast per session fanned out to viewers and the
  recorder), `tickets.ts` (single-use `lvt_` tickets bound to principal, session and mode, 30 s default), the message
  contract in `packages/wire/src/messages.ts`, `recorder.ts`, `socketevents.ts`; the web app's viewer.
- **Entry points.** `POST /api/v1/live/ticket`, `GET /live/{id}/ws`, `GET /api/v1/recordings/{name}`, the Sessions ›
  Live View screen (`#/view/<session>`), the tools above.

### 3. Files, library and memory

- **What it does.** Session files (downloads, PDFs) with limits (100 MiB per file, 500 MiB and 100 files per session);
  `browser_file_link` mints no-bearer signed URLs (10–3600 s); `browser_save_to_share` copies a session file into the
  persistent file share. The library — file share, skills (`SKILL.md` plus files) and prompt templates — is served as
  **18 library tools**, as resources (`ttk://share/{+path}`, `ttk://skill/{name}`) and as MCP prompts (`skill:<name>`
  for skills). Agent memory stores owner-scoped vector collections in `ttk.db`.
- **Why.** Browser files die with the session; the share and memory are how work outlives it and is shared between
  tools, people and agents.
- **How.** `packages/mcp/src/files.ts`, `library.ts`, `library_tools.ts`; `packages/gateway/src/share.ts`,
  `signed_links.ts`, `memory.ts`, `memory_tools.ts`, `disk_budget.ts` (one budget, `TTK_DISK_BUDGET_MB`, for the share
  and recordings).
- **Entry points.** Tools `file_list`, `file_stat`, `file_read`, `file_write`, `file_mkdir`, `file_move`, `file_delete`,
  `skill_list`, `skill_get`, `skill_read_file`, `skill_put`, `skill_delete`, `prompt_list`, `prompt_get`,
  `prompt_render`, `prompt_put`, `prompt_delete`, `browser_save_to_share`, `memory_save`, `memory_search`,
  `memory_list`, `memory_delete`; routes `/api/v1/share*`, `/api/v1/sessions/{id}/files/{fileId}`, `/api/v1/links/file`,
  `/api/v1/system/memory`; the Resources screen's Files, Skills and Prompts groups.

### 4. Coding sandbox

- **What it does.** Private git workspaces (from up to 64 files / 256 KiB, a share folder, or a git clone); every
  command runs in a fresh bubblewrap cage with loopback only, unless it asks for package registries (HTTPS `CONNECT` to
  npm, JSR/Deno, PyPI, crates.io and the Go proxy on public addresses, SNI-checked); diffs against the initial commit;
  live line-mode shells. Budgets: 1.5 GiB per workspace, 6 GiB per owner; 128 workspaces per principal; fair share of 2
  shells and 1 running command per owner. An opt-in backend runs one hardened container per workspace through the Docker
  Engine API.
- **Why.** Model-written code must run somewhere that cannot reach the network, the host or other owners' work.
- **How.** The separate service `packages/sandbox/service.ts` (`src/cage.ts`, `workspaces.ts`, `sessions.ts`,
  `proxy.ts`, `clone.ts`, `git_forwarder.ts`, `diff.ts`, `disk.ts`, `docker.ts`, `docker_spec.ts`, `token.ts`); the
  gateway's client (`packages/sandbox/src/client.ts`), extension tools and `sandbox_sessions.ts`; a 30 s probe
  (`packages/gateway/src/service_health.ts`) offers or withholds the tools.
- **Entry points.** Tools `sandbox_create`, `sandbox_clone`, `sandbox_list`, `sandbox_read`, `sandbox_write`,
  `sandbox_exec`, `sandbox_diff`, `sandbox_delete`, `sandbox_session_open`, `sandbox_session_input`,
  `sandbox_session_read`, `sandbox_session_close`, `sandbox_session_ticket`; routes `/api/v1/sandbox/sessions*`; the
  Sessions › Workspaces screen (`#/workspaces[/<id>]`).

### 5. Agents: task runtime, built-in model agent, SlopLord, A2A, A2UI

- **What it does.** One owner-isolated runtime runs three kinds of task: **tool** (one MCP tool with the caller's
  scopes), **text** (the built-in model agent, or SlopLord) and **delegation** (a message to an A2A peer). States
  `SUBMITTED` → `WORKING` → `COMPLETED`/`FAILED`/`CANCELED`/`REJECTED`, with `INPUT_REQUIRED` while an approval waits.
  Limits: 256 tasks kept (32 per owner), 4 running (2 per owner), `TTK_AGENT_TASK_TIMEOUT_S` (600 s),
  `TTK_AGENT_TASK_RETENTION_S` (24 h). Each task keeps a bounded, redacted run log. The built-in model agent calls an
  `openai`-kind (`/chat/completions`) or `anthropic`-kind (`/messages`) provider, runs the tools the model asks for with
  the caller's current scopes, and stops when the model answers. SlopLord is the built-in coding agent with a fixed
  prompt and tool list; it may call `sandbox_delete` only after its owner approves. The A2A 1.0 server exposes agent
  cards, a JSON-RPC binding on `/a2a`, an HTTP+JSON binding under `/a2a/v1`, streaming, and push notifications to
  allow-listed hosts. A2UI v0.9 surfaces are small declarative UIs agents publish, rendered in the web app and in MCP
  Apps hosts.
- **Why.** Some work outlives one tool call, needs a model the client does not provide, or comes from another agent.
- **How.** `packages/agents/src/runtime.ts`, `durable.ts` (persistence to `agents/tasks.json`), `a2a.ts`, `push.ts`,
  `settings.ts`, `model/loop.ts`, `model/providers.ts`, `model/transport.ts`; gateway composition in `expansion.ts`,
  `taskable.ts` (what may run as a task), `model_providers.ts`, `model_providers_admin.ts`, `agent_settings.ts`,
  `a2ui.ts`; contract in `packages/wire/src/a2ui*.ts`.
- **Entry points.** Tools `agent_run_tool`, `agent_get_task`, `agent_list_tasks`, `agent_cancel_task`, `agent_peers`,
  `agent_delegate` (only with `TTK_AGENT_PEERS_FILE`), `a2ui_publish`, `a2ui_delete`, `a2ui_surface_ticket`; routes
  `/.well-known/agent-card.json`, `/a2a`, `/a2a/v1/*`, `/a2a/agents/sloplord*`, `/api/v1/agent/*`, `/api/v1/a2ui/*`,
  `/api/v1/system/model-providers*`, `/api/v1/system/agents`; screens Agents › Chat and Tasks (`#/agents[/chat/<task>]`,
  `#/agents/tasks[/<task>]`), System › Agents.

The sandbox, agent, memory and A2UI tools together are the **26 extension tools**.

### 6. Identity, access and administration

- **What it does.** Authenticates every request through one bearer gate whose verifier chain is sign-in session → API
  key → loopback anonymous, the key sent as `Authorization: Bearer` or `X-API-Key`; signs people in with passwords
  (PBKDF2-SHA256, 100 000 iterations) or API keys into `ttks_` sessions or an HttpOnly cookie; authorizes by 14 scopes;
  manages accounts, account keys, per-credential origin overlays and offline recovery.
- **Why.** The server exposes a browser and code execution to the network; every call must be attributable and limited.
- **How.** `packages/gateway/src/auth.ts`, `admin_auth.ts`, `users.ts`, `logins.ts`, `login_guard.ts` (per-source and
  per-username backoff), `session_cookie.ts` (Origin plus `x-ttk-csrf`), `keyreload.ts` (live reload of the key file),
  `origins.ts`, `secret_providers.ts` (Vault KV v2, 1Password Connect); scopes in `packages/mcp/src/scopes.ts`.
- **Entry points.** `/api/v1/auth/*`, `/api/v1/users*`, `/api/v1/live/origins`; CLI `setup`, `doctor --new-key`,
  `--new-key-set`, `--new-admin`, `--grant`; the Connect (`#/connect`) and Users (`#/users`) screens.

### 7. State and secrets

- **What it does.** Keeps model providers, sealed secrets, settings and agent memory in SQLite `ttk.db`; accounts,
  sign-ins, origins, tasks, surfaces and MCP sessions in JSON files; profiles, storage states, downloads, recordings,
  the share, skills and prompts as plain files under `TTK_DATA_DIR`. Seeds providers and browser secrets from files
  once; afterwards the database is the source.
- **Why.** Secrets must survive restarts without ever resting in plaintext or in the process environment.
- **How.** `database.ts` (schema version 1: `settings`, `secrets`, `model_providers`, `memory_collections`,
  `memory_items`), `vault.ts` (AES-256-GCM with the key from `TTK_DB_KEY_FILE`), `seed.ts`, `data_store.ts`,
  `atomic_file.ts`. Full schema: [Data model](../reference/data-model.md).
- **Entry points.** `serve`/`stdio`/`seed` start-up; `ttk seed --force`; System › Agents (provider keys).

### 8. Transports, discovery and protocol features

- **What it does.** Serves MCP over stateless Streamable HTTP (one server per request built from the caller's scopes),
  stateful 2025-era sessions (`Mcp-Session-Id`, ≤64, restored after a deploy from `mcp/sessions.json`) and stdio. Offers
  resources (`ttk://capabilities`, `ttk://session/{sessionId}/{kind}`, `ttk://session/{sessionId}/files/{fileId}`,
  `ttk://share/{+path}`, `ttk://skill/{name}`, three `ui://tykotech/*` embeds), completions for template arguments, MCP
  prompts, list-changed/updated/progress notifications, sampling (for the two model-borrowing tools) and elicitation
  (form confirmations for the seven destructive tools, secret choice; URL mode for the human handoff). On stdio and
  stateful sessions the tool list starts with six entry tools — `use_browser`, `use_library`, `use_sandbox`,
  `use_agent`, `use_memory`, `use_a2ui` — that open their groups.
- **How.** `packages/mcp/src/server.ts`, `resources.ts`, `capabilities.ts`, `tool_groups.ts`, `ui_resources.ts`,
  `agent.ts`; `packages/gateway/src/app.ts` (`/mcp`), `stateful.ts`; `packages/cli/mod.ts` (`stdio`).
- **Entry points.** `POST`/`GET`/`DELETE /mcp`; `deno task stdio` / `multi-mcp stdio`.

### 9. Operations

- **What it does.** One-step install (`start.sh`, `start.ps1`, `start.cmd`), `setup` of every secret file, `doctor`
  diagnostics, `seed`, health checks for both images, Prometheus metrics, structured logs, graceful drain on
  SIGINT/SIGTERM.
- **How.** `packages/cli/mod.ts`, `scripts/healthcheck.ts`, `scripts/sandbox_healthcheck.ts`,
  `packages/gateway/src/metrics.ts`, `logger.ts`, `overview.ts`, `browser_memory.ts`, `server.ts`.
- **Entry points.** CLI commands ([reference](../reference/commands-scripts.md)); `/healthz`, `/metrics`,
  `/api/v1/system/diagnostics`, `/api/v1/system/diagnostics/checks`, `/api/v1/system/usage`, `/api/v1/overview`; System
  › Overview, Configuration, Compose and Diagnostics.

## User roles and permissions matrix

The code has no fixed roles: a principal (API key, account, sign-in session, the anonymous loopback principal or a stdio
client) holds a set of the 14 scopes in `packages/mcp/src/scopes.ts`. Four named grants exist in code:

| Grant                      | Scopes                                                                                     | Who gets it                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `DEFAULT_SCOPES`           | `mcp:invoke`, `view:watch`, `view:control`, `files:read`                                   | A key record or account without `scopes`; the anonymous loopback principal and stdio (via `TTK_ANON_SCOPES`, which defaults to it) |
| `STACK_SCOPES`             | default + `files:write`, `sandbox:execute`, `agent:invoke`, `model:invoke`, `a2ui:publish` | The `client` key `setup` prints                                                                                                    |
| `ADMIN_SCOPES`             | all 14                                                                                     | The admin account `setup` and `doctor --new-admin` write; the Users screen's Administrator role                                    |
| `SCOPELESS_ACCOUNT_SCOPES` | default + `admin`                                                                          | Migration only: a version-1 `users.json` account without `scopes`                                                                  |

Ten scopes are `EXPLICIT_SCOPES` and never granted by a default: `evaluate`, `task`, `sandbox:execute`, `agent:invoke`,
`a2ui:publish`, `files:write`, `admin`, `metrics:read`, `network:read`, `model:invoke`.

| Role (typical grant)       | Capability                                                                                                                 | Access level |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Default client             | Browser tools, resources, session events and files (`mcp:invoke`)                                                          | Write        |
| Default client             | Watch / take over live sessions (`view:watch`, `view:control`)                                                             | Read / Write |
| Default client             | File share, skills, prompts, memory (`files:read`)                                                                         | Read         |
| Default client             | Change library and memory (`files:write`)                                                                                  | None         |
| Default client             | Sessions admin, accounts, settings, `/metrics`, `browser_close_all` (`admin`)                                              | None         |
| Stack client (`setup` key) | Library and memory                                                                                                         | Write        |
| Stack client               | Coding workspaces (`sandbox:execute`)                                                                                      | Write        |
| Stack client               | Agent tasks, A2A, read A2UI (`agent:invoke`); text tasks on providers (`model:invoke`)                                     | Write        |
| Stack client               | Publish A2UI surfaces (`a2ui:publish`)                                                                                     | Write        |
| Stack client               | `browser_evaluate` (`evaluate`), `browser_run_task` (`task`)                                                               | None         |
| Stack client               | Full request URLs and bodies (`network:read`)                                                                              | None         |
| Administrator account      | Everything above, plus sessions of every owner, accounts, keys, origins, providers, agent and memory settings, diagnostics | Admin        |
| Metrics scraper            | `GET /metrics` only (`metrics:read`)                                                                                       | Read         |
| Anonymous loopback / stdio | `TTK_ANON_SCOPES` (default grant); only on a loopback bind with no credential configured, or on stdio                      | as granted   |

`model:invoke` is never implied, not even by `admin`.

**Assignment.** API-key records name `scopes` in `TTK_API_KEYS_FILE` (or are minted with `doctor --new-key --scopes`);
accounts hold scopes in `users.json`, edited on the Users screen, `PATCH /api/v1/users/{username}` or offline with
`doctor --grant`; an account key holds a subset of its account's scopes and is narrowed to them on every request;
sign-in sessions re-derive scopes from their backing credential on every request.

**Enforcement.**

- MCP: the gateway builds each request's MCP server from the caller's scopes, so out-of-scope tools are not registered
  and appear in `tools_withheld` (`scope-required`); the dispatcher re-checks (`dispatch.ts`) in the order
  `scope-required` → `feature-unavailable` → `invalid-arguments` → confirmation → handler.
- REST: route guards (`needs(scope)` in `app.ts`, `share.ts`, `sandbox_sessions.ts`; `requires(...)` in `a2ui.ts`; scope
  checks in `expansion.ts`) answer `403 forbidden-scope`.
- Ownership: sessions (`owner` mode), workspaces, tasks, surfaces, memory and storage states are bound to their owner;
  others get not-found.
- Live view: ticket mode never exceeds the minting credential's scope; open sockets re-check every 300 s and on every
  credential change.
- Agent tasks re-check the caller's current scopes before every tool call.

## Feature traceability

| #     | Feature                                    | API endpoint(s)                                                                                 | UI route / component                                                                                                                             | Store                                 | Tests                                                                                                                                                                                                                                                                           |
| ----- | ------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–3   | Navigation, perception, interaction        | `/mcp`                                                                                          | Resources › Tools (`resources_view.ts`, `schema_form.ts`)                                                                                        | in memory (registry)                  | `packages/mcp/src/{tools,catalog,schemas,dispatch,find,locators,hittest,ax_tree,page_producers}_test.ts`; `tests/e2e/{tools,interaction,actions,element_at,frame_html,spa,highlight}_e2e_test.ts`; `packages/browser/src/dom/*_test.ts`                                         |
| 4     | Sampling tools                             | `/mcp` (sampling)                                                                               | —                                                                                                                                                | in memory                             | `packages/mcp/src/agent_test.ts`, `progress_cancel_test.ts`; `tests/support/sampling.ts` via the browser tier                                                                                                                                                                   |
| 5     | `browser_evaluate`                         | `/mcp`                                                                                          | —                                                                                                                                                | audit ledger (memory)                 | `packages/mcp/src/page_eval_test.ts`, `audit_test.ts`; `tests/e2e/evaluate_e2e_test.ts`                                                                                                                                                                                         |
| 6     | Sessions                                   | `/api/v1/sessions*`                                                                             | Sessions (`#/sessions`)                                                                                                                          | `profiles/`, `storage/`, `sessions/`  | `packages/mcp/src/{registry,ownership}_test.ts`; `packages/gateway/src/session_ownership_test.ts`; `tests/e2e/{ownership,persistence,sessions_memory}_e2e_test.ts`                                                                                                              |
| 7     | Files, downloads, links, `HEAD`            | `/api/v1/sessions/{id}/files/{fileId}`, `/api/v1/links/file`                                    | Resources › Browser                                                                                                                              | `downloads/`                          | `packages/mcp/src/{files,head,media}_test.ts`; `packages/gateway/src/signed_links{,_route}_test.ts`; `tests/e2e/{files,file_policy,head_download,media}_e2e_test.ts`                                                                                                            |
| 8     | Network, console, events                   | `/api/v1/sessions/{id}/events`                                                                  | Live View                                                                                                                                        | event ring, network log (memory)      | `packages/mcp/src/{network_log,inspection,events}_test.ts`; `packages/gateway/src/eventstream_test.ts`; `tests/e2e/{network_log,events}_e2e_test.ts`                                                                                                                            |
| 9     | Browser secrets                            | `/mcp`                                                                                          | —                                                                                                                                                | `ttk.db` `secrets.browser-secrets`    | `packages/mcp/src/{secrets,secret_pin}_test.ts`; `packages/gateway/src/{secrets,secret_parse,server_secrets}_test.ts`; `tests/e2e/{fill_secret,secret_focus}_e2e_test.ts`                                                                                                       |
| 10    | Allowlist, WebRTC                          | `/mcp`, live-view `navigate`                                                                    | —                                                                                                                                                | —                                     | `packages/mcp/src/{browser_policy,containment}_test.ts`; `packages/browser/src/security/*_test.ts`, `browser/webrtc_lockdown_test.ts`; `tests/e2e/{browser_policy,containment,request_scope,webrtc_scope}_e2e_test.ts`; `tests/container/verify_container.ts`                   |
| 11–12 | Live view, lock, handoff                   | `/api/v1/live/ticket`, `/live/{id}/ws`                                                          | Live View (`#/view/<id>`)                                                                                                                        | tickets (memory)                      | `packages/gateway/src/{liveview,socketevents,stream_guard}_test.ts`; `packages/mcp/src/handoff_test.ts`; `packages/wire/src/messages_test.ts`; `tests/e2e/liveview{,_b2,_b3}_e2e_test.ts`                                                                                       |
| 13    | Recording                                  | `/api/v1/recordings/{name}`                                                                     | Live View › Record                                                                                                                               | `recordings/`                         | `packages/gateway/src/{recorder,disk_budget}_test.ts`; `tests/e2e/recording_e2e_test.ts`                                                                                                                                                                                        |
| 14    | MCP Apps                                   | `/live/terminal/{id}/ws`, `/live/surface/{id}/ws`                                               | embeds `embed_live.ts`, `embed_a2ui.ts`, `embed_terminal.ts`                                                                                     | —                                     | `packages/gateway/src/{mcp_apps,embed_streams}_test.ts`; `packages/mcp/src/ui_resources_test.ts`; `tests/e2e/mcp_apps_e2e_test.ts`                                                                                                                                              |
| 15–16 | File share, skills, prompts                | `/api/v1/share*`                                                                                | Resources › Files, Skills, Prompts                                                                                                               | `share/`, `skills/`, `prompts/`       | `packages/mcp/src/library_test.ts`; `packages/gateway/src/share_test.ts`; `packages/web/src/resources_{files,prompts}_test.ts`; `packages/cli/stdio_library_test.ts`; `tests/e2e/resources_e2e_test.ts`                                                                         |
| 17    | Coding sandbox                             | `/api/v1/sandbox/sessions*`                                                                     | Workspaces (`#/workspaces`)                                                                                                                      | `ttk-code` volume                     | `packages/sandbox/src/*_test.ts`; `packages/gateway/src/sandbox_{tools,sessions,clone,backend}_test.ts`; `packages/web/src/workspace_tree_test.ts`; `tests/e2e/workspaces_e2e_test.ts`; `tests/sandbox/{cages,runner}_test.ts`, `verify_sandbox.ts`, `verify_docker_backend.ts` |
| 18    | Task runtime                               | `/api/v1/agent/tasks*`                                                                          | Agents › Tasks (`tasks_view.ts`)                                                                                                                 | `agents/tasks.json`                   | `tests/agents/runtime_test.ts`; `packages/gateway/src/{tool_tasks,agent_authority,expansion}_test.ts`; `packages/web/src/{task_kinds,agent_tabs}_test.ts`                                                                                                                       |
| 19    | Built-in model agent, providers            | `/api/v1/agent/tasks`, `/api/v1/system/model-providers*`                                        | Agents › Chat, System › Agents                                                                                                                   | `ttk.db` `model_providers`, `secrets` | `tests/agents/{model_loop,model_providers}_test.ts`; `packages/agents/src/model/transport_test.ts`; `packages/gateway/src/model_{providers,providers_admin,routes,composition}_test.ts`; `tests/e2e/agent_e2e_test.ts`; `tests/sandbox/verify_compose.ts` (scripted model)      |
| 20    | SlopLord                                   | `/a2a/agents/sloplord*`, `/api/v1/agent/tasks` (`agent: sloplord`)                              | Agents › Chat                                                                                                                                    | `ttk.db` `settings.agents.settings`   | `tests/agents/sloplord_test.ts`; `packages/gateway/src/sloplord_routes_test.ts`; `packages/agents/src/settings_test.ts`                                                                                                                                                         |
| 21    | A2A                                        | `/.well-known/agent-card.json`, `/a2a`, `/a2a/v1/*`                                             | Resources › Agents                                                                                                                               | `agents/tasks.json`                   | `tests/agents/{a2a,peer}_test.ts`; `packages/gateway/src/a2a_binding_test.ts`                                                                                                                                                                                                   |
| 22    | A2UI                                       | `/api/v1/a2ui/*`                                                                                | Workspaces › Surfaces, Resources › Surfaces                                                                                                      | `agents/surfaces.json`                | `packages/gateway/src/a2ui{,_tools,_tool_action}_test.ts`; `packages/wire/src/a2ui_test.ts`; `packages/web/src/{a2ui,surface_builder}_test.ts`; `packages/mcp/src/surfaces_test.ts`; `tests/e2e/a2ui_e2e_test.ts`                                                               |
| 23    | Memory                                     | `/api/v1/system/memory`                                                                         | System › Agents › Agent memory                                                                                                                   | `ttk.db` `memory_*`                   | `packages/gateway/src/memory_test.ts`                                                                                                                                                                                                                                           |
| 24    | Authentication                             | `/api/v1/auth/*`                                                                                | Connect (`#/connect`), account menu                                                                                                              | `logins.json`, `users.json`           | `packages/gateway/src/{admin_auth,session_cookie,login_guard,keyreload,gateway}_test.ts`; `tests/unit/doctor_test.ts`                                                                                                                                                           |
| 25    | Scopes                                     | every route                                                                                     | —                                                                                                                                                | —                                     | `packages/mcp/src/{scopes,capabilities,dispatch}_test.ts`; `tests/unit/docs_claims_test.ts`                                                                                                                                                                                     |
| 26    | Accounts                                   | `/api/v1/users*`                                                                                | Users (`#/users`, `users_view.ts`)                                                                                                               | `users.json`                          | `packages/gateway/src/{users,account_keys,account_migration}_test.ts`; `packages/web/src/users_view_test.ts`                                                                                                                                                                    |
| 27    | Encrypted state, seeding, secret providers | —                                                                                               | System › Agents                                                                                                                                  | `ttk.db`                              | `packages/gateway/src/{database,secret_providers,server_secrets}_test.ts`; `packages/cli/setup_test.ts`                                                                                                                                                                         |
| 28    | Configuration, diagnostics                 | `/api/v1/system/diagnostics`, `/diagnostics/checks`, `/api/v1/system/usage`, `/api/v1/overview` | System › Overview, Configuration, Compose, Diagnostics (`config_catalog.ts`, `config_composer.ts`, `system_compose.ts`, `system_diagnostics.ts`) | —                                     | `packages/gateway/src/{admin_config,config_browser,interaction_config,expansion_config,overview,browser_memory,units}_test.ts`; `packages/gateway/src/diagnostics_checks_test.ts`; `packages/web/src/{config_catalog,config_composer,system_facts,overview_tiles}_test.ts`      |
| 29    | Transports, groups                         | `/mcp`, stdio                                                                                   | System › MCP (Connect a client: `system_connect.ts`)                                                                                             | `mcp/sessions.json`                   | `packages/gateway/src/stateful_test.ts`; `packages/mcp/src/tool_groups_test.ts`; `tests/stdio/stdio_e2e_test.ts`; `packages/web/src/system_connect_test.ts`                                                                                                                     |
| 30    | Web app                                    | `/`, `/assets/*`                                                                                | all screens                                                                                                                                      | —                                     | `packages/gateway/src/static_test.ts`; `packages/web/src/*_test.ts`; `tests/e2e/*`                                                                                                                                                                                              |
| 31    | Operations                                 | `/healthz`, `/metrics`                                                                          | —                                                                                                                                                | —                                     | `packages/cli/{setup,apparmor}_test.ts`; `packages/gateway/src/{metrics,drain,service_health}_test.ts`; `tests/unit/{images,check_tasks,version}_test.ts`; `tests/container/verify_container.ts`                                                                                |

**Features with no automated test found.** Every capability above has at least one test that references it. The
following parts have none:

- **The start scripts** (`start.sh`, `start.ps1`, `start.cmd`): no test executes them; only the `setup` command they run
  inside the image is tested (`packages/cli/setup_test.ts`).
- **A2A push delivery** (`packages/agents/src/push.ts`): no test imports `push.ts` by name; push configuration is only
  referenced in two tests. Delivery to a real webhook is not exercised.
- **Real external secret providers**: `secret_providers_test.ts` runs against fakes; no tier talks to a real Vault or
  1Password Connect server.
- **The Users screen in a real browser**: `users_view_test.ts` covers its helpers, but no browser-tier test opens
  `#/users`.
- **The Docker sandbox backend and Compose tiers** have tests (`verify_docker_backend.ts`, `verify_compose.ts`) that run
  only by hand, not in CI.

## External integrations

| Integration                 | Purpose                                         | Invoked in                                                                                                       | Data exchanged                                                                                                   |
| --------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Websites (via Chromium)     | The browsing itself                             | `packages/browser`, `packages/cdp`                                                                               | Whatever pages the model opens; bounded by `TTK_ALLOWED_DOMAINS`.                                                |
| Server-side `HEAD`          | `browser_head`: status, type, length, final URL | `packages/mcp/src/head.ts`                                                                                       | Cookie-less `HEAD` per redirect hop; private/loopback literals refused.                                          |
| OpenAI-compatible providers | Built-in model agent, model listing, embeddings | `packages/agents/src/model/providers.ts`, `transport.ts`; `packages/gateway/src/model_providers.ts`, `memory.ts` | `POST {base_url}/chat/completions` (Bearer key), `/models`, `/embeddings`; only saved `base_url`s, no redirects. |
| Anthropic                   | Built-in model agent                            | same                                                                                                             | `POST {base_url}/messages` with `x-api-key`.                                                                     |
| MCP client sampling         | `browser_extract_content`, `browser_run_task`   | `packages/mcp/src/agent.ts`                                                                                      | Page text (≤24 000 characters) or the task state, out; model answers or actions, in.                             |
| MCP elicitation             | Confirmations, secret choice, human handoff     | `packages/mcp/src/dispatch.ts`, `tools/interaction.ts`                                                           | Confirm forms; a live-view URL.                                                                                  |
| A2A peers                   | `agent_delegate`, `agent_peers`, Agents screen  | `packages/agents/src/a2a.ts`, `packages/gateway/src/expansion.ts`                                                | A2A messages with the operator's peer token; data parts limited to three read-only tools.                        |
| A2A push webhooks           | Task updates to callers                         | `packages/agents/src/push.ts`                                                                                    | Task status over https to `TTK_A2A_PUSH_ALLOWED_HOSTS`; private addresses refused per attempt.                   |
| HashiCorp Vault (KV v2)     | API keys / browser secrets from a reference     | `packages/gateway/src/secret_providers.ts`                                                                       | One read at start-up with `TTK_VAULT_TOKEN_FILE`; https only, no redirects.                                      |
| 1Password Connect           | Same                                            | `packages/gateway/src/secret_providers.ts`                                                                       | One read at start-up with `TTK_OP_CONNECT_TOKEN_FILE`.                                                           |
| Git hosts                   | `sandbox_clone`                                 | `packages/sandbox/src/clone.ts`, `git_forwarder.ts`                                                              | https clones from `TTK_SANDBOX_GIT_HOSTS` or credentialed remotes; credentials never enter a cage.               |
| Package registries          | `sandbox_exec` with `network: "registries"`     | `packages/sandbox/src/proxy.ts`                                                                                  | HTTPS `CONNECT` to npm, JSR/Deno, PyPI, crates.io, the Go proxy; SNI must match.                                 |
| Docker Engine API           | Optional per-workspace containers               | `packages/sandbox/src/docker.ts`, `docker_spec.ts`                                                               | Container create/start/exec/remove from fixed specs over the unix socket.                                        |
| Prometheus                  | Metrics scraping                                | `packages/gateway/src/metrics.ts`                                                                                | Prometheus text; no credential, URL, session id or argument as a label.                                          |

No telemetry is exported: no `OTEL_*` name is granted or read.

## Non-functional capabilities

| Capability            | Implementation                                                                                                                                                                                               | Location                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Request pipeline      | drain → Host → Origin → path and body caps → request id → auth/CSRF → per-credential origins → rate limit → route                                                                                            | `packages/gateway/src/app.ts`                                                                       |
| Rate limiting         | `TTK_RATE_RPM` per principal (120/min, burst a third), `x-ratelimit-remaining`, `429` + `Retry-After`; sign-in backoff per source and username                                                               | `ratelimit.ts`, `login_guard.ts`                                                                    |
| Body caps             | `/mcp` 4 MiB, sign-in 16 KiB, share upload 64 MiB streamed, other `/api/v1/*` and `/a2a` `TTK_MAX_BODY_KB` (256 KiB)                                                                                         | `body_cap.ts`                                                                                       |
| Path canonicalisation | Dot segments, encoded slashes, `//`, encoded unreserved/control characters → `400`                                                                                                                           | `request_path.ts`                                                                                   |
| Request ids           | `x-request-id` echoed or a ULID generated; in every problem document                                                                                                                                         | `app.ts`, `problem.ts`                                                                              |
| Pagination / limits   | Bounded lists rather than pagination: share listings ≤2000 entries, completions ≤100, event ring 512 records with `since` cursors, network log 500 requests, run log 300 entries/128 KiB                     | `share.ts`, `resources.ts`, `events.ts`, `network_log.ts`, `runtime.ts`                             |
| Caching               | Last live-view frame cached for late joiners; browser memory dump cached 15 s; web app served `Cache-Control: no-cache` (no HTTP caching)                                                                    | `liveview.ts`, `browser_memory.ts`, `static.ts`                                                     |
| Background work       | Session TTL reaper; 30 s sandbox probe; 1 s progress heartbeats; agent task runtime; file watcher on the API-key file; credential re-checks on sockets and streams                                           | `registry.ts`, `service_health.ts`, `dispatch.ts`, `packages/agents/src/runtime.ts`, `keyreload.ts` |
| Graceful shutdown     | First SIGINT/SIGTERM drains (new work `503`, `/healthz` keeps answering); running tasks resume as failed "interrupted by restart"; second signal exits                                                       | `packages/cli/mod.ts`, `app.ts`                                                                     |
| Health checks         | `GET /healthz` (public, not rate-limited); image `HEALTHCHECK`s; `browser_health` probes each browser (2 s)                                                                                                  | `app.ts`, `scripts/healthcheck.ts`, `scripts/sandbox_healthcheck.ts`                                |
| Metrics               | Prometheus families `ttk_http_requests_total`, `ttk_tool_calls_total`, `ttk_sessions`, `ttk_viewers`, `ttk_rate_limited_total`, `ttk_login_failures_total`, `ttk_process_*_bytes` (off unless `TTK_METRICS`) | `metrics.ts`                                                                                        |
| Logging               | One JSON object per line (or `pretty`), `TTK_LOG_LEVEL`; secrets never logged                                                                                                                                | `logger.ts`                                                                                         |
| Disk budget           | One budget for the share and recordings (`TTK_DISK_BUDGET_MB`)                                                                                                                                               | `disk_budget.ts`                                                                                    |
| Multi-tenancy         | Per-owner isolation of sessions (owner mode), workspaces, tasks, surfaces, memory, storage states; sandbox fair share per owner                                                                              | `registry.ts`, `packages/sandbox/src/`, `runtime.ts`, `memory.ts`                                   |
| Feature switches      | `TTK_MCP_APPS`, `TTK_SIGNED_LINKS`, `TTK_HUMAN_HANDOFF`, `TTK_CONFIRM_DESTRUCTIVE`, `TTK_MCP_STATEFUL`, `TTK_MCP_TOOL_GROUPS`, `TTK_METRICS`; deployment facts gate tools via `available`                    | `config.ts`, catalog entries                                                                        |
| Internationalisation  | Not implemented: the web app and all messages are English only; there is no locale layer. (`browser_set_session_options` sets the _browser's_ locale, not the UI's.)                                         | —                                                                                                   |

## Gaps and partial implementations

- **Not implemented in the MCP surface** (stated in
  [MCP reference › Not implemented](../reference/mcp.md#not-implemented) and absent from the code): MCP tasks
  (`tasks/*`; `agent_run_tool` is the substitute), prompt-argument completions, roots, `logging/setLevel`, OAuth 2.1
  authorization (no metadata, no third-party tokens, no client registration).
- **`browser_get_state` has no `since_token` diff mode** (CHANGELOG 0.2.0, "Specified and not built", D-050). The
  `state_token`, the `dom.settled` event and `browser_wait_for {until: {state_token_changes}}` cover the need, but a
  poll that finds nothing changed still pays for a full state build. `since_token` appears only in comments in
  `packages/browser/src/dom/state_token.ts`.
- **`agent_delegate` is absent unless `TTK_AGENT_PEERS_FILE` lists a peer**; no peer ships with the stack.
- **A2A push is off** unless `TTK_A2A_PUSH_ALLOWED_HOSTS` is set.
- **Withheld by deployment, not broken:** library and memory tools without `TTK_DATA_DIR`; recording without ffmpeg and
  a data directory; `browser_head` without outbound network (the `dev`/`stdio` tasks grant loopback only) or behind a
  browser proxy; signed links without a key; sandbox tools while the sandbox is unreachable; MCP Apps, the handoff, the
  live view and event streams on stdio.
- **Delegated tool calls are restricted** to `browser_head`, `browser_health` and `browser_file_policy`; a peer sees one
  shared identity for every local owner.
- **The audit ledger lives in memory**, per session (200 entries), and is lost on restart.
- **The domain allowlist is not a network boundary** (the code says so and the docs repeat it).
- **No key rotation for `TTK_DB_KEY_FILE`**: a new key orphans every sealed secret.

## Discrepancies

| Claim                                                                                 | Where                    | What the code does                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "`TTK_MAX_BODY_KB` is parsed and never read, so no REST request body is capped (G-8)" | CHANGELOG `[0.2.0]`      | **Resolved since:** `body_cap.ts` enforces it on `/api/v1/*` and `/a2a` (`app.ts` calls `capRequestBody` with `config.limits.maxBodyBytes`); the `[Unreleased]` notes say so. |
| CI "runs `deno audit` and enforces the lockfile"                                      | `SECURITY.md`            | `.github/workflows/ci.yml` triggers only on `workflow_dispatch` (manual), so neither runs automatically; `deno task ok` (which includes `gate:lock`) is the effective gate.   |
| `@std/log` is a dependency                                                            | `deno.json` imports      | No module imports it (only comments in `packages/bus` mention it).                                                                                                            |
| `@modelcontextprotocol/client` in the npm set                                         | `AGENTS.md`, `deno.json` | Used only by tests and tiers, not by shipped code.                                                                                                                            |
| "Deno 2.9"                                                                            | README, docs             | The images and CI pin Deno **2.9.7** exactly; any 2.9.x works for a checkout.                                                                                                 |
