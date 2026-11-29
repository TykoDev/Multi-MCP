# Package dependencies

Every package Multi-MCP depends on, what it is for and where it is used. Versions are the ones `deno.lock` resolves (the
frozen lockfile is what installs); the range in `deno.json` is given where it differs. The complete inventory, with
licenses, transitive packages and PURLs, is the [SBOM](sbom.md).

There is no Python or Node.js backend and no `package.json`: the server, the CLI and the web app are one Deno 2.9
workspace (`deno.json` → `workspace`, ten packages under `packages/`). npm packages are imported through `npm:`
specifiers and JSR packages through `jsr:` specifiers, all mapped once in the root `deno.json` `imports`.

## Runtime

| Component  | Version                          | Where it is pinned                                                                                                                                                                      | Purpose                                                                                                    | Documentation                            |
| ---------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Deno       | 2.9.7                            | `ARG DENO_IMAGE=denoland/deno:2.9.7@sha256:fa33…` in the three Dockerfiles; `deno-version: '2.9.7'` in `.github/workflows/ci.yml` (`tests/unit/images_test.ts` holds them to one value) | Runs the gateway, the sandbox service, the CLI, every task and test tier; `deno bundle` builds the web app | https://deno.com                         |
| Chromium   | Debian trixie package (unpinned) | `apt-get install chromium chromium-sandbox` in `Dockerfile`                                                                                                                             | The browser the MCP tools drive, launched over CDP; `chromium-sandbox` provides the setuid sandbox helper  | https://www.chromium.org                 |
| ffmpeg     | Debian trixie package (unpinned) | `apt-get install ffmpeg` in `Dockerfile`                                                                                                                                                | Encodes live-view recordings (`TTK_FFMPEG`)                                                                | https://ffmpeg.org                       |
| bubblewrap | Debian trixie package (unpinned) | `apt-get install bubblewrap` in `docker/Dockerfile.sandbox`                                                                                                                             | One cage per sandbox command                                                                               | https://github.com/containers/bubblewrap |

Locally (`deno task dev`, `deno task stdio`, the browser tier) the host's Chromium and ffmpeg are used:
`scripts/resolve_chromium.ts` and `scripts/tier_paths.ts` find them and the tasks grant exactly those paths.

## Server dependencies (npm)

Core: imported by shipped code under `packages/`.

| Package                        | Version | Range in `deno.json` | Purpose                                                                                                               | Used in                                                             | Documentation                                          |
| ------------------------------ | ------- | -------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------ |
| `@modelcontextprotocol/server` | 2.4.0   | `^2.4.0`             | MCP TypeScript SDK v2, server side: tool, resource and prompt registration, Streamable HTTP and stdio transports      | `packages/gateway`, `packages/mcp`, `packages/cli`                  | https://modelcontextprotocol.io                        |
| `@modelcontextprotocol/hono`   | 2.0.2   | `^2.0.2`             | Mounts the SDK's Streamable HTTP transport on a Hono route (`/mcp`)                                                   | `packages/gateway/src/app.ts`                                       | https://github.com/modelcontextprotocol/typescript-sdk |
| `hono`                         | 4.13.19 | `^4.13.19`           | HTTP framework of the gateway: routing, middleware pipeline, WebSocket upgrade                                        | `packages/gateway`                                                  | https://hono.dev                                       |
| `zod`                          | 4.6.7   | `^4.6.7`             | One schema per tool yields its JSON Schema, its validator and its argument type; configuration and request validation | `packages/mcp`, `packages/gateway`, `packages/wire`, `packages/web` | https://zod.dev                                        |

Development only: imported by tests and test tiers, never by shipped code.

| Package                        | Version | Range    | Purpose                                                    | Used in                                                                                                                                                    | Documentation                   |
| ------------------------------ | ------- | -------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `@modelcontextprotocol/client` | 2.4.0   | `^2.4.0` | MCP client for the end-to-end, container and Compose tiers | `tests/support/harness.ts`, `tests/container/verify_container.ts`, `tests/sandbox/verify_compose.ts`, `*_test.ts` in `packages/gateway` and `packages/mcp` | https://modelcontextprotocol.io |

