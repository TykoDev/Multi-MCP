# 3. Local development

This tutorial sets up a checkout for changing Multi-MCP: the gateway running from source with file watching, the web app
rebuilt on demand, and the test gate green. It assumes you can use a terminal and Git. The rules a change follows are in
[AGENTS.md](../../AGENTS.md) and [Development planning](../guides/development-planning.md); the architecture is in
[Architectural overview](../concepts/architectural-overview.md).

## Development prerequisites

| Software                  | Version                                                                | Needed for                                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| [Deno](https://deno.com)  | 2.9.x (images and CI pin 2.9.7)                                        | Everything: runtime, bundler, formatter, linter, type checker, test runner. No Node.js, npm or Python needed.                        |
| Git                       | any recent                                                             | The checkout.                                                                                                                        |
| A Chromium-family browser | current                                                                | `deno task dev`, `stdio` and the browser tier. Chrome, Chromium, Edge or Brave are found automatically; `TTK_BROWSER_PATH` pins one. |
| ffmpeg                    | any                                                                    | Optional: session recording and its tests.                                                                                           |
| Docker with Compose v2    | see [Docker reference](../reference/docker-reference.md#prerequisites) | Only the container, sandbox and Compose tiers, and the coding sandbox. The sandbox tier needs Linux.                                 |

**Editor.** The repository ships no editor configuration. Any editor with Deno support works; in VS Code, the official
Deno extension (`denoland.vscode-deno`) gives type checking, linting and formatting that match `deno task check`, `lint`
and `fmt` (enable it for the workspace). Formatting is tabs, single quotes and 120 columns (`deno.json`).

## Backend development

There is no virtual environment or package manager step: Deno resolves the npm and JSR packages named in `deno.json`
from the frozen `deno.lock` into its own cache.

```sh
git clone https://github.com/TykoDev/Multi-MCP.git && cd Multi-MCP
deno install --frozen        # dependencies from the lockfile (fails if the lockfile would change)
deno task setup              # every file in secrets/, and .env (secrets/README.md); prints the admin password and key once
deno task build:web          # the web app bundle the gateway serves
deno task ok                 # fmt, lint, types, gates, unit tests — should be green before you change anything
deno task dev                # http://127.0.0.1:8787, restarted on every file change
```

- **Database.** Nothing to initialize: `ttk.db` is created in `./data` on first start and migrates itself
  (`PRAGMA user_version`). To copy a providers file or browser secrets in, run `deno task seed` (`--force` replaces).
- **Local defaults.** `dev`, `stdio`, `doctor` and `seed` pass `--local-defaults`, so they find `setup`'s files without
  exports ([Security model › Secrets](../concepts/security-model.md#secrets)). State lands in `./data` (git-ignored).
- **Network.** `dev` grants network to `127.0.0.1` only: `browser_head` is withheld and only local model servers (for
  example Ollama on `127.0.0.1:11434`) are reachable.
- **Anonymous loopback.** With no credentials at all, loopback requests run anonymously with `TTK_ANON_SCOPES`.
- **Hot reloading.** `dev` runs `deno run --watch`: a change to server code restarts the process (open browser sessions
  close). Sign-ins survive in `data/logins.json`.
- **stdio.** `deno task stdio` runs MCP over stdio with the same grants and the same `ttk.db`
  ([connect a client](../guides/connecting-clients.md#stdio)).
- **Inspect the configuration.** `deno task doctor` prints what `dev` would parse.

### Debugging

- Logs: `TTK_LOG_FORMAT=pretty TTK_LOG_LEVEL=debug deno task dev` (PowerShell:
  `$env:TTK_LOG_FORMAT='pretty'; $env:TTK_LOG_LEVEL='debug'; deno task dev`).
- CDP traffic: `BUA_CDP_WIRE_LOG=1` logs one JSON line per CDP frame where the process grants the name (the test tasks;
  `dev` grants only `TTK_*`).
- A debugger: run the `dev` task's command line by hand (`deno task --help` does not print it; copy it from `deno.json`)
  with `--inspect-wait` added after `deno run`, then attach Chrome DevTools (`chrome://inspect`) or VS Code's Deno
  debugger. Keep every permission flag: the task gate exists so the grants you debug are the ones that ship.
- Tool failures are results, not exceptions: look for `Error: <code>` in the tool result and the `x-request-id` in
  problem documents and log lines.

## Frontend development

The web app (`packages/web`) is TypeScript and CSS bundled by `deno bundle`; Web Awesome components and Lucide icons
come from npm through the workspace `deno.json`. There is no Node.js environment, package manager or separate dev
server.

```sh
deno task build:web     # writes packages/web/dist: app bundle, stylesheets, icon sprite, the three MCP Apps embeds
```

- **Dev loop.** Keep `deno task dev` running; after a frontend change run `deno task build:web` and reload the page. The
  gateway serves the bundle with `Cache-Control: no-cache`, so no restart is needed.
- **DevTools.** The app is served under a strict Content-Security-Policy with `frame-ancestors 'none'`; inline scripts
  and third-party origins are refused by design. Use the browser's Network panel to see the `/api/v1/*` calls and the
  `x-request-id` of each.
- **Frontend environment variables.** None: the bundle has no build-time configuration; the app learns who is signed in
  and what is enabled at run time from the gateway's API (for example `/api/v1/auth/me`).
- **Design reference.** Tokens, components and screens: [UI design](../design/ui-design.md).

## Full-stack development

- **One process serves both.** `deno task dev` is the API, MCP endpoint, live-view socket and the web app on one origin
  (`http://127.0.0.1:8787`), so there is no CORS or proxy to configure — and the server never sends CORS headers. A web
  page on another origin is refused unless `TTK_ALLOWED_ORIGINS` names it.
- **The coding sandbox** is a separate Linux service (bubblewrap). Without it the `sandbox_*` tools are simply withheld.
  To develop against it, run the Compose stack (`./start.sh`) or the sandbox tier (`deno task test:sandbox`, Linux);
  outside Compose, a gateway reaches a sandbox through `TTK_SANDBOX_URL` and `TTK_SANDBOX_TOKEN_FILE`
  ([packages/sandbox/README.md](../../packages/sandbox/README.md)).
- **Agents** need a model provider: add one in System › Agents, or point a providers file at a local OpenAI-compatible
  server ([Coding sandbox and agents](../guides/coding-sandbox-and-agents.md#model-providers)).

Common tasks:

| Task                  | Do                                                                                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add a browser tool    | [Development planning › Adding a browser tool](../guides/development-planning.md#adding-a-browser-tool)                                                          |
| Add a `TTK_*` setting | `config.ts`, the catalogue in `packages/web/src/config_catalog.ts`, and [the reference page](../reference/environment-variables.md) (a test pins them together). |
| Format and lint       | `deno task fmt`, `deno task lint`                                                                                                                                |
| Before every commit   | `deno task ok`                                                                                                                                                   |
| A real-browser check  | `deno task test:browser` ([Running tests](../guides/run-tests.md))                                                                                               |

## Troubleshooting

| Symptom                                                    | Cause and fix                                                                                         |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `deno install --frozen` fails                              | The lockfile would change: do not edit `deno.json` imports without approval; restore `deno.lock`.     |
| `GET /assets/…` answers `404`                              | The bundle is missing: `deno task build:web`.                                                         |
| Browser tools missing or failing at launch                 | No Chromium found: install one or set `TTK_BROWSER_PATH`; `deno task doctor` shows what was resolved. |
| `browser_head` withheld under `dev`                        | Expected: `dev` grants loopback network only.                                                         |
| `memory_*` tools missing                                   | No data directory: run `deno task setup` (it writes the database key, which turns on `./data`).       |
| Windows: headless Edge processes left after `test:browser` | A known effect of one CDP launcher test ([Running tests › Windows](../guides/run-tests.md#windows)).  |

**Log locations.** The gateway logs to stdout/stderr only (stdio mode: stderr); there is no log file. State and
artifacts are under `./data` ([Data model](../reference/data-model.md)); test scratch under `tests/.scratch/`; coverage
under `coverage/`.

**Profiling.** `--inspect-wait` on the `dev` command line with DevTools' Performance and Memory panels;
`GET /api/v1/system/usage` (`admin`) reports each session's browser memory and the gateway heap, and `browser_health`
lists unresponsive browsers.
