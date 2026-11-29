# Commands, scripts and tests

Every command, `deno task`, script and test tier the repository defines, from `packages/cli/mod.ts`, `deno.json`,
`scripts/`, `docker/ttk`, the start scripts and `tests/`. There is no separate backend and frontend toolchain: one Deno
workspace builds, serves and tests both. How to run the tests step by step: [Running tests](../guides/run-tests.md).

## CLI commands (backend)

Entry point `packages/cli/mod.ts` (`tykotech-mcp <command>`); in the image also `ttk`
(`docker compose run --rm --no-deps tykotech-mcp ttk <cmd>`: no network, no subprocess, writes only `/data`). `-Force`
equals `--force`. Operator errors print one `error: …` line and exit 1.

| Command                                                                     | Does                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serve [--host] [--port]`                                                   | The HTTP gateway. First SIGINT/SIGTERM drains (new work gets `503`; running agent tasks stop and, on the next start, read `interrupted by restart`); a second exits.                                                                                                                                                                            |
| `stdio`                                                                     | MCP over stdin/stdout for a local client; logs to stderr.                                                                                                                                                                                                                                                                                       |
| `setup [--only <l>] [--force] [--admin <u>] [--key-id <id>] [--scopes <l>]` | Create every missing file the compose files mount and `.env`; repair modes; print the admin password and API key once; on an AppArmor host, install the sandbox profile ([secrets/README.md](../../secrets/README.md)). Units for `--only`: `db-key`, `admin`, `api-key`, `browser-secrets`, `git-remotes`, `sandbox-token`, `env`, `apparmor`. |
| `seed [--force] [--only providers,secrets]`                                 | Copy the providers file and browser secrets into `ttk.db`. Without `--force`, only into an empty, never-seeded database. Restart the gateway after.                                                                                                                                                                                             |
| `doctor`                                                                    | Print the parsed configuration and warnings, and the database summary; exit 1 on a configuration error.                                                                                                                                                                                                                                         |
| `doctor --new-key <id> [--scopes <l>] [--save]`                             | Mint an API key: the raw key once, and the hashed record; `--save` writes it into `secrets/ttk_api_keys.json` in place.                                                                                                                                                                                                                         |
| `doctor --new-key-set <prefix>`                                             | One single-scope key per scope (ids `<prefix>-<scope>`).                                                                                                                                                                                                                                                                                        |
| `doctor --new-admin <u> [--password] [--scopes] [--force]`                  | Write a new admin account record (every scope; with `--scopes` those plus `admin`); a generated password is shown once. Written while the stack is down, it replaces that account's credentials at the next start.                                                                                                                              |
| `doctor --new-db-key [--force]`                                             | Write a new database key (`--force` orphans every stored secret).                                                                                                                                                                                                                                                                               |
| `doctor --grant <u> --scopes <l> [--data-dir]`                              | Set an account's scopes offline (gateway stopped) in `users.json`, to recover administration.                                                                                                                                                                                                                                                   |
| `version`                                                                   | Print the version.                                                                                                                                                                                                                                                                                                                              |

`--local-defaults` (passed by the checkout's `dev`, `stdio`, `doctor` and `seed` tasks) points each unset variable for
one of `setup`'s files at it: `TTK_DATA_DIR=data`, `TTK_DB_KEY_FILE`, `TTK_API_KEYS_FILE` (not `stdio`, `seed`),
`TTK_SECRETS_FILE`, and `TTK_SANDBOX_TOKEN_FILE` beside `TTK_SANDBOX_URL` — each only when its file exists. There are no
database migration commands: `ttk.db` migrates itself on open ([data model](data-model.md#ttkdb)).

## Deno tasks

`deno task` lists every task with its description. Each names exact permissions (`--deny-ffi` first), which `gate:tasks`
enforces.

| Task                                                                                                               | Kind    | Does                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup`, `seed`, `doctor`                                                                                          | run     | The CLI commands above; `seed` and `doctor` pass `--local-defaults`, and `seed` writes `data/ttk.db`.                                                                   |
| `dev`                                                                                                              | run     | `serve` with file watching, loopback network only, the host's Chromium.                                                                                                 |
| `stdio`                                                                                                            | run     | `stdio` with `dev`'s grants.                                                                                                                                            |
| `build:web`                                                                                                        | build   | Bundle the web app, its stylesheets and the three MCP Apps embeds into `packages/web/dist` (`deno bundle`, then `scripts/build_icons.ts` and `scripts/build_embed.ts`). |
| `build:image`                                                                                                      | build   | Build the gateway image `tykotech-mcp:0.2.0` (`docker compose build` builds both images).                                                                               |
| `ok`                                                                                                               | quality | Pre-commit gate: `fmt:check`, `lint`, `check`, `gate:tasks`, `gate:lock`, `test:unit`.                                                                                  |
| `fmt`, `fmt:check`, `lint`, `check`                                                                                | quality | Formatting, lint, type-check (`deno check .`).                                                                                                                          |
| `gate:tasks`, `gate:lock`, `audit`                                                                                 | quality | Task-table lint, frozen lockfile (`deno install --frozen`), dependency advisories (`deno audit`).                                                                       |
| `test:unit`, `test:browser`, `test:stdio`, `test:container`, `test:sandbox`, `test:sandbox:docker`, `test:compose` | tests   | The test tiers ([below](#testing-reference)).                                                                                                                           |
| `cov`, `cov:unit`, `cov:browser`                                                                                   | tests   | Each `cov:<tier>` is `test:<tier>` with `--coverage`, so a tier and its coverage run share one matrix; `cov` merges them.                                               |
| `resolve:chromium`, `chromium:read`                                                                                | helper  | The Chromium the tasks and tiers grant and launch; the read grant its discovery needs.                                                                                  |
| `tier:paths`, `paths:serve`                                                                                        | helper  | Temp, ffmpeg and model-endpoint grants for the tiers; the temp and ffmpeg grants of `dev` and `stdio`.                                                                  |
| `resolve:docker`                                                                                                   | helper  | The absolute `docker` path every Docker tier grants (`scripts/resolve_docker.ts`, which those tiers import to find it).                                                 |

### The task gate

`gate:tasks` (`scripts/check_tasks.ts`) enforces, for every task: no bare parentheses (T1), no interpolated grant lists
(T2), no unscoped grants (T3), `--deny-ffi` first (T4), absolute `--allow-run` paths (T7). For the shipped tasks (`dev`,
`stdio`, `doctor`, `setup`, `seed`) T6 requires an env grant that covers `TTK_MODEL_PROVIDERS_FILE`, and neither they
nor a helper they reach may grant or set a provider-key variable. `MATRIX_EXEMPTIONS` excuses a few tooling tasks from
T3, each with its reason, never a shipped task or a helper one reaches; `tests/unit/check_tasks_test.ts` fails on an
excuse that is not needed.

- `test:unit` keeps bare `--allow-read --allow-write`: Deno 2.9's `Deno.symlink` refuses path-scoped grants, and unit
  tests in the gateway, mcp and sandbox packages make links.
- `dev` and `stdio` compute their grants in the task line through `resolve:chromium` and `paths:serve`, where the gate
  can see them; a launcher that built flags at run time would hide them.

## Web app commands (frontend)

The web app (`packages/web`) has no dev server, package manager or `package.json` of its own: its npm dependencies
(`@awesome.me/webawesome`, `lucide-static`) resolve through the workspace `deno.json`, and the gateway serves the
bundle.

| Goal                     | Command                                                                                      | Notes                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Build                    | `deno task build:web`                                                                        | Writes `packages/web/dist`; the server sends `Cache-Control: no-cache`, so rebuild and reload — no restart. |
| Serve                    | `deno task dev`                                                                              | The gateway serves `/` and `/assets/*` from the build.                                                      |
| Test                     | `deno task test:unit` (web unit tests), `deno task test:browser` (web app in a real browser) | `packages/web/src/*_test.ts`, `tests/e2e/*`.                                                                |
| Lint, format, type-check | `deno task lint`, `deno task fmt`, `deno task check`                                         | One configuration for the whole workspace.                                                                  |

## Docker commands

| Goal                            | Command                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| Build, set up, start            | `./start.sh [--no-browser]`, `start.cmd [-NoBrowser]`, `.\start.ps1 [-NoBrowser]`         |
| Start all services              | `docker compose up -d`                                                                    |
| View logs                       | `docker compose logs -f [tykotech-mcp \| sandbox]`                                        |
| Status and health               | `docker compose ps`                                                                       |
| Stop services                   | `docker compose down`                                                                     |
| Rebuild containers              | `docker compose up -d --build`                                                            |
| Remove volumes                  | `docker compose down -v` (**deletes all data**)                                           |
| Maintenance CLI                 | `docker compose run --rm --no-deps tykotech-mcp ttk doctor` / `ttk seed --force`          |
| With the Docker sandbox backend | `docker compose -f docker-compose.yml -f docker-compose.sandbox-docker.yml up -d --build` |

More: [Docker reference › Common operations](docker-reference.md#common-operations).

### What the start scripts do

`start.sh` (macOS, Linux) and `start.ps1` (Windows; `start.cmd` runs it with `-ExecutionPolicy Bypass` for that run
only) perform the same steps:

1. Check Docker is installed and running, with Compose v2 and Buildx (Windows offers to start Docker Desktop).
2. `docker compose build`.
3. Refuse if a `ttk-data` volume exists but `secrets/ttk_db_key` is gone (the data could not be opened).
4. Run `setup` inside the built image: `docker run --rm --network=none --cap-drop=ALL --security-opt=no-new-privileges`
   with the checkout bind-mounted, the `setup` task's permissions, as your user on Linux. The first run prints the admin
   password and API key once and waits for Enter.
5. On a Docker host with AppArmor, install and load `docker/apparmor-sandbox` through `sudo` when needed.
6. `docker compose up -d`, wait up to 3 minutes for `/healthz` (or the container's health), then open `TTK_PUBLIC_URL`.

Running it again is safe: it keeps secrets, settings and data, and only rebuilds and restarts.

## Utility scripts

| Script                                                                              | Purpose and usage                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/check_tasks.ts`                                                            | The `gate:tasks` lint over `deno.json`; exits non-zero naming each rule a task breaks.                                                                                                                                                                    |
| `scripts/coverage.ts`                                                               | `deno run --deny-ffi -A scripts/coverage.ts coverage/unit coverage/browser`: merge coverage; gate line coverage ≥60% over `packages/mcp/src` and `packages/gateway/src` (fails on a threshold that is not a number, or when no source line was measured). |
| `scripts/build_icons.ts`                                                            | Part of `build:web`: the icon sprite from `lucide-static`.                                                                                                                                                                                                |
| `scripts/build_embed.ts`                                                            | Part of `build:web`: self-contained, hash-pinned MCP Apps embed documents.                                                                                                                                                                                |
| `scripts/healthcheck.ts`, `scripts/sandbox_healthcheck.ts`                          | The images' `HEALTHCHECK` probes (the gateway's on loopback `TTK_PORT`, the sandbox's on `127.0.0.1:8080`).                                                                                                                                               |
| `scripts/sandbox_seccomp.ts`                                                        | Regenerate `docker/seccomp-sandbox.json` from `docker/seccomp-sandbox-base.json`: `deno run --allow-read=docker --allow-write=docker scripts/sandbox_seccomp.ts` (no task wraps it).                                                                      |
| `scripts/resolve_chromium.ts`, `scripts/tier_paths.ts`, `scripts/resolve_docker.ts` | Permission grants for tasks and tests (through the helper tasks).                                                                                                                                                                                         |
| `scripts/model_endpoint.ts`                                                         | Optional real model for the sampling test leg (`TTK_MODEL_BASE_URL`, an `openai_compatible_api` file, or `ANTHROPIC_API_KEY`).                                                                                                                            |
| `docker/ttk`                                                                        | The image's maintenance wrapper: `deno run --cached-only --deny-ffi --deny-net --deny-run … packages/cli/mod.ts "$@"`.                                                                                                                                    |

## Testing reference

Pick the lowest tier that proves the change. Every tier denies FFI first; Grants is what it allows.

| Tier           | Command                                     | Runs and proves                                                                                                                                                                                                                                                                              | Grants                                                                                                                                                                                                      | Needs                                            |
| -------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Gate           | `deno task ok`                              | `fmt:check`, `lint`, `check`, `gate:tasks`, `gate:lock`, then the unit tier                                                                                                                                                                                                                  | The unit tier's                                                                                                                                                                                             | —                                                |
| Unit           | `deno task test:unit`                       | Every package (not `packages/cdp/tests/`), `tests/unit/` and `tests/agents/` (A2A, peers, the task runtime, the model loop and provider clients, SlopLord, on loopback fakes)                                                                                                                | Net `127.0.0.1,localhost`; bare read and write; env `TTK_*` and the test names                                                                                                                              | —                                                |
| Browser (E2E)  | `deno task test:browser`                    | `tests/e2e/` and `packages/cdp/tests/`: every catalog tool, live view, events, files, the web app, the CDP launcher on a real browser                                                                                                                                                        | Computed by `resolve:chromium` and `tier:paths`: that browser and ffmpeg, temp directories, loopback, a model host; env as unit, the OS names and `HTTP_PROXY,HTTPS_PROXY` (the CDP handshake's proxy test) | Chromium, `build:web` (ffmpeg for recording)     |
| stdio          | `deno task test:stdio`                      | `tests/stdio/`: the CLI over pipes, grouped and flat tool lists, confirmations                                                                                                                                                                                                               | Bare run and env (the children it spawns), read `.`, net `127.0.0.1`                                                                                                                                        | —                                                |
| Container      | `deno task test:container [<tag>]`          | `tests/container/verify_container.ts`: the image from outside (tool set, Chromium sandbox flags, allowlist, signed links)                                                                                                                                                                    | The resolved `docker`, unscoped net and env, read `.`                                                                                                                                                       | Docker, the image (default `tykotech-mcp:0.2.0`) |
| Sandbox        | `deno task test:sandbox`                    | `tests/sandbox/verify_sandbox.ts`: builds the sandbox image, runs `cages_test.ts` and `runner_test.ts` in it, probes the service under production settings                                                                                                                                   | The resolved `docker`, read `.`, write `tests/.scratch`, loopback, env `TTK_*,PATH`                                                                                                                         | Docker on Linux                                  |
| Docker backend | `deno task test:sandbox:docker [--tag <t>]` | `tests/sandbox/verify_docker_backend.ts`: builds both sandbox images under `<t>` (default `verify`; `--no-build` reuses them) and runs the opt-in overlay's sandbox command with the socket: workspace hardening, exec, sessions, disk use, registries mode, reconciliation across a restart | The resolved `docker`, read `.` and the Docker socket, write `tests/.scratch`, loopback, env `PATH`                                                                                                         | Docker                                           |
| Compose        | `deno task test:compose --tag <t>`          | `tests/sandbox/verify_compose.ts`: the default stack (gateway, sandbox) on scratch secrets, the built-in agent on a scripted model                                                                                                                                                           | As sandbox                                                                                                                                                                                                  | `tykotech-mcp:<t>`, `tykotech-sandbox:<t>`       |
| Coverage       | `deno task cov`                             | `cov:unit` and `cov:browser`, merged by `scripts/coverage.ts`: line coverage ≥60% of `packages/mcp/src` and `packages/gateway/src`                                                                                                                                                           | Each tier's; `-A` for the merge                                                                                                                                                                             | As browser                                       |

Options and environment that change a tier:

| Setting                                                                 | Effect                                                                         |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `deno task test:unit --filter <name>`                                   | Deno's own test filter (any `deno test` flag can follow the task).             |
| `BUA_REQUIRE_BROWSER=1`                                                 | The browser tier fails instead of skipping without a browser.                  |
| `BUA_TEST_CHROMIUM=<path>`                                              | Pin the browser the browser tier launches.                                     |
| `TTK_MODEL_BASE_URL`, `openai_compatible_api` file, `ANTHROPIC_API_KEY` | Run the sampling tests against a real model too (`scripts/model_endpoint.ts`). |
| `deno task test:container <tag>`                                        | Verify another image tag.                                                      |
| `--tag <t>` / `--no-build`                                              | Compose and Docker-backend tiers: which images; reuse instead of building.     |

Test-only variables: [Environment variables › Test-only variables](environment-variables.md#test-only-variables).
Documentation pins: `tests/unit/docs_claims_test.ts` (every tool named under `docs/`, every stated tool count, the
per-credential counts) and `packages/web/src/config_catalog_test.ts` (the environment-variable page against the settings
catalogue). `tests/unit/fixture_manifest_test.ts` holds every page in `tests/fixtures/manifest.json` to its pinned
`html_sha256`.