Its transitive packages (`cross-spawn`, `eventsource`, `eventsource-parser`, `jose`, `pkce-challenge`, `which` and their
helpers) are therefore development-only as well. `@modelcontextprotocol/core` 2.4.0 is shared by the server and the
client packages.

## Web app dependencies (npm)

The web app (`packages/web`) has no `package.json` and no separate toolchain: `deno task build:web` bundles it with
`deno bundle` into `packages/web/dist`, and the gateway serves that directory.

| Package                  | Version | Range | Purpose                                                                                                                                                                                | Used in                                                                          | Documentation          |
| ------------------------ | ------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------- |
| `@awesome.me/webawesome` | 3.14.0  | exact | Web-component UI library (Lit based). Components are imported one module at a time (`@awesome.me/webawesome/dist/components/<name>/<name>.js`), never the library entry                | `packages/web/src/kit.ts`, `kit_more.ts`, `inspector.ts` and others              | https://webawesome.com |
| `lucide-static`          | 1.49.0  | exact | Icon glyph data. `scripts/build_icons.ts` reads `lucide-static/icon-nodes.json` at build time and writes the icon sprite into `packages/web/dist`; the browser never loads the package | `scripts/build_icons.ts`, `packages/web/src/web_test.ts`, `system_facts_test.ts` | https://lucide.dev     |

Web Awesome brings Lit (`lit`, `lit-html`, `lit-element`, `@lit/reactive-element`, `@lit/context`, `@lit/react`),
Floating UI, `@ctrl/tinycolor`, `marked`, `nanoid`, `@shoelace-style/animations` and `@shoelace-style/localize`, plus
`@lit-labs/ssr` and its Node-side helpers (`node-fetch`, `parse5`, `enhanced-resolve`, …). The bundler includes only
what the web app imports.

## Deno standard library (JSR)

| Package         | Version  | Range       | Scope                  | Purpose                                                                            | Documentation                |
| --------------- | -------- | ----------- | ---------------------- | ---------------------------------------------------------------------------------- | ---------------------------- |
| `@std/async`    | 1.5.1    | `^1.5.1`    | runtime                | `delay` in `packages/browser`, `packages/cdp` and `packages/mcp`                   | https://jsr.io/@std/async    |
| `@std/cli`      | 1.0.32   | `^1.0.32`   | runtime                | Argument parsing in `packages/cli/mod.ts`                                          | https://jsr.io/@std/cli      |
| `@std/crypto`   | 1.1.0    | `^1.1.0`    | runtime                | `timingSafeEqual` and the std `crypto` digest (API keys, admin auth, state tokens) | https://jsr.io/@std/crypto   |
| `@std/encoding` | 1.0.11   | `^1.0.11`   | runtime                | `encodeHex`, base64 and base64url encoding (hashes, tokens, HAR recording)         | https://jsr.io/@std/encoding |
| `@std/http`     | 1.1.4    | `^1.1.4`    | runtime                | Static file serving of the web app (`packages/gateway/src/static.ts`)              | https://jsr.io/@std/http     |
| `@std/path`     | 1.1.6    | `^1.1.6`    | runtime                | Path handling and containment checks                                               | https://jsr.io/@std/path     |
| `@std/ulid`     | 1.0.0    | `1`         | runtime                | `ulid`/`monotonicUlid` ids (request ids, live view, memory)                        | https://jsr.io/@std/ulid     |
| `@std/uuid`     | 1.1.2    | `^1.1.2`    | runtime                | UUID v7 ids in the browser layer and the event bus                                 | https://jsr.io/@std/uuid     |
| `@std/assert`   | 1.0.19   | `^1.0.19`   | test                   | Assertions in every test tier                                                      | https://jsr.io/@std/assert   |
| `@std/expect`   | 1.0.20   | `^1.0.20`   | test                   | `expect`-style assertions                                                          | https://jsr.io/@std/expect   |
| `@std/testing`  | 1.0.21   | `^1.0.21`   | test                   | `FakeTime`, `stub` and type assertions (`assertType`)                              | https://jsr.io/@std/testing  |
| `@std/fs`       | 1.0.24   | `^1.0.24`   | test (direct)          | `walk` and file helpers in tests; also installed as a dependency of `@std/http`    | https://jsr.io/@std/fs       |
| `@std/streams`  | 1.2.0    | `^1.2.0`    | declared, not imported | Not imported by any file; installed as a dependency of `@std/http`                 | https://jsr.io/@std/streams  |
| `@std/log`      | 0.224.14 | `~0.224.14` | declared, not imported | Not imported by any file (only mentioned in comments in `packages/bus/src`)        | https://jsr.io/@std/log      |

