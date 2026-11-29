# Multi-MCP documentation

Multi-MCP (`tykotech-mcp` 0.2.0) is an MCP server with a real, sandboxed Chromium inside it, a live view where people
can watch and take over, a private coding sandbox, agents and an encrypted state database. These pages are organised by
the [Diátaxis](https://diataxis.fr/) model: tutorials to learn, how-to guides to get a task done, explanations to
understand, and reference to look things up. Everything here is derived from the code; where something could not be
verified, the page says so.

![Architecture overview](assets/architecture-diagram.png)

## Getting started (tutorials)

| Page                                                            | You will                                                                |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [1. Installation](getting-started/01-installation.md)           | Install Docker, run the start script, sign in, connect an MCP client.   |
| [2. Configuration](getting-started/02-configuration.md)         | Change reachability, the browser allowlist, memory and access.          |
| [3. Local development](getting-started/03-local-development.md) | Run the gateway and web app from source with Deno, debug, troubleshoot. |

## How-to guides

| Guide                                                            | Solves                                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [Connecting clients](guides/connecting-clients.md)               | Connect Claude Code or any Streamable HTTP / stdio client, or an A2A agent.     |
| [Managing access](guides/managing-access.md)                     | Scopes, API keys, accounts, Host and Origin allowlists, browser-typed secrets.  |
| [Using the web app](guides/using-the-web-app.md)                 | Sessions, Live View, Workspaces, Resources, Agents, Users and System screens.   |
| [Coding sandbox and agents](guides/coding-sandbox-and-agents.md) | Workspaces, agent tasks, model providers, SlopLord, memory, A2A, A2UI.          |
| [Deploying to production](guides/deploying-to-production.md)     | TLS proxy, configuration, scoping egress, backup and update, start-up refusals. |
| [Setting up monitoring](guides/setting-up-monitoring.md)         | Health checks, diagnostics, Prometheus metrics, logs and alerts.                |
| [Running tests](guides/run-tests.md)                             | Pick and run the right test tier; coverage; CI.                                 |
| [Development planning](guides/development-planning.md)           | Evaluate, design, review and ship a change; definition of done.                 |

## Concepts (explanation)

| Page                                                                         | Explains                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [Architectural overview](concepts/architectural-overview.md)                 | Layers, packages, the request pipeline; the logic-, data- and resource-flow diagrams. |
| [Security model](concepts/security-model.md)                                 | Threats, the guard at each boundary, secrets, process permissions, data at rest.      |
| [Functionality and capabilities](concepts/functionality-and-capabilities.md) | Every implemented capability traced to code, the roles matrix, coverage and gaps.     |

## Design

| Page                             | Records                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| [UI design](design/ui-design.md) | The web app's design tokens, layout, components, screens, navigation, states and accessibility. |

## Reference

| Page                                                         | Lists                                                                                           |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| [MCP reference](reference/mcp.md)                            | Every tool, browser sessions, resources, notifications, errors, MCP Apps, the live-view socket. |
| [API endpoints](reference/api-endpoints.md)                  | Every HTTP route, its scope, conventions and problem documents.                                 |
| [Data model](reference/data-model.md)                        | `ttk.db` schema, JSON stores, the data directory, what is encrypted.                            |
| [Environment variables](reference/environment-variables.md)  | Every `TTK_*` setting, with examples and troubleshooting.                                       |
| [Commands, scripts and tests](reference/commands-scripts.md) | CLI commands, `deno task`s, scripts, Docker commands, test tiers.                               |
| [Dependencies](reference/dependencies.md)                    | Runtime, web and tooling dependencies, compatibility, update rules.                             |
| [Docker reference](reference/docker-reference.md)            | Images, Compose services, volumes, networks, operations, backup.                                |
| [Software Bill of Materials](reference/sbom.md)              | Every component with version, license and PURL; CycloneDX in `reference/sbom/`.                 |

## Elsewhere in the repository

[README.md](../README.md) · [AGENTS.md](../AGENTS.md) (rules for AI agents and contributors) ·
[CONTRIBUTING.md](../CONTRIBUTING.md) · [SECURITY.md](../SECURITY.md) · [CHANGELOG.md](../CHANGELOG.md) ·
[secrets/README.md](../secrets/README.md) (every secret file) ·
[packages/sandbox/README.md](../packages/sandbox/README.md) (the sandbox service).
