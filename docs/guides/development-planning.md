# Development planning

How to plan, build, review and ship a change to Multi-MCP. The binding rules are in [AGENTS.md](../../AGENTS.md); this
page turns them into a process. How to contribute in general: [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Planning process

### Evaluating a feature request

Feature requests arrive through the [feature request template](../../.github/ISSUE_TEMPLATE/feature_request.md). A
request is a good fit when it passes every ground rule there and in AGENTS.md:

| Criterion        | Question                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Security posture | Does it keep the Chromium sandbox, secrets discipline, scopes, the domain allowlist and the egress bounds intact?                                            |
| Model access     | Does model access stay operator-controlled (the client's model through sampling, or a provider an administrator configured; never a key in the environment)? |
| Dependencies     | Can it be built on Deno, `@std/*` and the approved npm set? A new dependency needs explicit approval.                                                        |
| Wire stability   | Does it only _add_ tool names, parameters, message types, problem slugs, error codes and `TTK_*` names? Renaming or repurposing released ones is refused.    |
| Architecture     | Does it fit the downward layering (`bus`/`cdp`/`wire` → `browser` → `mcp` → `gateway` → `cli`) without deep imports or edits to vendored packages?           |
| Testability      | Is there a tier that can prove it ([Running tests](run-tests.md))?                                                                                           |

### Technical design

A change that is large or ambiguous gets a short design before code, and waits for approval. Use this template in the
issue or PR description:

```markdown
## Problem

What the user cannot do today, and who is affected.

## Design

- Components: packages and modules touched (name the layer of each).
- Data flow: what enters, where it is validated, where it is stored (ttk.db table, file under TTK_DATA_DIR, memory).
- Surface: new tools / parameters / routes / TTK_* variables / live-view messages (all additive).
- Security: scopes required, availability, secrets handling, egress, what an untrusted page or model could do with it.
- Permissions: any change to a task's or image CMD's Deno grants.

## Steps

1. …

## Tests

Which tier proves each step, and what fails without the change.

## Docs

Pages under docs/ that change.
```

### Implementation planning and task breakdown

1. **Read first.** The code you change and its tests; `docs/` describes behaviour but the code is the authority.
2. **Slice by layer.** A tool is a handler (`packages/mcp/src/tools/`), an output schema (`OUTPUT` in `schemas.ts`), a
   catalog entry (`catalog/*.ts`), the annotation `TABLE` and schema proof in the unit tests, a browser-tier test, and
   docs. A route is the gateway module, a scope check, a problem slug if new, a unit test, and the API reference.
3. **One coherent change.** Each slice keeps `deno task ok` green; do not leave a half-registered tool or an
   undocumented variable between commits.
4. **Size.** A task is small enough when one tier can prove it and one reviewer can read it in one sitting.

## Development guidelines

### Code review

- Every change arrives as a pull request from a `feature/…` or `bugfix/…` branch, filling in the
  [pull request template](../../.github/PULL_REQUEST_TEMPLATE.md) and linking its issue.
- [CODEOWNERS](../../.github/CODEOWNERS) requests the owner on every path; the security-sensitive surfaces
  (`packages/gateway/`, `packages/mcp/`, `Dockerfile`, `docker/`, `SECURITY.md`) are listed explicitly.
- Reviewers check the rules no tool enforces: layering and `mod.ts`-only imports, frozen wire names, secrets never in
  `Deno.env` or a log line, comments that explain _why_, JSDoc on public symbols, and the security considerations
  section of the PR.

### Testing before a PR

- `deno task ok` is green (fmt · lint · types · task gate · lock gate · unit tests).
- The tiers the change touches are green ([which](run-tests.md#choose-the-tier)); anything touching a Dockerfile,
  `docker/ttk`, the compose files, the start scripts or a tool's availability passes `test:container`.
- New or changed behaviour has a test at the lowest tier that proves it; coverage stays at or above 60%
  (`deno task cov`) over `packages/mcp/src` and `packages/gateway/src`.

### Documentation requirements

A change to behaviour, a tool, a route or a `TTK_*` variable updates `docs/` in the same change:

| Change                  | Update                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| A tool                  | [MCP reference](../reference/mcp.md) and the stated counts there, in `README.md` and in `AGENTS.md` (tests pin them).       |
| A route or problem slug | [API endpoints](../reference/api-endpoints.md).                                                                             |
| A `TTK_*` variable      | [Environment variables](../reference/environment-variables.md) and `packages/web/src/config_catalog.ts` (a test pins them). |
| Stored data             | [Data model](../reference/data-model.md).                                                                                   |
| A dependency            | [Dependencies](../reference/dependencies.md) and the [SBOM](../reference/sbom.md).                                          |
| User-visible behaviour  | The guide or tutorial that describes it; `CHANGELOG.md` under `[Unreleased]`.                                               |

### Definition of ready

An issue is ready for development when it has: a stated problem and expected behaviour; for a bug, reproduction steps
and `deno task doctor` output; for a feature, the ground rules checked and, if large, an approved design; the affected
packages and the test tier named.

### Adding a browser tool

1. Handler in `packages/mcp/src/tools/`, output schema in `OUTPUT` in `packages/mcp/src/schemas.ts`.
2. Catalog entry (`def({…})`) in `packages/mcp/src/catalog/*.ts`: name, title, description, Zod input schema, `mutates`,
   `outputSchema`, `handler`; optional `hints`, `scope` and `available`.
3. Pin it where the unit tier lists every tool: the annotation `TABLE` in `packages/mcp/src/catalog_test.ts` and the
   output-schema proof in `schemas_test.ts`. Add a browser-tier test in `tests/e2e/`.
4. Add it to [MCP reference](../reference/mcp.md#tools) and update the stated counts there, in `README.md` and in
   `AGENTS.md` (`tests/unit/docs_claims_test.ts` checks the docs).

### Rules and what enforces them

| Rule                                                                                                                | Enforced by        |
| ------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Tabs, single quotes, 120 columns                                                                                    | `deno fmt --check` |
| Recommended lint plus `no-external-import`, `no-sync-fn-in-async-fn`, `no-throw-literal`                            | `deno lint`        |
| `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`; every function typed                                    | `deno check`       |
| Packages expose only `mod.ts`; layers point downward                                                                | review             |
| Tool failures are results (`ToolError`), never JSON-RPC errors                                                      | dispatcher         |
| Every task names exact permissions, `--deny-ffi` first, absolute `--allow-run`                                      | `gate:tasks`       |
| Frozen once released: tool names and parameters, live-view message types, problem slugs, error codes, `TTK_*` names | review             |
| No secret in `Deno.env` or in plaintext at rest; resolve from `*_FILE`, seal with the vault                         | review, tests      |
| Comments explain constraints the code cannot show; JSDoc on public symbols                                          | review             |
| A change to behaviour, a tool, a route or a `TTK_*` variable updates `docs/` in the same change                     | review, tests      |

## Best practices

### Performance

There is no benchmark suite in the repository; performance is bounded by explicit budgets in the code, which a change
must respect rather than raise casually:

| Budget           | Value                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------- |
| Browser sessions | `TTK_MAX_SESSIONS` (8), idle close `TTK_SESSION_TTL_S` (1800 s); each Chromium needs a few hundred MB.    |
| Gateway memory   | Container `TTK_GATEWAY_MEMORY` (1536m), heap `TTK_GATEWAY_HEAP_MB` (1024 MiB).                            |
| Requests         | `TTK_RATE_RPM` (120/min per principal), bodies `TTK_MAX_BODY_KB` (256 KiB), `/mcp` 4 MiB.                 |
| Page JavaScript  | `browser_evaluate`: 1 s, 64 KiB result.                                                                   |
| Disk             | `TTK_DISK_BUDGET_MB` (2048) for the share and recordings; sandbox 1.5 GiB per workspace, 6 GiB per owner. |
| Agent tasks      | 4 running (2 per owner), 256 kept, `TTK_AGENT_TASK_TIMEOUT_S` (600 s).                                    |
| Live view        | `TTK_MAX_VIEWERS` (4) per session, JPEG quality `TTK_CAST_QUALITY` (60).                                  |

Measure with `GET /api/v1/system/usage`, `browser_health`, the Sessions screen's memory meters and `/metrics`.

### Security checklist

- [ ] No CORS header, no published CDP port, no `/mcp` without credentials on a non-loopback bind.
- [ ] Secrets resolved from `*_FILE`, threaded by argument; never in `Deno.env`, a log line, an error or a tool result.
- [ ] Anything stored secret is sealed through the vault; a provider key stays bound to its host.
- [ ] New outbound dialling is bounded in code (allowlist, literal-address deny, no redirects) and documented.
- [ ] New tools and routes name their scope; availability expresses deployment facts only.
- [ ] Task and image permissions stay exact; `gate:tasks` passes without a new exemption.
- [ ] Input validated by a Zod schema at the boundary; refusals are `ToolError` results or problem documents.
- [ ] The threat it adds is written into [Security model](../concepts/security-model.md).

### Accessibility

The web app uses semantic elements and Web Awesome components, and its tests check keyboard and ARIA behaviour where it
is custom (for example `packages/web/src/workspace_tree_test.ts`: `aria-selected`, focus movement). Keep new custom
widgets keyboard-operable with correct roles and states, and cover them the same way. Known gaps:
[UI design › Accessibility](../design/ui-design.md#accessibility).

### Internationalization

Not implemented: the web app, the CLI and every message are English only, and the code contains no localization layer.
Keep user-facing strings in one place per view so a later localization stays possible; never localize wire names, error
codes or problem slugs.

## Definition of done

### Code complete

- [ ] The change is complete in one coherent step; `deno task ok` is green.
- [ ] Higher tiers pass where relevant (`test:browser`, `test:stdio`, container, sandbox, Compose).
- [ ] Tests at the lowest proving tier; coverage ≥60% over `packages/mcp/src` and `packages/gateway/src`.
- [ ] `docs/` and `CHANGELOG.md` (`[Unreleased]`) updated.
- [ ] Public surface stays `mod.ts`-only; JSDoc on public symbols; comments explain constraints.
- [ ] Conventional Commit messages.

### Review and approval

The pull request template's checklist is complete, its security-considerations section answered, and the code owner has
approved. A dependency addition carries its explicit approval.

### Deployment readiness

- [ ] Images build (`docker compose build`) and `deno task test:container` passes; `deno task test:compose --tag <t>`
      for changes to the stack.
- [ ] Version strings agree (`deno.json`, `server.json`, image tags in the compose files and Dockerfiles).
- [ ] The release's `CHANGELOG.md` section is written, with `Security` entries for any fix a user must act on.
- [ ] Operators know about new start-up refusals or required secrets.

### Post-deployment verification

1. `docker compose ps`: both services `healthy`; `curl -s http://127.0.0.1:8787/healthz` reports the new version.
2. `docker compose run --rm --no-deps tykotech-mcp ttk doctor`: no configuration warnings you did not expect.
3. System › Overview: the capabilities you expect are on; `chromiumSandboxed` is `true`.
4. An MCP client lists the expected tool count for its key and can call `browser_navigate`.
5. Watch the logs for `level: "error"` and the alert lines in [Setting up monitoring](setting-up-monitoring.md).