Two Node built-ins are mapped as import aliases, not packages: `#sandbox-assert` → `node:assert/strict` (root and
`packages/sandbox/deno.json`) and `#sandbox-fs` → `node:fs/promises` (`packages/sandbox/deno.json`).

## Vendored packages

`packages/bus`, `packages/cdp` and `packages/browser` are vendored from the BUA reference implementation
(`browser-use-cleanR`, `@bua/bus`, `@bua/cdp`, `@bua/browser` 0.1.0), renamed to `@tykotech/*`. Each `VENDOR.md` records
the provenance; they change only when necessary, with a comment at the changed site.

## Development and CI tooling

| Tool                                                                              | Version                              | Purpose                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deno fmt`, `deno lint`, `deno check`, `deno test`, `deno coverage`, `deno audit` | bundled with Deno 2.9.7              | Formatting (tabs, single quotes, 120 columns), linting (`recommended` plus `no-external-import`, `no-sync-fn-in-async-fn`, `no-throw-literal`), type-checking (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`), tests, coverage, advisories |
| `actions/checkout`                                                                | v4.4.0, pinned to commit `11d5960a…` | CI checkout without persisted credentials                                                                                                                                                                                                               |
| `denoland/setup-deno`                                                             | v2.0.5, pinned to commit `22d081ff…` | Installs Deno 2.9.7 in CI                                                                                                                                                                                                                               |
| ffmpeg (Ubuntu runner)                                                            | unpinned                             | Recording suite in the CI browser job                                                                                                                                                                                                                   |
| Docker Engine with Compose v2 and Buildx                                          | not pinned in the repository         | Building the images and the container, sandbox and Compose tiers; `start.sh` refuses to run without Compose v2 and Buildx                                                                                                                               |

## Container images and system packages

| Image                                                                                             | Base                                                                                   | System packages (`apt-get install --no-install-recommends`)                                                      |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `tykotech-mcp:0.2.0` (`Dockerfile`)                                                               | `denoland/deno:2.9.7@sha256:fa335acd…` (build and runtime stages)                      | `chromium`, `chromium-sandbox`, `fonts-liberation`, `ca-certificates`, `dumb-init`, `ffmpeg`                     |
| `tykotech-sandbox:0.2.0` (`docker/Dockerfile.sandbox`)                                            | `denoland/deno:2.9.7@sha256:fa335acd…`                                                 | `bubblewrap`, `socat`, `git`, `python3`, `python3-pip`, `nodejs`, `npm`, `curl`, `ca-certificates`, `util-linux` |
| `tykotech-sandbox-workspace:0.2.0` (`docker/Dockerfile.sandbox-workspace`, opt-in Docker backend) | `debian:trixie-slim@sha256:a99cfc51…`, with `/usr/bin/deno` copied from the Deno image | `socat`, `git`, `python3`, `python3-pip`, `nodejs`, `npm`, `curl`, `ca-certificates`, `util-linux`               |

