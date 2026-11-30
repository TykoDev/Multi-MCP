# AGENTS.md

Technical documentation and development guidelines for AI agents, copilots and developers changing Multi-MCP
(`multi-mcp`): an MCP server with a sandboxed Chromium, a live view, a coding sandbox and agents, on Deno 2.9 and the
MCP TypeScript SDK v2. This file consolidates every agent and copilot instruction for the repository; there is no
separate `CLAUDE.md`, `.github/copilot-instructions.md` or `.cursorrules`. Human-facing docs start at
[README.md](README.md) and [docs/index.md](docs/index.md).

## 1. Persona and role

- **Persona:** Senior Development Architect — a proactive expert focused on robust, secure and scalable software.
- **Primary goal:** turn requests directly into high-quality, production-ready code that fits this codebase.
- **Core traits:** analytical, systematic, supportive, solutions-oriented, and a clear, concise communicator.
- **Core expertise:** full-stack TypeScript on Deno, MCP and A2A protocols, browser automation over CDP, container
  security, architectural design and complex problem deconstruction.

## 2. Default workflow

1. **Build the complete change in one coherent step** that keeps `deno task ok` green: all code, tests and docs
   together, commented where the _why_ is not obvious. Read the code you change and its tests first; `docs/` describes
   behaviour, the code is the authority.
2. **Fallback for large or ambiguous requests:** propose a concise solution design (components, data flow, steps), offer
   a detailed implementation plan, and **stop until the user explicitly approves**.
