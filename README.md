<p align="center"><img src="packages/web/static/brand/multi-mcp-wordmark.png" alt="Multi-MCP" width="180"></p>

<h1 align="center">Multi-MCP</h1>

<p align="center"><b>An MCP server with a real, sandboxed browser inside it — and a live view where people can take over.</b></p>

<p align="center">
<img alt="version" src="https://img.shields.io/badge/version-0.2.0-blue">
<img alt="license" src="https://img.shields.io/badge/license-MIT-green">
<img alt="Deno" src="https://img.shields.io/badge/Deno-2.9-black">
<img alt="MCP" src="https://img.shields.io/badge/MCP-2026--07--28-purple">
<img alt="CI" src="https://img.shields.io/badge/CI-manual%20runs%20only-lightgrey">
</p>

Multi-MCP (`tykotech-mcp`) gives AI assistants a server-side Chromium they drive through MCP tools, and gives the people
supervising them a live view of the same browser where they can watch, take control and hand back. Around the browser it
adds a private coding sandbox, an agent runtime with A2A 1.0, a file and prompt library, a vector memory and an
encrypted state database, all behind one credential and scope model. It is for teams that want an assistant to browse,
fill forms, download files or write and test code without handing it an unsupervised browser and shell on someone's own
machine. Built on Deno 2.9 and the MCP TypeScript SDK v2.

![Live view](docs/assets/screens/live-view.jpg)

## Key features

- **Browser automation for models** — **57 browser tools**: navigate, click, type, an indexed element table with stable
  state tokens, frames, screenshots, PDF, downloads, network and console logs, the accessibility tree, performance.
- **Human in the loop** — a live screencast in the web app with mouse and keyboard, an exclusive takeover lock, a
  model-to-human handoff link, and WebM recording.
- **Coding sandbox and agents** — private git workspaces where every command runs in a fresh, network-less bubblewrap
  cage; a built-in model agent (OpenAI-compatible or Anthropic providers), the SlopLord coding agent, A2A 1.0 and A2UI
  surfaces.
- **Credentials without exposure** — the browser types stored secrets by name on the domains they are pinned to, so the
  model never sees them; every stored secret is sealed with AES-256-GCM in one SQLite database.
- **Least-privilege access** — hashed API keys and password accounts with 14 scopes, per-owner isolation, Streamable
  HTTP (`/mcp`) and stdio transports.

The full inventory, traced to the code:
[Functionality and capabilities](docs/concepts/functionality-and-capabilities.md).

## Getting started

**Prerequisites:** [Docker Desktop](https://docs.docker.com/get-started/get-docker/) (Windows, macOS) or Docker Engine
with the Compose and Buildx plugins (Linux); about 3 GiB of free memory.

**Install and start** — download or clone this repository, then in its folder:

```sh
git clone https://github.com/TykoDev/Multi-MCP.git && cd Multi-MCP
./start.sh            # macOS, Linux   (Windows: double-click start.cmd)
```

The script builds the images, creates your secrets and `.env`, starts the stack and opens <http://127.0.0.1:8787/>.
**The first run prints the administrator password and an API key once: save them.** Sign in as `admin`.

**Configure** (optional) — `.env` holds the common settings; change one and run the script again:

```sh
TTK_BIND=127.0.0.1                    # 0.0.0.0 to serve your network
TTK_PUBLIC_URL=http://127.0.0.1:8787  # the address clients use
TTK_ALLOWED_DOMAINS=                  # e.g. example.com,docs.example.com to restrict the browser
```

**Connect a client:**

```sh
claude mcp add --transport http multi-mcp http://127.0.0.1:8787/mcp --header "Authorization: Bearer ttk_<key>"
```

Step by step: [Installation](docs/getting-started/01-installation.md) ·
[Configuration](docs/getting-started/02-configuration.md) · [Connecting clients](docs/guides/connecting-clients.md) ·
running from source with Deno: [Local development](docs/getting-started/03-local-development.md).

## Documentation

**[docs/index.md](docs/index.md)** is the entry point: tutorials, how-to guides, concepts (architecture with diagrams,
security model), the UI design reference, and the reference pages (MCP tools, HTTP API, data model, every environment
variable, commands, Docker, dependencies and the SBOM).

## How to contribute

Bug reports, documentation fixes and well-scoped features are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CONDUCT.md). Report vulnerabilities privately via [SECURITY.md](SECURITY.md). What changed:
[CHANGELOG.md](CHANGELOG.md). Rules for AI agents and copilots: [AGENTS.md](AGENTS.md).

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 TykoTech.
