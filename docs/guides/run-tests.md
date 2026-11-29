# Running tests

How to run the right tests for a change, from the pre-commit gate to the Compose stack. Every tier, its grants and what
it needs: [Commands, scripts and tests › Testing reference](../reference/commands-scripts.md#testing-reference).
Prerequisite: a checkout set up as in [Local development](../getting-started/03-local-development.md).

## Choose the tier

Pick the lowest tier that proves the change:

| You changed                                                                       | Run                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Anything (always, before a commit)                                                | `deno task ok`                                          |
| A handler, schema, route, store, agent logic, the web app's pure logic            | `deno task ok` (the unit tier includes `tests/agents/`) |
| A browser tool, the live view, events, files, the web app in a browser, CDP       | `deno task test:browser`                                |
| The CLI, stdio transport, tool groups, confirmations                              | `deno task test:stdio`                                  |
| A Dockerfile, `docker/ttk`, a compose file, a start script, a tool's availability | `deno task test:container` (and the Compose tier)       |
| The sandbox service or its cages                                                  | `deno task test:sandbox` (Linux)                        |
| The Docker sandbox backend                                                        | `deno task test:sandbox:docker`                         |
| Code under `packages/mcp/src` or `packages/gateway/src`                           | `deno task cov` (60% line gate)                         |

## Run the gate

```sh
deno task ok
```

Runs, in order, `fmt:check`, `lint`, `check`, `gate:tasks`, `gate:lock` and `test:unit`; any failure stops it. To fix
formatting, `deno task fmt`. The unit tier needs no browser, Docker or network beyond loopback.

## Run one test or one file

Extra arguments are appended to the task's `deno test` command:

```sh
deno task test:unit --filter "docs:"                 # tests whose name matches
deno test --deny-ffi --allow-net=127.0.0.1,localhost --allow-read --allow-write --allow-env=TTK_* \
  packages/gateway/src/database_test.ts               # one file, with the unit tier's grants
```

A single file run by hand needs the permissions that file uses; the task's own grants are the safe default.

## Run the browser tier

```sh
deno task build:web                  # the web app tests drive the built bundle
deno task test:browser
```

It resolves a Chromium (`resolve:chromium`), ffmpeg and an optional model endpoint (`tier:paths`) and grants exactly
those. Without a browser the tier skips; `BUA_REQUIRE_BROWSER=1` makes that a failure, `BUA_TEST_CHROMIUM=<path>` pins
the browser. The sampling tests also run against a real model when `TTK_MODEL_BASE_URL`, an `openai_compatible_api` file
or `ANTHROPIC_API_KEY` names one (`scripts/model_endpoint.ts`); the server itself never reads those names.

## Run the stdio tier

```sh
deno task test:stdio
```

## Run the container, sandbox and Compose tiers

Anything touching a Dockerfile, `docker/ttk`, the compose files, the start scripts or a tool's availability must pass
the container tier:

```sh
docker compose build && deno task test:container
docker tag tykotech-mcp:0.2.0 tykotech-mcp:verify && docker tag tykotech-sandbox:0.2.0 tykotech-sandbox:verify
deno task test:compose --tag verify
```

```sh
deno task test:sandbox                         # Linux: builds the sandbox image, runs the cage tests inside it
deno task test:sandbox:docker --tag verify     # the Docker backend; --no-build reuses the images
```

The Compose tier refuses deployed tags, never pulls, and uses scratch secrets only (`tests/.scratch`).

## Measure coverage

```sh
deno task cov
```

Runs `cov:unit` and `cov:browser` and merges them with `scripts/coverage.ts`: line coverage must be at least 60% over
`packages/mcp/src` and `packages/gateway/src`. Reports land in `coverage/` (git-ignored).

## Keep the documentation tests green

Two unit tests pin the docs to the code:

- `tests/unit/docs_claims_test.ts`: every tool is named somewhere under `docs/`; every "N tools", "N browser tools", "N
  library tools" and "N extension tools" claim matches the code; the per-credential counts in `docs/reference/mcp.md`
  and `AGENTS.md` match what the scopes and availability compose.
- `packages/web/src/config_catalog_test.ts`: every `TTK_*` in the tables of
  [Environment variables](../reference/environment-variables.md) is in the settings catalogue exactly once.

`tests/unit/fixture_manifest_test.ts` holds every page in `tests/fixtures/manifest.json` to its pinned `html_sha256`, so
a fixture page cannot change without a new capture.

## Windows

Deno's kill (SIGTERM is TerminateProcess) stops only the process it started, so `LaunchedBrowser.close` first asks the
browser to shut down its whole process tree over CDP `Browser.close` (`closeOverCdp` in `packages/cdp/src/launch.ts`). A
launch that fails before its debug port opens has no CDP connection to close, so that browser keeps running. The gateway
always picks a free debug port itself (`pickFreePort`), so only the browser-tier test "launch: a busy debug port
exhausts the retry budget within the given cap" (`packages/cdp/tests/launch_test.ts`) hits this: it occupies the port on
purpose, and each Windows run of `test:browser` leaves a headless Edge per launch attempt behind (three, about 24
processes). Linux (the image, CI) is not affected. After a test run, with no local gateway running, stop them in
PowerShell; the filter matches the test's profile prefixes, `bua-portbusy-` and `bua-tmp-` (retries):

```powershell
Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe' OR Name = 'chrome.exe'" |
	Where-Object { $_.CommandLine -like '*bua-portbusy-*' -or $_.CommandLine -like '*bua-tmp-*' } |
	ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

## CI

`.github/workflows/ci.yml` is paused while the project is in development: it runs only when started by hand
(`workflow_dispatch`), never on a push or pull request, so `deno task ok` and the tiers above are the gate. When run, it
runs the gate on Linux, Windows and macOS; one job for the coverage gate, whose `cov:browser` is the browser tier's only
run, and the stdio tier; the container and sandbox tiers; and `deno audit`. The sandbox job loads
`docker/apparmor-sandbox` first, as `setup` does on an AppArmor host. The Docker backend and Compose tiers run by hand.
