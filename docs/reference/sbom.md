# Software Bill of Materials (SBOM)

The inventory of every software component Multi-MCP (`tykotech-mcp`) is built from, read from the repository's manifests
and lockfile. The machine-readable twin of this page is [`sbom/sbom.cyclonedx.json`](sbom/sbom.cyclonedx.json)
(CycloneDX 1.5); both were produced by one generator run from the same parsed data, so every row below is a component
there and vice versa.

Where a value cannot be read from the repository (or from the package metadata Deno cached when it resolved the
lockfile), it is `NOASSERTION`. Nothing here is guessed.

## Document metadata

| Field           | Value                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| Project         | Multi-MCP (`tykotech-mcp`), MCP Registry name `eu.tykotech/tykotech-mcp`                                 |
| Version         | 0.2.0 (`deno.json` `version`, `server.json` `version`, every workspace member's `deno.json`)             |
| Description     | Browser control with a live view, a coding sandbox and agents over MCP (`server.json`)                   |
| SBOM created    | 2026-11-29T18:39:32Z                                                                                     |
| Serial number   | `urn:uuid:979db2c9-c926-4dad-b455-d43e10222428`                                                          |
| Format          | CycloneDX 1.5 (JSON) plus this Markdown rendering                                                        |
| Author / tool   | Generated during the documentation review by a Deno script (Deno 2.9.8) reading the sources listed below |
| Lifecycle phase | `pre-build` (source): the lockfile and Dockerfiles as committed, not a scan of a built image             |
| Components      | 108 plus the root — 87 required, 17 dev, 4 optional; 21 with license `NOASSERTION`                       |

**Sources read:** `deno.json` and the ten workspace members' `deno.json`, `deno.lock` (lockfile version 5),
`Dockerfile`, `docker/Dockerfile.sandbox`, `docker/Dockerfile.sandbox-workspace`, `docker-compose.yml`,
`docker-compose.sandbox-docker.yml`, `.github/workflows/ci.yml`, `packages/{bus,cdp,browser}/VENDOR.md`, `LICENSE`,
`server.json`. **License sources:** for npm, the `license` field of each locked version's `package.json` in Deno's npm
cache (`<DENO_DIR>/npm/registry.npmjs.org/<name>/<version>/package.json`); for JSR `@std/*`, the
`the Deno authors. … MIT license.` header in that version's cached sources. Container images, Debian packages, the Deno
runtime and the GitHub Actions carry no license data in the repository, so they are `NOASSERTION`.

**Scope** follows where a component is used, not how it is declared: `required` is imported by shipped code, bundled
into the web app, or installed in a shipped image; `dev` is reached only from tests, test tiers or CI; `optional` is
declared but not imported anywhere, or belongs to the opt-in Docker workspace backend. A transitive component takes the
strongest scope of any direct dependency that reaches it in `deno.lock`. In the CycloneDX file `dev` is written as the
CycloneDX scope `excluded` and the exact value is kept in the `ttk:scope` property.

## Component inventory

### Root

| Component    | Version | Type        | Ecosystem | PURL                             | License | Direct/Transitive | Scope    | Notes                                        |
| ------------ | ------- | ----------- | --------- | -------------------------------- | ------- | ----------------- | -------- | -------------------------------------------- |
| tykotech-mcp | 0.2.0   | application | Root      | `pkg:generic/tykotech-mcp@0.2.0` | MIT     | Root              | required | MCP Registry name `eu.tykotech/tykotech-mcp` |

### First-party workspace packages

The ten Deno workspace members (`deno.json` `workspace`), each version 0.2.0, MIT per the repository `LICENSE`. `bus`,
`cdp` and `browser` are vendored: their `VENDOR.md` names the upstream (recorded in CycloneDX as `pedigree.ancestors`).
The upstream's own license is not recorded in the repository.

| Component         | Version | Type    | Ecosystem            | PURL                                    | License | Direct/Transitive | Scope    | Notes                                               |
| ----------------- | ------- | ------- | -------------------- | --------------------------------------- | ------- | ----------------- | -------- | --------------------------------------------------- |
| @tykotech/agents  | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/agents@0.2.0`  | MIT     | Direct            | required |                                                     |
| @tykotech/browser | 0.2.0   | library | Vendored (workspace) | `pkg:generic/%40tykotech/browser@0.2.0` | MIT     | Direct            | required | vendored from browser-use-cleanR @bua/browser@0.1.0 |
| @tykotech/bus     | 0.2.0   | library | Vendored (workspace) | `pkg:generic/%40tykotech/bus@0.2.0`     | MIT     | Direct            | required | vendored from browser-use-cleanR @bua/bus@0.1.0     |
| @tykotech/cdp     | 0.2.0   | library | Vendored (workspace) | `pkg:generic/%40tykotech/cdp@0.2.0`     | MIT     | Direct            | required | vendored from browser-use-cleanR @bua/cdp@0.1.0     |
| @tykotech/cli     | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/cli@0.2.0`     | MIT     | Direct            | required |                                                     |
| @tykotech/gateway | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/gateway@0.2.0` | MIT     | Direct            | required |                                                     |
| @tykotech/mcp     | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/mcp@0.2.0`     | MIT     | Direct            | required |                                                     |
| @tykotech/sandbox | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/sandbox@0.2.0` | MIT     | Direct            | required |                                                     |
| @tykotech/web     | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/web@0.2.0`     | MIT     | Direct            | required |                                                     |
| @tykotech/wire    | 0.2.0   | library | Workspace            | `pkg:generic/%40tykotech/wire@0.2.0`    | MIT     | Direct            | required |                                                     |

### JSR (Deno standard library)

22 packages, 14 declared in `deno.json` `imports`. Versions are the resolved versions in `deno.lock`.

| Component            | Version  | Type    | Ecosystem | PURL                                   | License | Direct/Transitive | Scope    | Notes                                                                 |
| -------------------- | -------- | ------- | --------- | -------------------------------------- | ------- | ----------------- | -------- | --------------------------------------------------------------------- |
| @std/assert          | 1.0.19   | library | JSR       | `pkg:jsr/%40std/assert@1.0.19`         | MIT     | Direct            | dev      |                                                                       |
| @std/async           | 1.5.1    | library | JSR       | `pkg:jsr/%40std/async@1.5.1`           | MIT     | Direct            | required |                                                                       |
| @std/cli             | 1.0.32   | library | JSR       | `pkg:jsr/%40std/cli@1.0.32`            | MIT     | Direct            | required |                                                                       |
| @std/crypto          | 1.1.0    | library | JSR       | `pkg:jsr/%40std/crypto@1.1.0`          | MIT     | Direct            | required |                                                                       |
| @std/encoding        | 1.0.11   | library | JSR       | `pkg:jsr/%40std/encoding@1.0.11`       | MIT     | Direct            | required |                                                                       |
| @std/expect          | 1.0.20   | library | JSR       | `pkg:jsr/%40std/expect@1.0.20`         | MIT     | Direct            | dev      |                                                                       |
| @std/fs              | 1.0.24   | library | JSR       | `pkg:jsr/%40std/fs@1.0.24`             | MIT     | Direct            | required | imported directly only by tests; shipped as a dependency of @std/http |
| @std/http            | 1.1.4    | library | JSR       | `pkg:jsr/%40std/http@1.1.4`            | MIT     | Direct            | required |                                                                       |
| @std/log             | 0.224.14 | library | JSR       | `pkg:jsr/%40std/log@0.224.14`          | MIT     | Direct            | optional | declared in deno.json, never imported                                 |
| @std/path            | 1.1.6    | library | JSR       | `pkg:jsr/%40std/path@1.1.6`            | MIT     | Direct            | required |                                                                       |
| @std/streams         | 1.2.0    | library | JSR       | `pkg:jsr/%40std/streams@1.2.0`         | MIT     | Direct            | required | declared in deno.json, never imported directly; reached transitively  |
| @std/testing         | 1.0.21   | library | JSR       | `pkg:jsr/%40std/testing@1.0.21`        | MIT     | Direct            | dev      |                                                                       |
| @std/ulid            | 1.0.0    | library | JSR       | `pkg:jsr/%40std/ulid@1.0.0`            | MIT     | Direct            | required |                                                                       |
| @std/uuid            | 1.1.2    | library | JSR       | `pkg:jsr/%40std/uuid@1.1.2`            | MIT     | Direct            | required |                                                                       |
| @std/bytes           | 1.0.6    | library | JSR       | `pkg:jsr/%40std/bytes@1.0.6`           | MIT     | Transitive        | required |                                                                       |
| @std/data-structures | 1.1.3    | library | JSR       | `pkg:jsr/%40std/data-structures@1.1.3` | MIT     | Transitive        | required |                                                                       |
| @std/fmt             | 1.0.10   | library | JSR       | `pkg:jsr/%40std/fmt@1.0.10`            | MIT     | Transitive        | required |                                                                       |
| @std/html            | 1.0.7    | library | JSR       | `pkg:jsr/%40std/html@1.0.7`            | MIT     | Transitive        | required |                                                                       |
| @std/internal        | 1.0.14   | library | JSR       | `pkg:jsr/%40std/internal@1.0.14`       | MIT     | Transitive        | required |                                                                       |
| @std/io              | 0.225.3  | library | JSR       | `pkg:jsr/%40std/io@0.225.3`            | MIT     | Transitive        | optional |                                                                       |
| @std/media-types     | 1.1.0    | library | JSR       | `pkg:jsr/%40std/media-types@1.1.0`     | MIT     | Transitive        | required |                                                                       |
| @std/net             | 1.0.7    | library | JSR       | `pkg:jsr/%40std/net@1.0.7`             | MIT     | Transitive        | required |                                                                       |

### npm

52 packages, 7 declared in `deno.json` `imports`. The server uses the MCP SDK, Hono and Zod; the web app is bundled from
Web Awesome (and the parts of its tree it imports) and an icon sprite built from `lucide-static`. `deno bundle` includes
only the modules the web app reaches, so not every transitive package below ends up in `packages/web/dist`; the lockfile
does not say which, so every one reachable from a required package is listed as `required`.

| Component                    | Version | Type    | Ecosystem | PURL                                           | License      | Direct/Transitive | Scope    | Notes                                                                           |
| ---------------------------- | ------- | ------- | --------- | ---------------------------------------------- | ------------ | ----------------- | -------- | ------------------------------------------------------------------------------- |
| @awesome.me/webawesome       | 3.14.0  | library | npm       | `pkg:npm/%40awesome.me/webawesome@3.14.0`      | MIT          | Direct            | required | bundled into the web app by `deno task build:web`                               |
| @modelcontextprotocol/client | 2.4.0   | library | npm       | `pkg:npm/%40modelcontextprotocol/client@2.4.0` | Apache-2.0   | Direct            | dev      | tests and container/compose tiers only                                          |
| @modelcontextprotocol/hono   | 2.0.2   | library | npm       | `pkg:npm/%40modelcontextprotocol/hono@2.0.2`   | Apache-2.0   | Direct            | required |                                                                                 |
| @modelcontextprotocol/server | 2.4.0   | library | npm       | `pkg:npm/%40modelcontextprotocol/server@2.4.0` | Apache-2.0   | Direct            | required |                                                                                 |
| hono                         | 4.13.19 | library | npm       | `pkg:npm/hono@4.13.19`                         | MIT          | Direct            | required |                                                                                 |
| lucide-static                | 1.49.0  | library | npm       | `pkg:npm/lucide-static@1.49.0`                 | ISC          | Direct            | required | build-time: scripts/build_icons.ts emits the icon sprite into packages/web/dist |
| zod                          | 4.6.7   | library | npm       | `pkg:npm/zod@4.6.7`                            | MIT          | Direct            | required |                                                                                 |
| @ctrl/tinycolor              | 4.1.0   | library | npm       | `pkg:npm/%40ctrl/tinycolor@4.1.0`              | MIT          | Transitive        | required |                                                                                 |
| @floating-ui/core            | 1.8.0   | library | npm       | `pkg:npm/%40floating-ui/core@1.8.0`            | MIT          | Transitive        | required |                                                                                 |
| @floating-ui/dom             | 1.8.0   | library | npm       | `pkg:npm/%40floating-ui/dom@1.8.0`             | MIT          | Transitive        | required |                                                                                 |
| @floating-ui/utils           | 0.2.12  | library | npm       | `pkg:npm/%40floating-ui/utils@0.2.12`          | MIT          | Transitive        | required |                                                                                 |
| @konnorr/qr-creator          | 1.1.0   | library | npm       | `pkg:npm/%40konnorr/qr-creator@1.1.0`          | MIT          | Transitive        | required |                                                                                 |
| @lit-labs/ssr                | 4.1.0   | library | npm       | `pkg:npm/%40lit-labs/ssr@4.1.0`                | BSD-3-Clause | Transitive        | required |                                                                                 |
| @lit-labs/ssr-client         | 1.1.8   | library | npm       | `pkg:npm/%40lit-labs/ssr-client@1.1.8`         | BSD-3-Clause | Transitive        | required |                                                                                 |
| @lit-labs/ssr-dom-shim       | 1.6.0   | library | npm       | `pkg:npm/%40lit-labs/ssr-dom-shim@1.6.0`       | BSD-3-Clause | Transitive        | required |                                                                                 |
| @lit/context                 | 1.1.6   | library | npm       | `pkg:npm/%40lit/context@1.1.6`                 | BSD-3-Clause | Transitive        | required |                                                                                 |
| @lit/react                   | 1.0.8   | library | npm       | `pkg:npm/%40lit/react@1.0.8`                   | BSD-3-Clause | Transitive        | required |                                                                                 |
| @lit/reactive-element        | 2.1.2   | library | npm       | `pkg:npm/%40lit/reactive-element@2.1.2`        | BSD-3-Clause | Transitive        | required |                                                                                 |
| @modelcontextprotocol/core   | 2.4.0   | library | npm       | `pkg:npm/%40modelcontextprotocol/core@2.4.0`   | Apache-2.0   | Transitive        | required |                                                                                 |
| @parse5/tools                | 0.3.0   | library | npm       | `pkg:npm/%40parse5/tools@0.3.0`                | MIT          | Transitive        | required |                                                                                 |
| @shoelace-style/animations   | 1.2.0   | library | npm       | `pkg:npm/%40shoelace-style/animations@1.2.0`   | MIT          | Transitive        | required |                                                                                 |
| @shoelace-style/localize     | 3.2.3   | library | npm       | `pkg:npm/%40shoelace-style/localize@3.2.3`     | MIT          | Transitive        | required |                                                                                 |
| @types/react                 | 19.3.0  | library | npm       | `pkg:npm/%40types/react@19.3.0`                | MIT          | Transitive        | required |                                                                                 |
| @types/trusted-types         | 2.0.7   | library | npm       | `pkg:npm/%40types/trusted-types@2.0.7`         | MIT          | Transitive        | required |                                                                                 |
| composed-offset-position     | 0.0.6   | library | npm       | `pkg:npm/composed-offset-position@0.0.6`       | MIT          | Transitive        | required |                                                                                 |
| cross-spawn                  | 7.0.6   | library | npm       | `pkg:npm/cross-spawn@7.0.6`                    | MIT          | Transitive        | dev      |                                                                                 |
| csstype                      | 3.2.3   | library | npm       | `pkg:npm/csstype@3.2.3`                        | MIT          | Transitive        | required |                                                                                 |
| data-uri-to-buffer           | 4.0.1   | library | npm       | `pkg:npm/data-uri-to-buffer@4.0.1`             | MIT          | Transitive        | required |                                                                                 |
| enhanced-resolve             | 5.24.5  | library | npm       | `pkg:npm/enhanced-resolve@5.24.5`              | MIT          | Transitive        | required |                                                                                 |
| entities                     | 6.0.1   | library | npm       | `pkg:npm/entities@6.0.1`                       | BSD-2-Clause | Transitive        | required |                                                                                 |
| eventsource                  | 3.0.7   | library | npm       | `pkg:npm/eventsource@3.0.7`                    | MIT          | Transitive        | dev      |                                                                                 |
| eventsource-parser           | 3.1.1   | library | npm       | `pkg:npm/eventsource-parser@3.1.1`             | MIT          | Transitive        | dev      |                                                                                 |
| fetch-blob                   | 3.2.0   | library | npm       | `pkg:npm/fetch-blob@3.2.0`                     | MIT          | Transitive        | required |                                                                                 |
| formdata-polyfill            | 4.0.10  | library | npm       | `pkg:npm/formdata-polyfill@4.0.10`             | MIT          | Transitive        | required |                                                                                 |
| graceful-fs                  | 4.2.11  | library | npm       | `pkg:npm/graceful-fs@4.2.11`                   | ISC          | Transitive        | required |                                                                                 |
| isexe                        | 2.0.0   | library | npm       | `pkg:npm/isexe@2.0.0`                          | ISC          | Transitive        | dev      |                                                                                 |
| jose                         | 6.2.13  | library | npm       | `pkg:npm/jose@6.2.13`                          | MIT          | Transitive        | dev      |                                                                                 |
| lit                          | 3.3.3   | library | npm       | `pkg:npm/lit@3.3.3`                            | BSD-3-Clause | Transitive        | required |                                                                                 |
| lit-element                  | 4.2.2   | library | npm       | `pkg:npm/lit-element@4.2.2`                    | BSD-3-Clause | Transitive        | required |                                                                                 |
| lit-html                     | 3.3.3   | library | npm       | `pkg:npm/lit-html@3.3.3`                       | BSD-3-Clause | Transitive        | required |                                                                                 |
| marked                       | 11.2.0  | library | npm       | `pkg:npm/marked@11.2.0`                        | MIT          | Transitive        | required |                                                                                 |
| nanoid                       | 5.1.16  | library | npm       | `pkg:npm/nanoid@5.1.16`                        | MIT          | Transitive        | required |                                                                                 |
| node-domexception            | 1.0.0   | library | npm       | `pkg:npm/node-domexception@1.0.0`              | MIT          | Transitive        | required |                                                                                 |
| node-fetch                   | 3.3.2   | library | npm       | `pkg:npm/node-fetch@3.3.2`                     | MIT          | Transitive        | required |                                                                                 |
| parse5                       | 7.3.0   | library | npm       | `pkg:npm/parse5@7.3.0`                         | MIT          | Transitive        | required |                                                                                 |
| path-key                     | 3.1.1   | library | npm       | `pkg:npm/path-key@3.1.1`                       | MIT          | Transitive        | dev      |                                                                                 |
| pkce-challenge               | 5.0.1   | library | npm       | `pkg:npm/pkce-challenge@5.0.1`                 | MIT          | Transitive        | dev      |                                                                                 |
| shebang-command              | 2.0.0   | library | npm       | `pkg:npm/shebang-command@2.0.0`                | MIT          | Transitive        | dev      |                                                                                 |
| shebang-regex                | 3.0.0   | library | npm       | `pkg:npm/shebang-regex@3.0.0`                  | MIT          | Transitive        | dev      |                                                                                 |
| tapable                      | 2.3.3   | library | npm       | `pkg:npm/tapable@2.3.3`                        | MIT          | Transitive        | required |                                                                                 |
| web-streams-polyfill         | 3.3.3   | library | npm       | `pkg:npm/web-streams-polyfill@3.3.3`           | MIT          | Transitive        | required |                                                                                 |
| which                        | 2.0.2   | library | npm       | `pkg:npm/which@2.0.2`                          | ISC          | Transitive        | dev      |                                                                                 |

### Container images

Base images are pinned by digest in `ARG …_IMAGE=` lines; the `tykotech-*` images are built from this repository (the
Compose files tag them `0.2.0`). `tykotech-sandbox-workspace` and its `debian:trixie-slim` base belong to the opt-in
Docker workspace backend (`docker-compose.sandbox-docker.yml`).

| Component                  | Version     | Type      | Ecosystem  | PURL                                                                                                           | License     | Direct/Transitive | Scope    | Notes                                                                                |
| -------------------------- | ----------- | --------- | ---------- | -------------------------------------------------------------------------------------------------------------- | ----------- | ----------------- | -------- | ------------------------------------------------------------------------------------ |
| debian                     | trixie-slim | container | Docker Hub | `pkg:docker/debian@sha256%3Aa99cfc517144bc59b1978475ec53b46ecabec7e43635402ee5b77cc54cd1b20a?tag=trixie-slim`  | NOASSERTION | Direct            | optional | base, pinned sha256:a99cfc517144bc59b1978475ec53b46ecabec7e43635402ee5b77cc54cd1b20a |
| denoland/deno              | 2.9.7       | container | Docker Hub | `pkg:docker/denoland/deno@sha256%3Afa335acdf6b72106eda2cb6a8cb5f4187e7630e357467489db4b2e7352d5e432?tag=2.9.7` | NOASSERTION | Direct            | required | base, pinned sha256:fa335acdf6b72106eda2cb6a8cb5f4187e7630e357467489db4b2e7352d5e432 |
| tykotech-mcp               | 0.2.0       | container | Built here | `pkg:oci/tykotech-mcp@0.2.0`                                                                                   | MIT         | Direct            | required | built from Dockerfile                                                                |
| tykotech-sandbox           | 0.2.0       | container | Built here | `pkg:oci/tykotech-sandbox@0.2.0`                                                                               | MIT         | Direct            | required | built from docker/Dockerfile.sandbox                                                 |
| tykotech-sandbox-workspace | 0.2.0       | container | Built here | `pkg:oci/tykotech-sandbox-workspace@0.2.0`                                                                     | MIT         | Direct            | optional | built from docker/Dockerfile.sandbox-workspace                                       |

### OS packages installed in the Dockerfiles

Installed with `apt-get install -y --no-install-recommends` and no version pin, so the version is whatever the Debian
trixie archive served at build time (`NOASSERTION` here). Read the exact versions from a built image (see
[Generation and maintenance](#generation-and-maintenance)).

| Component        | Version     | Type    | Ecosystem    | PURL                                            | License     | Direct/Transitive | Scope    | Notes                                                                              |
| ---------------- | ----------- | ------- | ------------ | ----------------------------------------------- | ----------- | ----------------- | -------- | ---------------------------------------------------------------------------------- |
| bubblewrap       | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/bubblewrap?distro=trixie`       | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox                                           |
| ca-certificates  | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/ca-certificates?distro=trixie`  | NOASSERTION | Direct            | required | unpinned apt install in tykotech-mcp, tykotech-sandbox, tykotech-sandbox-workspace |
| chromium         | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/chromium?distro=trixie`         | NOASSERTION | Direct            | required | unpinned apt install in tykotech-mcp                                               |
| chromium-sandbox | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/chromium-sandbox?distro=trixie` | NOASSERTION | Direct            | required | unpinned apt install in tykotech-mcp                                               |
| curl             | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/curl?distro=trixie`             | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| dumb-init        | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/dumb-init?distro=trixie`        | NOASSERTION | Direct            | required | unpinned apt install in tykotech-mcp                                               |
| ffmpeg           | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/ffmpeg?distro=trixie`           | NOASSERTION | Direct            | required | unpinned apt install in tykotech-mcp                                               |
| fonts-liberation | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/fonts-liberation?distro=trixie` | NOASSERTION | Direct            | required | unpinned apt install in tykotech-mcp                                               |
| git              | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/git?distro=trixie`              | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| nodejs           | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/nodejs?distro=trixie`           | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| npm              | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/npm?distro=trixie`              | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| python3          | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/python3?distro=trixie`          | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| python3-pip      | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/python3-pip?distro=trixie`      | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| socat            | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/socat?distro=trixie`            | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |
| util-linux       | NOASSERTION | library | Debian (apt) | `pkg:deb/debian/util-linux?distro=trixie`       | NOASSERTION | Direct            | required | unpinned apt install in tykotech-sandbox, tykotech-sandbox-workspace               |

### Runtime and CI toolchain

| Component           | Version     | Type        | Ecosystem        | PURL                                                                      | License     | Direct/Transitive | Scope    | Notes                                                                           |
| ------------------- | ----------- | ----------- | ---------------- | ------------------------------------------------------------------------- | ----------- | ----------------- | -------- | ------------------------------------------------------------------------------- |
| actions/checkout    | v4.4.0      | application | GitHub Actions   | `pkg:github/actions/checkout@11d5960a326750d5838078e36cf38b85af677262`    | NOASSERTION | Direct            | dev      | pinned to commit 11d5960a326750d5838078e36cf38b85af677262                       |
| deno                | 2.9.7       | platform    | Runtime          | `pkg:github/denoland/deno@v2.9.7`                                         | NOASSERTION | Direct            | required | runtime in every image (denoland/deno base) and in CI (setup-deno deno-version) |
| denoland/setup-deno | v2.0.5      | application | GitHub Actions   | `pkg:github/denoland/setup-deno@22d081ff2d3a40755e97629de92e3bcbfa7cf2ed` | NOASSERTION | Direct            | dev      | pinned to commit 22d081ff2d3a40755e97629de92e3bcbfa7cf2ed                       |
| ffmpeg (CI runner)  | NOASSERTION | application | Ubuntu (apt, CI) | `pkg:deb/ubuntu/ffmpeg`                                                   | NOASSERTION | Direct            | dev      | unpinned, browser job of ci.yml (recording suite)                               |

## License summary

| License      | Components | Flag                   |
| ------------ | ---------- | ---------------------- |
| MIT          | 69         | Permissive             |
| NOASSERTION  | 21         | Unknown — needs review |
| BSD-3-Clause | 9          | Permissive             |
| Apache-2.0   | 4          | Permissive             |
| ISC          | 4          | Permissive             |
| BSD-2-Clause | 1          | Permissive             |

- **Copyleft:** none of the components with a determined license is GPL, LGPL, AGPL, MPL, EPL or CDDL.
- **Unknown (`NOASSERTION`):** every Debian package, both base images, the Deno runtime and the two GitHub Actions.
  These are the components for legal review. The OS packages in particular include components commonly distributed under
  copyleft terms (for example `ffmpeg`, `git`, `util-linux`, `bubblewrap`); their actual licenses must be read from the
  built images (`/usr/share/doc/<package>/copyright`) or an image scan, not assumed.
- **Conflicts:** none found among determined licenses (MIT, BSD-2-Clause, BSD-3-Clause, Apache-2.0 and ISC are mutually
  compatible with the project's MIT license). Apache-2.0 (`@modelcontextprotocol/*`) carries a NOTICE/attribution
  obligation on redistribution.
- **Vendored code:** `@tykotech/bus`, `@tykotech/cdp` and `@tykotech/browser` are derived from `browser-use-cleanR`
  `@bua/*` 0.1.0; `VENDOR.md` does not state the upstream license.

## Dependency relationships

### Direct dependencies

JSR, as declared in `deno.json` `imports` (`Lock deps` is the number of dependencies `deno.lock` records for the
resolved version):

| Package       | Declared range | Resolved | Pinning                        | Scope    | Lock deps |
| ------------- | -------------- | -------- | ------------------------------ | -------- | --------- |
| @std/assert   | `^1.0.19`      | 1.0.19   | caret (minor/patch float)      | dev      | 1         |
| @std/async    | `^1.5.1`       | 1.5.1    | caret (minor/patch float)      | required | 1         |
| @std/cli      | `^1.0.32`      | 1.0.32   | caret (minor/patch float)      | required | 2         |
| @std/crypto   | `^1.1.0`       | 1.1.0    | caret (minor/patch float)      | required | 0         |
| @std/encoding | `^1.0.11`      | 1.0.11   | caret (minor/patch float)      | required | 0         |
| @std/expect   | `^1.0.20`      | 1.0.20   | caret (minor/patch float)      | dev      | 3         |
| @std/fs       | `^1.0.24`      | 1.0.24   | caret (minor/patch float)      | required | 2         |
| @std/http     | `^1.1.4`       | 1.1.4    | caret (minor/patch float)      | required | 9         |
| @std/log      | `~0.224.14`    | 0.224.14 | tilde (patch float)            | optional | 3         |
| @std/path     | `^1.1.6`       | 1.1.6    | caret (minor/patch float)      | required | 1         |
| @std/streams  | `^1.2.0`       | 1.2.0    | caret (minor/patch float)      | required | 1         |
| @std/testing  | `^1.0.21`      | 1.0.21   | caret (minor/patch float)      | dev      | 6         |
| @std/ulid     | `1`            | 1.0.0    | major only (minor/patch float) | required | 0         |
| @std/uuid     | `^1.1.2`       | 1.1.2    | caret (minor/patch float)      | required | 2         |

npm:

| Package                      | Declared range | Resolved | Pinning                   | Scope    | Lock deps |
| ---------------------------- | -------------- | -------- | ------------------------- | -------- | --------- |
| @awesome.me/webawesome       | `3.14.0`       | 3.14.0   | exact                     | required | 13        |
| @modelcontextprotocol/client | `^2.4.0`       | 2.4.0    | caret (minor/patch float) | dev      | 7         |
| @modelcontextprotocol/hono   | `^2.0.2`       | 2.0.2    | caret (minor/patch float) | required | 2         |
| @modelcontextprotocol/server | `^2.4.0`       | 2.4.0    | caret (minor/patch float) | required | 2         |
| hono                         | `^4.13.19`     | 4.13.19  | caret (minor/patch float) | required | 0         |
| lucide-static                | `1.49.0`       | 1.49.0   | exact                     | required | 0         |
| zod                          | `^4.6.7`       | 4.6.7    | caret (minor/patch float) | required | 0         |

Workspace packages depend on each other as the layering rule in [AGENTS.md](../../AGENTS.md) describes, read from their
non-test import sites: `browser` → `bus`, `cdp`; `mcp` → `browser`, `bus`, `cdp`, `wire`; `gateway` → `agents`,
`browser`, `cdp`, `mcp`, `sandbox`, `wire`; `web` → `wire`; `cli` → `cdp`, `gateway`, `mcp`, `sandbox` (dynamic
imports). `bus`, `cdp`, `wire`, `sandbox` and `agents` import no other workspace package.

### Transitive dependencies

- JSR: 22 resolved packages for 14 direct ones; the 8 transitive ones are standard-library internals (`@std/bytes`,
  `@std/data-structures`, `@std/fmt`, `@std/html`, `@std/internal`, `@std/io`, `@std/media-types`, `@std/net`).
- npm: 52 resolved packages for 7 direct ones. Most of the 45 transitive packages come from `@awesome.me/webawesome`
  (Lit, Floating UI, Shoelace helpers, `marked`, `nanoid`, and `@lit-labs/ssr`'s Node helpers);
  `@modelcontextprotocol/client` (dev only) brings `cross-spawn`, `eventsource`, `jose`, `pkce-challenge` and their
  helpers.
- The full edge list is the `dependencies` array of the CycloneDX file.

### Pinned and floating versions

- **Lockfile:** every JSR and npm package resolves to one exact version in `deno.lock`, and the lockfile is frozen:
  `deno task gate:lock` (`deno install --frozen`) fails on drift, CI runs `deno install --frozen` in every job, and the
  images build with `deno cache --frozen`. A floating range therefore cannot change what is installed without a reviewed
  lockfile change.
- **Ranges in `deno.json`:** `@awesome.me/webawesome` and `lucide-static` are exact; the MCP SDK, Hono, Zod and most
  `@std/*` are caret ranges; `@std/log` is a tilde range; `@std/ulid` is major-only (`1`). The risk is at update time:
  regenerating the lockfile can move these within their ranges, so an update is a reviewed change (see
  [dependencies.md](dependencies.md#dependency-update-guidelines)).
- **Container bases:** pinned by digest (`denoland/deno:2.9.7@sha256:fa33…`, `debian:trixie-slim@sha256:a99c…`);
  `tests/unit/images_test.ts` holds the three Dockerfiles and CI to one Deno version.
- **OS packages:** not pinned. Each image build can install newer Debian package versions (security fixes, but also
  unreviewed changes); the SBOM of a built image is the record of what shipped.
- **GitHub Actions:** pinned by commit SHA, with the tag as a comment.

### Declared but unused

- `@std/log` is declared in `deno.json` `imports` but no `.ts` file imports it (two comments in `packages/bus/src`
  mention it). With it, `@std/io` is in the lockfile only through `@std/log`.
- `@std/streams` is declared but not imported directly; it is still installed as a dependency of `@std/http`.

## Known vulnerabilities

`deno audit` was run against the committed `deno.lock` on 2026-11-29T18:39:32Z:

```
$ deno audit
No known vulnerabilities found
```

That result covers the locked registry packages as `deno audit` checks them. It does not cover the Debian packages, the
base images, Chromium or ffmpeg, which change with every image build; no image scanner was available in the review
environment, so those were not scanned. Recommended commands:

```sh
deno task audit                                   # registry packages in deno.lock (same as CI's audit job)
docker compose build                              # builds tykotech-mcp:0.2.0 and tykotech-sandbox:0.2.0
trivy image tykotech-mcp:0.2.0                    # OS packages, Chromium, ffmpeg
trivy image tykotech-sandbox:0.2.0
grype tykotech-mcp:0.2.0                          # an alternative scanner
```

## Generation and maintenance

This SBOM was generated from the sources above by a review-time script (not committed to the repository) that parses
`deno.lock` and the Dockerfiles and reads licenses from Deno's cache. Equivalent results with standard tools:

```sh
deno install --frozen                             # populate DENO_DIR with exactly the locked versions
syft dir:. -o cyclonedx-json=docs/reference/sbom/sbom.cyclonedx.json   # source SBOM; whether deno.lock is read depends on the syft version
syft tykotech-mcp:0.2.0 -o cyclonedx-json=sbom-tykotech-mcp.cdx.json   # built gateway image, with OS package versions
syft tykotech-sandbox:0.2.0 -o cyclonedx-json=sbom-tykotech-sandbox.cdx.json
docker buildx build --sbom=true -t tykotech-mcp:0.2.0 .                # BuildKit SBOM attestation at build time
```

Check that a generated file is well-formed with a CycloneDX validator, for example
`cyclonedx validate --input-file docs/reference/sbom/sbom.cyclonedx.json`.

**Update policy:** regenerate both files on every change to `deno.json`, `deno.lock`, a Dockerfile, a Compose file or
`.github/workflows/ci.yml`, and on every release; the release's SBOM should be the one generated from the built images.

**Automation (recommended, not yet in CI):** `.github/workflows/ci.yml` currently runs only on `workflow_dispatch` and
its `audit` job runs `deno audit`. Adding, in the `container` job after `docker build`, a `syft`/`trivy` step that
writes the image SBOM and fails on high-severity findings, and attaching the image SBOMs to each release, would close
the OS-package gap above.
