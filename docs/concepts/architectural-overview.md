# Architectural overview

How Multi-MCP is put together, and why. This page explains the shape of the system; exact tools, routes and settings are
in the reference pages ([MCP](../reference/mcp.md), [HTTP API](../reference/api-endpoints.md),
[environment variables](../reference/environment-variables.md)), and the rules a change follows are in
[AGENTS.md](../../AGENTS.md).

## The system in one paragraph

One Deno process, the **gateway**, owns a pool of sandboxed Chromium browsers. It exposes them as MCP tools for models,
as a live view for people, and through REST and A2A APIs for operators and other agents. A second, private service, the
**coding sandbox**, runs commands for the `sandbox_*` tools in throw-away bubblewrap cages; it has no published port and
is reachable only from the gateway. State the gateway keeps lives in one SQLite database, `ttk.db`, whose secrets are
sealed with AES-256-GCM, and in plain files under `TTK_DATA_DIR`. Nothing else is required: model providers, secret
providers and A2A peers are optional and configured by an administrator.

```
         MCP clients ─┐                       ┌─ websites (Chromium)
people (web app) ─────┼──▶ gateway (Deno) ────┼─ model providers (optional)
       A2A agents ────┘      │   │            └─ A2A push hosts, secret providers (optional)
                             │   └──▶ coding sandbox ──▶ package registries, git hosts
                             └──▶ ttk.db + TTK_DATA_DIR
```

## Layers and packages

The code is a Deno workspace of ten packages. Dependencies point one way: `bus` / `cdp` / `wire` → `browser` → `mcp` →
`gateway` → `cli`, with `sandbox` and `agents` used by `gateway`. Each package exposes only its `mod.ts`; no package
imports another package's internals.

| Package   | Role                                                                                                                                                                            | Notes                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `bus`     | Typed async event bus.                                                                                                                                                          | Vendored (`VENDOR.md`).                                   |
| `cdp`     | Chrome DevTools Protocol client and the Chromium launcher (picks a free loopback port for `--remote-debugging-port`).                                                           | Vendored.                                                 |
| `browser` | Sessions, tabs, watchdogs (crash, downloads, storage state, recording …) and the DOM serializer that indexes elements.                                                          | Vendored.                                                 |
| `wire`    | The live-view message contract and the A2UI schemas, shared by the gateway and the browser bundle; depends only on Zod.                                                         |                                                           |
| `mcp`     | Tool catalog (`catalog/`), handlers (`tools/`), dispatcher (`dispatch.ts`), session registry (`registry.ts`), resources, capability block, library, scopes, tool groups.        |                                                           |
| `sandbox` | The coding-sandbox service (`service.ts`, cages, proxies, Docker backend) and the `SandboxClient` the gateway uses.                                                             | Runs in its own container.                                |
| `agents`  | Task runtime (`runtime.ts`), A2A server and peer client (`a2a.ts`), push delivery (`push.ts`), the built-in model agent (`model/`), agent settings.                             |                                                           |
| `gateway` | The Hono app (`app.ts`), process composition (`server.ts`), auth, `/mcp`, REST, live view, recorder, event streams, users and sign-ins, `ttk.db`, vault, memory, configuration. |                                                           |
| `web`     | The control-plane single-page app and the MCP Apps embeds (live view, A2UI surface, terminal).                                                                                  | Bundled by `deno task build:web`; served as static files. |
| `cli`     | Composition root: `serve`, `stdio`, `setup`, `seed`, `doctor`, `version`.                                                                                                       |                                                           |

**Why vendored?** `bus`, `cdp` and `browser` came from an upstream browser-automation stack (each `VENDOR.md` names the
source). Keeping them as separate packages with their own `mod.ts` lets the MCP layer depend on a stable surface, and
the rule "change them only when necessary, and say why at the changed site" keeps future re-syncs reviewable.