The sandbox images carry Python, Node.js and git for the code a user runs inside a workspace; the server itself uses
none of them.

## Version compatibility matrix

| Component                    | Required / tested                                                                                                                                            | Source                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Deno                         | 2.9.7 exactly in images and CI. The documentation says "Deno 2.9"; other 2.9.x releases are not tested by CI                                                 | Dockerfiles, `ci.yml`, `tests/unit/images_test.ts`    |
| MCP SDK                      | `@modelcontextprotocol/server` and `client` 2.4.0, `@modelcontextprotocol/hono` 2.0.2 (its lock entry is resolved against `server` 2.4.0 and `hono` 4.13.19) | `deno.lock`                                           |
| MCP protocol versions served | `2026-07-28` (stateless), `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`, `2024-10-07`                                                               | [MCP reference › Identity](mcp.md#identity)           |
| Hono                         | 4.13.19                                                                                                                                                      | `deno.lock`                                           |
| Zod                          | 4.6.7 (the v4 API; v3 schemas are not compatible)                                                                                                            | `deno.lock`                                           |
| Web Awesome                  | 3.14.0 exactly; its lock entry is resolved with `@floating-ui/utils` 0.2.12 and `@types/react` 19.3.0 as peers                                               | `deno.lock`                                           |
| Debian                       | trixie (both Deno-based images and `debian:trixie-slim`)                                                                                                     | `docker/Dockerfile.sandbox-workspace` comment         |
| Docker                       | Docker Desktop, or Docker Engine with the Compose v2 and Buildx plugins; no minimum version is stated in the repository                                      | `docs/getting-started/01-installation.md`, `start.sh` |
| Operating systems            | CI's unit job runs on `ubuntu-latest`, `windows-latest` and `macos-latest`; the browser, container and sandbox jobs on `ubuntu-latest` only                  | `ci.yml`                                              |

**Known constraints:** the gateway image's build stage uses `deno cache --frozen` rather than `deno install --frozen` (a
comment in the `Dockerfile` says `deno install --frozen` cannot succeed there against the graph-derived lockfile). No
version conflicts are recorded in `deno.lock`: each package resolves to exactly one version.

## Dependency update guidelines

1. **Adding a dependency needs explicit approval.** The npm set is fixed in [AGENTS.md](../../AGENTS.md):
   `@modelcontextprotocol/{server,client,hono}`, `hono`, `zod`, and for the web app `@awesome.me/webawesome` and
   `lucide-static`, plus `@std/*` from JSR. A new one is proposed in an issue first; the feature-request template asks
   for it to be called out and justified.
2. **Update deliberately.** Change the range in `deno.json`, run `deno install` to update `deno.lock`, and commit both
   in one change. `deno task gate:lock` (`deno install --frozen`) fails when the lockfile drifts from the graph.
3. **Run the gates.** `deno task ok` (fmt check, lint, type-check, `gate:tasks`, `gate:lock`, unit tests). For an MCP
   SDK, Hono or Zod update also run `deno task test:browser` and `deno task test:stdio`; for Web Awesome or Lucide,
   `deno task build:web` and the browser tier (the web app's e2e tests); for a base image or a Dockerfile package,
   `deno task build:image` and `deno task test:container` (and `test:sandbox` for the sandbox image).
4. **Moving Deno** means a new digest in all three Dockerfiles and the `deno-version` in `ci.yml` at once
   (`docker buildx imagetools inspect denoland/deno:<tag>`); `tests/unit/images_test.ts` fails otherwise.
5. **Scan.** `deno task audit` for the locked packages; scan the built images (`trivy image tykotech-mcp:0.2.0`) for
   Chromium and the OS packages; regenerate the [SBOM](sbom.md#generation-and-maintenance).
6. **Record it** in [CHANGELOG.md](../../CHANGELOG.md) under `Security` when the update fixes an advisory.