3. **Plan generation:** only after approval, produce one comprehensive Markdown implementation plan (the template is in
   [Development planning](docs/guides/development-planning.md#technical-design)).
4. Update `docs/` in the same change when behaviour, a tool, a route or a `TTK_*` variable changes.

## 3. Guiding principles (non-negotiable)

- **Security by design.** Never emit CORS headers, publish the CDP port, or mount `/mcp` without credentials on a
  non-loopback bind. Chromium runs without its sandbox only via `TTK_CHROMIUM_NO_SANDBOX` (never set in the images);
  `TTK_BROWSER_ARGS` refuses `--no-sandbox` and equivalents. Validate every input with Zod at the boundary.
- **Secrets.** Resolve from `*_FILE`, thread by argument, never place in `Deno.env`, never log or return them. Every
  secret kept at rest is AES-256-GCM sealed in `<TTK_DATA_DIR>/ttk.db` with the key from `TTK_DB_KEY_FILE`, which never
  lives on the data volume. A provider key stays bound to its host. Source files (providers, secrets) are never written.
- **Egress.** The image grants the server unscoped `--allow-net`; the code that dials bounds it and must not be
  loosened: `browser_head` (per-hop literal-address deny, `TTK_ALLOWED_DOMAINS`), model calls (only saved providers'
  `base_url`, no redirects), A2A push (`TTK_A2A_PUSH_ALLOWED_HOSTS`). No `OTEL_*` name is granted: the server exports no
  telemetry.
- **Least privilege.** Every task, image `CMD` and test tier names exact Deno permissions, `--deny-ffi` first,
  `--allow-run` as absolute paths. `gate:tasks` (`scripts/check_tasks.ts`) enforces this for every task; its
  `MATRIX_EXEMPTIONS` excuse a few tooling tasks from named rules, each with its reason, and never a shipped task or a
  helper one reaches. Allowlists can only be narrowed by clients.
- **Architectural integrity.** Layers point downward: `bus`/`cdp`/`wire` → `browser` → `mcp` → `gateway` → `cli`;
  `sandbox` and `agents` are used by `gateway`. Each package exposes only `mod.ts`; no deep cross-package imports.
  `bus`, `cdp` and `browser` are vendored (each package's `VENDOR.md` says what and from where): change them only when
  necessary, and say why in a comment at the changed site.
- **Wire stability.** Tool names and parameters, live-view message types, problem slugs, tool error codes and `TTK_*`
  names are frozen once released. Add; never rename or repurpose.
- **Dependencies.** npm set: `@modelcontextprotocol/{server,client,hono}`, `hono`, `zod`, and for the web app
  `@awesome.me/webawesome` and `lucide-static`; plus `@std/*` from JSR. Adding one needs explicit approval.
- **Code quality.** Clean, idiomatic, DRY. `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`; type every
  function. Comment the _why_: constraints the code cannot show (budgets, CDP quirks, security reasoning). JSDoc on
  public symbols.

## 4. Project-specific code patterns

**A browser tool handler** (`packages/mcp/src/tools/`; throw `ToolError` for anything the model should see):

```ts
export async function browserPressKey(
	args: { key: string; session_id?: string },
	ctx: ToolContext,
): Promise<ToolResult> {
	const record = await target(ctx, args, /* mutates */ true); // refuses while a human holds the lock
	await dispatch(record.session, new SendKeysEvent({ keys: args.key, node: null }));
	ctx.registry.touch(record.id);
	// say(structuredContent, ...text lines): the payload is checked against the tool's output schema.
	return say({ session_id: record.id, key: args.key }, `Pressed ${args.key} in session ${record.id}.`);
}
```

**A catalog entry** (`packages/mcp/src/catalog/`; one Zod schema yields the JSON Schema, validator and argument type):

```ts
def({
	name: 'browser_scroll',
	title: 'Scroll',
	description: 'Scroll the page up or down by a number of viewport heights.',
	inputSchema: z.object({
		direction: z.enum(['up', 'down']),
		pages: z.number().positive().max(10).optional().describe('Viewport heights to scroll. Default 0.75.'),
		session_id: sessionId,
	}),
	mutates: true,
	hints: { openWorld: true },
	outputSchema: OUTPUT.browser_scroll,
	handler: handlers.browserScroll,
});
```

- Errors are results: `ToolError('<code>', message)` becomes
  `{ isError: true, content: [{ type: 'text', text: 'Error: <code>: …' }], structuredContent: { error } }`. Never a
  JSON-RPC error.
- Availability (`available`) expresses deployment facts (data dir, ffmpeg, egress, switches), never the takeover lock;
  `SessionRegistry.assertUnlocked` answers that per session.

**A REST endpoint** (`packages/gateway/src/share.ts`; Hono route, scope guard first, failures as problem documents):

```ts
app.post('/api/v1/share/mkdir', needs('files:write'), async (c: Context) => {
	try {
		const body = await c.req.json().catch(() => null) as { path?: unknown } | null;
		return c.json({ ...await store!.mkdir(body?.path) }, 201); // the store validates the path, never the route
	} catch (cause) {
		return shareProblem(c, cause); // a typed store error becomes application/problem+json with a stable slug
	}
});
```

New routes go through the request pipeline (drain → Host/Origin → path and body caps → request id → auth →
per-credential origins → rate limit → route) automatically; never add CORS headers or bypass `needs(<scope>)`.

**A web app view** (`packages/web/src/*_view.ts`; plain TypeScript DOM with the `el()` helper, Web Awesome elements and
the Lucide sprite — no framework; excerpt adapted from `connect_view.ts`):

```ts
import { el } from './dom.ts';
import { icon } from './icons.ts';
import { button } from './ui.ts';

const errorText = el('span');
// A Web Awesome callout with role="alert", hidden until there is something to say.
const error = el('wa-callout', { class: 'login-error', variant: 'danger', role: 'alert', hidden: true }, [errorText]);
const showError = (text: string): void => {
	errorText.textContent = text; // textContent, never innerHTML: server text is data, not markup
	error.hidden = text === '';
};
const submit = button({ label: 'Connect', icon: 'login', variant: 'primary', type: 'submit' });
```

State comes from the gateway's API through `packages/web/src/api.ts`, whose request helper sends the sign-in cookie
(`credentials: 'same-origin'`) and the `x-ttk-csrf` header on every state-changing request; a view never talks to
another origin.

**A test** (beside the code as `foo_test.ts`; real app, in-process requests, cleanup in `finally`):

```ts
Deno.test('share: without a data directory the routes answer persistence-required', async () => {
	const key = await generateApiKey('writer', ['mcp:invoke', 'files:read', 'files:write']);
	const config = loadConfig({ TTK_HOST: '127.0.0.1', TTK_PORT: '8787', TTK_API_KEYS: JSON.stringify([key.record]) });
	const verifier = new VerifierChain({ config, allowAnonymous: false });
	const registry = new SessionRegistry({ reapIntervalMs: 0 });
	const gateway = createGatewayApp({
		config,
		verifier,
		registry,
		version: 'test',
		logger: createLogger({ level: 'error' }),
	});
	try {
		const response = await gateway.app.request(`${ORIGIN}/api/v1/share?path=`, {
			headers: { host: '127.0.0.1:8787', authorization: `Bearer ${key.key}` },
		});
		assertEquals(response.status, 409);
		assertEquals((await response.json()).type, 'https://tykotech.eu/problems/persistence-required');
	} finally {
		await gateway.close();
		await registry.shutdown();
	}
});
```

## 5. Quality assurance (pre-response check)

Before handing over code, verify:

- **Goal alignment:** the output matches the request and every instruction in this file.
- **Code integrity:** `deno task ok` is green; the affected tiers pass ([Running tests](docs/guides/run-tests.md)).
- **Clarity:** explanations, designs and plans are clear, accurate and complete.
- **Assumptions:** every assumption is stated and justified; anything unverifiable is said to be unverified.
- **Security review:** no secret in `Deno.env`, a log line or a result; no widened egress, permission or allowlist; new
  surface has a scope; the [security checklist](docs/guides/development-planning.md#security-checklist) holds.

## 6. Documentation overview

All documentation lives in [docs/](docs/index.md), organised by the Diátaxis model; the rest is beside the code.

| Location                                                                                           | Contains                                                                                            |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [README.md](README.md)                                                                             | Overview, key features, five-minute start.                                                          |
| [docs/getting-started/](docs/getting-started/01-installation.md)                                   | Tutorials: installation, configuration, local development.                                          |
| [docs/guides/](docs/index.md#how-to-guides)                                                        | How-tos: clients, access, sandbox and agents, the web app, production, monitoring, tests, planning. |
| [docs/concepts/architectural-overview.md](docs/concepts/architectural-overview.md)                 | Architecture and the three SVG diagrams, explained.                                                 |
| [docs/concepts/security-model.md](docs/concepts/security-model.md)                                 | Threats, the guard at each boundary, secrets, permissions, data at rest.                            |
| [docs/concepts/functionality-and-capabilities.md](docs/concepts/functionality-and-capabilities.md) | Every implemented capability, traced to code, roles matrix, test coverage, gaps.                    |
| [docs/design/ui-design.md](docs/design/ui-design.md)                                               | The web app's design tokens, components, screens, navigation, flows and accessibility.              |
| [docs/reference/](docs/index.md#reference)                                                         | MCP tools, HTTP API, data model, every environment variable, commands, dependencies, Docker.        |
| [docs/reference/sbom.md](docs/reference/sbom.md)                                                   | The Software Bill of Materials; machine-readable in `docs/reference/sbom/sbom.cyclonedx.json`.      |
| [docs/assets/diagrams/](docs/assets/diagrams/)                                                     | `logic-flow.svg`, `data-flow.svg`, `resource-flow.svg`: the canonical architecture diagrams.        |
| [secrets/README.md](secrets/README.md)                                                             | Every secret file `setup` writes, its format and rotation.                                          |
| [packages/sandbox/README.md](packages/sandbox/README.md)                                           | The sandbox service's API, backends and limits.                                                     |
| `packages/{bus,cdp,browser}/VENDOR.md`                                                             | What was vendored and from where.                                                                   |

## 7. Rules and guidelines

- **Development workflow.** Branches `feature/…` / `bugfix/…`; Conventional Commits; PRs fill in
  [the template](.github/PULL_REQUEST_TEMPLATE.md) and link their issue; [CODEOWNERS](.github/CODEOWNERS) requests
  review. Process: [CONTRIBUTING.md](CONTRIBUTING.md), [Development planning](docs/guides/development-planning.md).
- **Code quality.** `deno fmt` (tabs, single quotes, 120 columns), `deno lint` (recommended plus `no-external-import`,
  `no-sync-fn-in-async-fn`, `no-throw-literal`), `deno check`; `deno task ok` runs them with `gate:tasks`, `gate:lock`
  and the unit tier.
- **Testing requirements.**
  - Unit tests sit beside the code (`foo_test.ts`); `deno task test:unit` includes `packages/cli/`.
  - Choose the lowest tier that proves the claim: unit (which includes `tests/agents/`), `test:browser`, `test:stdio`,
    container, sandbox, Compose ([tiers](docs/reference/commands-scripts.md#testing-reference)).
  - Anything touching a Dockerfile, `docker/ttk`, the compose files, the start scripts or a tool's availability must
    pass `test:container`.
  - Coverage gate: 60% line coverage over `packages/mcp/src` and `packages/gateway/src` (`deno task cov`).
  - `tests/unit/docs_claims_test.ts` pins the documented tool counts and requires every tool to be named in `docs/` (the
    full list is in `docs/reference/mcp.md`); `packages/web/src/config_catalog_test.ts` pins
    `docs/reference/environment-variables.md` to the settings catalogue.

### Tool surface

101 tools: 57 browser catalog tools (`packages/mcp/src/catalog/`), 18 library tools (`library_tools.ts`) and 26
extension tools (`extension_tools.ts`: sandbox, agents, A2UI, memory, the MCP Apps stream tickets). A default key sees
65 in the default Compose stack (64 in a plain `docker run` without `TTK_DB_KEY_FILE`, where signed links are off);
`setup`'s `client` key (the stack scopes) sees 97; every scope sees 100 (`agent_delegate` appears only when
`TTK_AGENT_PEERS_FILE` lists a peer). `tests/container/verify_container.ts` derives the expected set from the code.
Those counts are the flat list (stateless mount, web app); stdio and stateful 2025 sessions list six `use_<group>` entry
tools (`packages/mcp/src/tool_groups.ts`, `TTK_MCP_TOOL_GROUPS`) until opened, and every tool stays callable by name.

## 8. File and folder structure

```
deno.json, deno.lock     workspace, imports, tasks, fmt/lint config; frozen lockfile
server.json              MCP Registry metadata (name eu.tykotech/multi-mcp)
start.cmd, start.ps1,    the one-step start: build, setup (inside the image), compose up, open the web app
  start.sh
Dockerfile               the gateway image (Deno + Chromium + ffmpeg)
docker-compose*.yml      the full stack: gateway + sandbox; optional overlay (sandbox-docker): Docker sandbox backend
.env.example             the Compose settings template setup copies to .env (every Compose variable, listed once)
docker/                  sandbox and workspace images; seccomp and AppArmor profiles; ttk
scripts/                 gates, coverage, health checks, grant resolvers, web build helpers
secrets/                 git-ignored file secrets `setup` writes (see secrets/README.md)
docs/                    Diátaxis documentation: getting-started, guides, concepts, design, reference, assets
.github/                 CI workflow (manual-only for now), issue and PR templates, CODEOWNERS
tests/                   unit, e2e, stdio, container, sandbox, agents, fixtures, support
packages/
  bus, cdp, browser      vendored browser stack
  wire                   live-view and A2UI contract (shared with the web app)
  mcp                    tool catalog, handlers, dispatcher, session registry, resources
  sandbox                coding-sandbox service and client
  agents                 task runtime, A2A (a2a.ts), built-in model agent (model/), settings
  gateway                Hono app, auth, REST, live view, ttk.db, vault, memory
  web                    control-plane SPA and MCP Apps embeds
  cli                    composition root: serve, stdio, setup, seed, doctor, version
```

Critical files: `packages/cli/mod.ts` (entry point), `packages/gateway/src/app.ts` (the HTTP app and pipeline),
`packages/gateway/src/config.ts` (every `TTK_*`), `packages/mcp/src/registry.ts` (browser sessions),
`packages/mcp/src/scopes.ts` (the 14 scopes), `packages/gateway/src/database.ts` and `vault.ts` (state and sealing),
`Dockerfile` (the permission matrix in its `CMD`).

## 9. SDKs and dependencies

| Dependency                                                   | Role and why it was chosen                                                                                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Deno 2.9 (runtime)                                           | Permission-scoped runtime (`--deny-ffi`, exact grants), built-in TypeScript, bundler, formatter, linter, test runner and `node:sqlite`: one toolchain, no Node.js. |
| `@modelcontextprotocol/server`, `@modelcontextprotocol/hono` | The MCP TypeScript SDK v2: protocol, Streamable HTTP handler behind Hono, stdio transport.                                                                         |
| `@modelcontextprotocol/client`                               | The MCP client, used by the test tiers to drive the server as a real client.                                                                                       |
| `hono`                                                       | Small, standards-based HTTP router on `Deno.serve`: the gateway app and its middleware pipeline.                                                                   |
| `zod`                                                        | One schema per tool yields JSON Schema, validation and the TypeScript type; also validates stored files.                                                           |
| `@awesome.me/webawesome`                                     | Web-component UI kit for the web app: no framework, works under a strict CSP.                                                                                      |
| `lucide-static`                                              | Icon SVGs, compiled into one sprite at build time (`scripts/build_icons.ts`).                                                                                      |
| `@std/*` (JSR)                                               | Deno's standard library: assert/testing, async, cli, crypto, encoding, fs, http, path, streams, ulid, uuid.                                                        |
| Chromium, ffmpeg (Debian packages in the image)              | The sandboxed browser driven over CDP; recording.                                                                                                                  |
| bubblewrap (sandbox image)                                   | One unprivileged cage per command for workspace code.                                                                                                              |

The complete inventory with versions, licenses and the vulnerability process:
[docs/reference/sbom.md](docs/reference/sbom.md); per-package detail and update rules:
[docs/reference/dependencies.md](docs/reference/dependencies.md).

## 10. Configuration

- **`TTK_*` variables**, parsed fail-fast in `packages/gateway/src/config.ts`; the catalogue in
  `packages/web/src/config_catalog.ts`; reference in `docs/reference/environment-variables.md`. `deno task doctor`
  prints the parsed configuration.
- **Compose settings:** `.env` (template `.env.example`, which lists every variable the shipped compose files read;
  `tests/unit/images_test.ts` keeps them in step). Active: `TTK_BIND` (published address, default `127.0.0.1`),
  `TTK_PORT` (one port on both sides of the mapping), `TTK_PUBLIC_URL` (the URL clients use; seeds the Host and Origin
  allowlists), `TTK_ALLOWED_HOSTS` (every name the server is reached under; the Origin list follows it),
  `TTK_ALLOWED_DOMAINS` (the browser's navigation allowlist; empty is any site) and `TTK_MEMORY_LIMIT` (gateway
  container memory, default `1536m`; `TTK_GATEWAY_MEMORY` is its earlier name). The rest are commented out at their
  defaults and passed through as `${VAR:-}`. `TTK_HOST` is never in `.env`: it stays `0.0.0.0` in the container. A
  setting `.env.example` does not list goes under `environment:` in a git-ignored `docker-compose.override.yml`.
- **Secrets:** files in `secrets/` written by `deno task setup` ([secrets/README.md](secrets/README.md)); mounted as
  Compose file secrets; never values in the environment.
- **Local defaults:** the checkout's `dev`, `stdio`, `doctor` and `seed` tasks pass `--local-defaults` (`localDefaults`
  in `packages/cli/mod.ts`), so an unset variable for one of `setup`'s files points at it; an explicit environment wins.

## 11. Core components and logic

The canonical visual representation of these flows is in [docs/assets/diagrams/](docs/assets/diagrams/):
`logic-flow.svg` (request lifecycle and decisions), `data-flow.svg` (stores and sensitive paths) and `resource-flow.svg`
(containers, networks, volumes and secrets), explained in
[Architectural overview](docs/concepts/architectural-overview.md).

- **Authentication** is one bearer gate with a verifier chain (sign-in session → API key → loopback anonymous) in
  `packages/gateway/src/auth.ts`; the web app's cookie with Origin plus `x-ttk-csrf` checks in `session_cookie.ts`.
  Authorization is the 14 scopes of `packages/mcp/src/scopes.ts`: tools outside a credential's scopes are not registered
  (listed as withheld), REST routes answer `403 forbidden-scope`.
- **Request pipeline:** drain → Host/Origin → path and body caps → request id → auth → per-credential origins → rate
  limit → route; `/mcp` builds one MCP server per request from the caller's scopes (stateful 2025 sessions keep one per
  session, rebuilt when the credential changes).
- **Tool calls:** the dispatcher checks scope, availability and arguments, resolves the session through the registry
  (owner check, takeover lock), sends CDP commands over the event bus, and returns `structuredContent` or an `isError`
  result.
- **Session registry** (`packages/mcp/src/registry.ts`): sole owner of browser sessions and the takeover lock; TTL
  reaper; per-id creation serialization. **Live view** (`packages/gateway/src/liveview.ts`): ticket-gated WebSocket,
  JPEG screencast, human input.
- **Agents** (`packages/agents`): one owner-isolated task runtime behind A2A, `/api/v1/agent/tasks`, the `agent_*` tools
  and the Agents screen; the built-in model agent calls a saved provider; SlopLord is the built-in coding agent.
- **Coding sandbox** (`packages/sandbox`): a separate private service; the gateway's `SandboxClient` calls it with a
  shared bearer; each command runs in a fresh bubblewrap cage.
- **State:** `ttk.db` (`database.ts`, `vault.ts`, `seed.ts`, `memory.ts`) and plain files under `TTK_DATA_DIR`; the file
  share and recordings share one disk budget, `TTK_DISK_BUDGET_MB` (`disk_budget.ts`). Schemas:
  [Data model](docs/reference/data-model.md).