**Why one-way layers?** The browser stack knows nothing about MCP, MCP knows nothing about HTTP, and HTTP knows nothing
about the CLI. That is what lets the same `mcp` package serve the Streamable HTTP mount, the stdio transport and the
agent runtime (which calls tools through the same dispatcher), and lets each layer be tested on its own tier.

## How the process starts

`packages/cli/mod.ts serve` loads the configuration (`packages/gateway/src/config.ts`, fail-fast on any invalid `TTK_*`
value) and calls `startGateway` (`packages/gateway/src/server.ts`), which composes the process in this order:

1. **Bind policy and feature notes** — warns about a non-loopback bind; default-on switches that cannot run are turned
   off with one log line each.
2. **Data store** — opens `<TTK_DATA_DIR>/ttk.db`, unlocks the vault with `TTK_DB_KEY_FILE` and copies never-seeded
   providers and browser secrets in (`openDataStore`, `seed.ts`). A secret with nowhere encrypted to go refuses startup.
3. **Session registry** — the sole owner of browser sessions (limits, TTL, browser path and arguments, Chromium sandbox,
   the domain allowlist, session ownership, secret redaction).
4. **Users, sign-ins and the verifier chain** — `users.json` seeded once from `TTK_ADMIN_USER(_FILE)`, `logins.json`,
   and `VerifierChain`; the API-key file is watched so a revocation applies without a restart.
5. **Egress proof** — `browser_head` is offered only when the permissions API proves an outbound grant beyond loopback.
6. **Private services** — the `SandboxClient` and `ServiceHealth`, which probes the sandbox every 30 s.
7. **Library, link-signing key, model providers, memory, agent settings** — each only where a data directory exists.
8. **The Hono app** (`createGatewayApp`) and `Deno.serve` on `TTK_HOST:TTK_PORT`.

Shutdown runs the reverse with a 5 s budget: drain (no new session, ticket or live-view socket), stop the key watch and
health probe, close MCP handlers and streams, finalise recordings, close browsers, stop the listener, close the
database.

`deno task stdio` composes the same registry, data store and tool builder without HTTP: a stdio client skips the request
pipeline and runs with `TTK_ANON_SCOPES`.

## The request pipeline

Every HTTP request passes the same ordered checks before a route sees it. The order matters: cheap header checks come
before any body is read, and authentication comes before anything that needs a principal.

| #  | Stage                  | Where                                    | Refusal                                   |
| -- | ---------------------- | ---------------------------------------- | ----------------------------------------- |
| 1  | Drain                  | `app.ts` (`front`)                       | `503 service-unavailable` for new work    |
| 2  | Host allowlist         | `app.ts` (`front`)                       | `400 host-forbidden`                      |
| 3  | Origin allowlist       | `app.ts` (`front`)                       | `403 origin-forbidden`                    |
| 4  | Path ambiguity         | `request_path.ts`                        | `400 invalid-request`                     |
| 5  | Body cap               | `body_cap.ts`                            | `413 payload-too-large`                   |
| 6  | Request id             | `app.ts`                                 | —                                         |
| 7  | Authentication         | `app.ts`, `auth.ts`, `session_cookie.ts` | `401` bearer challenge, `403 csrf-failed` |
| 8  | Per-credential origins | `origins.ts`                             | `403 origin-forbidden`                    |
| 9  | Rate limit             | `ratelimit.ts`                           | `429 rate-limited`                        |
| 10 | Route                  | `app.ts` and attached modules            | `404 not-found`, `403 forbidden-scope`    |

Two details the table does not show: the MCP SDK's Hono adapter (`createMcpHonoApp`) applies the same process-wide Host
and Origin lists again inside the app, and **public paths** (`/healthz`, sign-in, agent cards, the live-view socket, the
SPA and its assets, and the signed-link route while signed links are on) skip authentication. With no credential
configured and a loopback bind, requests run as an anonymous principal holding `TTK_ANON_SCOPES`; on any other bind the
`/mcp` mount does not exist without credentials.

## Diagrams

The three diagrams below are standalone SVG files in [`docs/assets/diagrams/`](../assets/diagrams/). They share one
visual language: rectangles are components or processes, cylinders are data stores, rounded rectangles are external
systems, diamonds are decisions; each has its own legend.

### Logic flow

![Logic flow: one request through the gateway](../assets/diagrams/logic-flow.svg)

**What it shows.** The control flow of one HTTP request, in four stages, plus the loops that run beside requests. Stage
1 is the outer `front` Hono app: drain, Host, Origin, path and body checks, each with its refusal drawn as a red dashed
path to the problem document it returns. Stage 2 is the middleware inside the app: request id, the public-path and
anonymous-loopback shortcuts, the verifier chain (a `ttks_` sign-in token, then an API key from `TTK_API_KEYS`, then an
account key from `users.json`), the CSRF check for cookie-authenticated changes, the per-credential origin list and the
rate limit. Stage 3 routes the request: REST, A2A, live view and static files on one side; on the other, `/mcp` checks
`mcp:invoke`, picks the stateful mount (a 2025-era client with an `Mcp-Session-Id`) or a per-request server, and enters
`dispatchToolCall`. Stage 4 runs the tool: an optional human confirmation for destructive tools, the handler, the
session registry's owner and takeover-lock check, the browser stack and Chromium, then output-schema validation and
secret redaction on the way out.

**Design decisions it reflects.**

- **Refuse early and cheaply.** Header checks and the body cap run in the outer app before the adapter's JSON parser can
  read anything, so an oversized or misaddressed request costs no parse.
- **Stateless MCP by default.** Each request builds an MCP server from the caller's current scopes and the deployment's
  live state, so `tools/list` is exactly what that caller can do now; a revoked scope disappears on the next request.
  Browser state does not live in the MCP server but in the registry, addressed by `session_id`.
- **Errors are results.** Past routing, every failure a model can act on is a tool result with a stable code
  (`scope-required`, `feature-unavailable`, `invalid-arguments`, `human-has-control`, …), never a JSON-RPC error. The
  one exception is an unknown tool name, which the SDK answers as JSON-RPC invalid params.
- **One exit for results.** Every tool result passes output-schema validation and `redactDeep`, so a typed secret that a
  page echoes back can never leave through any tool.
- **Background work is bounded and observable.** The registry reaper, the 30 s sandbox health probe, the API-key file
  watcher, the agent task reaper and the rate-limit sweeper each change tool availability or authority through the same
  notifications clients already listen to (`tools/list_changed`, resource updates), rather than through side channels.

### Data flow

![Data flow: external entities, processes and stores](../assets/diagrams/data-flow.svg)

**What it shows.** A level-1 data-flow diagram. On the left, the three kinds of caller (MCP clients, people in the web
app, A2A peers) and the read-only inputs under `/run/secrets`; on the right, the outside services (websites, model
providers, A2A push receivers, package registries and git hosts); secret providers (HashiCorp Vault KV v2, 1Password
Connect) at the bottom left. Between them, nine numbered processes and the stores each reads or writes: `ttk.db`, the
account JSON stores, the agent and MCP state files, the file share and recordings, browser profiles and storage states,
the in-memory rings, and the sandbox's `ttk-code` volume. Thick magenta flows with a padlock carry credentials or
secrets.

**Design decisions it reflects.**

- **Secrets are sealed at rest and threaded by argument.** Secret files are read through `*_FILE` paths, never placed in
  the environment, copied into `ttk.db` once (seeding), and stored there as AES-256-GCM ciphertext whose associated data
  binds each value to its name. The key comes from `TTK_DB_KEY_FILE`, which never lives on the data volume. A2A push
  tokens in `agents/tasks.json` are sealed with an HKDF subkey of the same key.
- **Credentials are compared, not stored.** API keys and account keys are kept as SHA-256 digests, passwords as
  PBKDF2-SHA256 hashes, sign-in tokens as SHA-256 digests in `logins.json`.
- **A provider key stays bound to its host.** The agent's transport dials only the saved provider's `base_url` with
  `redirect: 'error'`, so a key can never be forwarded to another host.
- **Browser secrets are typed, never shown.** A model refers to a secret by name; the value is typed into Chromium and
  every result is redacted on the way back.
- **What is not encrypted is said plainly.** Browser profiles, storage states, the file share, memory items and task
  files are plain files on the data volume: protect the volume and its backups.
- **Some state is deliberately ephemeral.** Browser sessions, event rings, network logs, audit ledgers, live-view
  tickets and rate-limit counters live only in memory and start empty after a restart.

### Resource flow

![Resource flow: the default Compose stack](../assets/diagrams/resource-flow.svg)

**What it shows.** The runtime topology of the default Compose stack. On the host: the start script, `.env`, the
`secrets/` directory that `setup` writes, the seccomp and AppArmor profiles, and an optional
`docker-compose.override.yml`. Inside the Compose project: the `sandbox` container (sandbox service on `:8080`,
bubblewrap cages, egress proxies) and the `tykotech-mcp` container (`dumb-init`, the Deno server on `:8787`, Chromium,
ffmpeg), each with its image, user, limits and health check in its header; the three networks (`default`,
`sandbox-private` with `internal: true`, `sandbox-egress`); the `ttk-data` and `ttk-code` volumes; and the optional
Docker-backend overlay. Outside: clients reach the published port `${TTK_BIND:-127.0.0.1}:8787`, Chromium reaches
websites, the server reaches optional outbound services, and only the sandbox's proxies reach registries and git hosts.

**Design decisions it reflects.**

- **Two containers, two trust levels.** The gateway runs Chromium with Chromium's own setuid sandbox (which is why
  `no-new-privileges` is deliberately absent and a custom seccomp profile is required). The sandbox runs untrusted build
  commands, so it is read-only, drops every capability, keeps `no-new-privileges` and runs each command in a fresh
  namespace with no network.
- **The sandbox is private.** It publishes no port and sits on `sandbox-private`, an internal network; its only route
  out is `sandbox-egress`, used by the service's own CONNECT and git proxies, never by a cage.
- **No start-up coupling.** There is no `depends_on`: the gateway starts without the sandbox and offers the `sandbox_*`
  tools only while the sandbox's `/healthz` answers. A broken sandbox costs only its tools.
- **Only one port.** The CDP port stays on loopback inside the gateway container and is never published.
- **Secrets travel as Docker secrets.** Every secret file is mounted read-only under `/run/secrets` and read by path;
  the sandbox revokes its own read grant after reading its token.
- **Back up two things, separately.** `ttk-data` (and `ttk-code` for workspaces) holds the state; `secrets/ttk_db_key`
  holds the key that opens `ttk.db`. Kept together, a stolen backup would open itself.

**Not in the repository.** TLS termination is operator-supplied (the production guide shows Caddy and nginx examples),
so it appears as a dashed "unverified" box. The gateway has no CPU limit in Compose; the sandbox is limited to two CPUs.
Compose prefixes network and volume names with the project name.

A raster copy of the resource-flow diagram is at
[`docs/assets/architecture-diagram.png`](../assets/architecture-diagram.png) for places that cannot show SVG.

## Where to go next

- [Security model](security-model.md) — what guards each boundary drawn above, and where each guard ends.
- [Functionality and capabilities](functionality-and-capabilities.md) — what the system does, feature by feature.
- [Data model](../reference/data-model.md) — the data directory, `ttk.db` tables and every store in the data-flow
  diagram.
- [Docker reference](../reference/docker-reference.md) — images, Compose services, overlays and maintenance.
- [Development planning](../guides/development-planning.md) — the rules a change follows and how to add a tool.
