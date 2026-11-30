# 2. Configuration

This tutorial walks through the settings a first installation usually changes: who can reach the server, which sites its
browser may open, how much memory it gets, and who may use it. It assumes you finished
[1. Installation](01-installation.md). Every setting is listed in
[Environment variables](../reference/environment-variables.md).

## How configuration works

Multi-MCP is configured only through `TTK_*` environment variables, read once at start-up by
`packages/gateway/src/config.ts`. An invalid value stops start-up with one line, `error: <VARIABLE>: <problem>`, before
anything listens. Secrets are never values in the environment: they are files the variables point at (`*_FILE`).

| Where                                | What goes there                                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env` (beside `docker-compose.yml`) | The settings most installs change, active, and every other Compose setting commented out at its default (below). Written by `setup` from `.env.example`; git-ignored.           |
| `secrets/`                           | API keys, the admin account, the database key, browser secrets, the sandbox token, git remotes. Written by `setup`; git-ignored ([secrets/README.md](../../secrets/README.md)). |
| `docker-compose.override.yml`        | A setting `.env` does not list, under the gateway's `environment:`; extra file secrets. Yours, git-ignored, merged by Compose automatically.                                    |
| The web app (System)                 | Model providers, agent settings, memory embedder, per-credential origins, accounts — stored in the data volume.                                                                 |

## Step 1: Look at `.env`

`setup` created `.env` from `.env.example`. Its first block is what most installs change:

```sh
TTK_BIND=127.0.0.1                     # 127.0.0.1 = this computer only; 0.0.0.0 = your whole network too
TTK_PORT=8787                          # the port, the same on this computer and in the container
TTK_PUBLIC_URL=http://127.0.0.1:8787   # the address you type in the browser
TTK_ALLOWED_HOSTS=                     # every name you open it under, if more than TTK_PUBLIC_URL's
TTK_ALLOWED_DOMAINS=                   # websites the browser may open; empty = any website
TTK_MEMORY_LIMIT=1536m                 # memory for the web app and every browser it runs
```

Below it, every other setting Compose passes on is commented out at its default, grouped by topic (access, browser and
live view, MCP clients, files and links, agents and the sandbox, operations): remove the leading `#` to change one.
Change a value, save, and run the start script again (or `docker compose up -d`). An `.env` from an earlier version
keeps working: a missing line keeps its default, and `TTK_GATEWAY_MEMORY` is still read when `TTK_MEMORY_LIMIT` is
unset.

| Goal                             | In `.env`                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Reach it from your network       | `TTK_BIND=0.0.0.0` and `TTK_PUBLIC_URL=http://<this computer's address>:8787`                 |
| Open it under several names      | `TTK_ALLOWED_HOSTS=127.0.0.1,localhost,192.168.1.10,mcp.example.com`                          |
| Behind your own domain           | `TTK_PUBLIC_URL=https://mcp.example.com` ([production](../guides/deploying-to-production.md)) |
| Another port                     | `TTK_PORT=9000` and `TTK_PUBLIC_URL=http://127.0.0.1:9000`                                    |
| Limit the websites it visits     | `TTK_ALLOWED_DOMAINS=example.com,docs.example.com`                                            |
| More memory and browsers         | `TTK_MEMORY_LIMIT=4g` and `TTK_MAX_SESSIONS=12`                                               |
| Keep idle live views open longer | `TTK_SESSION_TTL_S=7200`                                                                      |

**Why `TTK_PUBLIC_URL` and `TTK_ALLOWED_HOSTS` matter.** The server refuses requests whose `Host` header is not one it
expects (`400 host-forbidden`) and browser requests from an unexpected `Origin` (`403 origin-forbidden`), which guards
against DNS rebinding and cross-site requests. Both lists are derived from `TTK_PUBLIC_URL`, so a server you open under
one address needs nothing else. Opened under more than one (this computer, a LAN address, a domain), name them all in
`TTK_ALLOWED_HOSTS`: the Origin list follows it, so the web app and its live view work under each. A name left out is
refused, and the live view with it. `TTK_ALLOWED_ORIGINS` sets the Origin list on its own, for the rare case it must
differ.

## Step 2: Restrict where the browser goes

With `TTK_ALLOWED_DOMAINS` empty, the browser may open any site. Setting it to a list (a host matches itself and its
subdomains) makes Chromium refuse every off-list document request — links, redirects, pop-ups, iframes — before it is
sent, and bounds the server-side `browser_head` tool too. `TTK_ALLOWED_DOMAINS_SCOPE=all` (in `.env`) extends the check
to every request and disables WebRTC. The allowlist is not a network boundary: on a network with internal services, also
give the container a network that reaches only allowed sites.

## Step 3: Set anything else in an override

`.env` reaches only the names it lists. For anything else, create `docker-compose.override.yml` next to
`docker-compose.yml`:

```yaml
services:
  multi-mcp:
    environment:
      TTK_METRICS: 'true' # Prometheus metrics (default off)
      TTK_AGENT_TASK_RETENTION_S: '172800' # keep finished agent tasks two days (default one)
```

Run `docker compose up -d`; Compose merges the override on its own. More:
[Docker reference › Your own override](../reference/docker-reference.md#your-own-override).

## Step 4: Check what the server parsed

```sh
docker compose run --rm --no-deps multi-mcp ttk doctor
```

`doctor` prints the parsed configuration and its warnings, never a secret, and exits 1 on an error. In the web app,
**System › Configuration** shows every setting with its running value and whether it was set, defaulted or derived;
**System › Compose** drafts a `.env` and an override for you (nothing is written on the server), and **System ›
Diagnostics** runs live checks of the MCP endpoint, a model provider, browser reach and the coding sandbox.

## Step 5: Give people and programs access

`setup` created two credentials:

| Credential                     | Holds                                                                                                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The `admin` account            | Every scope. Sign in to the web app with it.                                                                                                                                      |
| The `client` API key (`ttk_…`) | The scopes the stack's features need: `mcp:invoke`, `view:watch`, `view:control`, `files:read`, `files:write`, `sandbox:execute`, `agent:invoke`, `model:invoke`, `a2ui:publish`. |

Give each client its own key with only the scopes it needs, and each person their own account (**Users › Add user**):

```sh
deno task doctor --new-key my-client --scopes mcp:invoke,view:watch --save
# without Deno:
docker compose run --rm --no-deps multi-mcp ttk doctor --new-key my-client --scopes mcp:invoke,view:watch
```

The raw key is printed once; `--save` (checkout only) adds the hashed record to `secrets/ttk_api_keys.json`, which the
gateway reloads within a second. Without `--save`, paste the printed record into that file yourself. The 14 scopes and
what each allows: [Managing access](../guides/managing-access.md).

## Step 6: Optional features

| Feature                  | Turn it on                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Built-in agent, SlopLord | Add a model provider in **System › Agents** ([how](../guides/coding-sandbox-and-agents.md#model-providers)).                           |
| Browser-typed secrets    | Fill in `secrets/ttk_secrets.json` ([format](../../secrets/README.md#browser-typed-secrets)), then `docker compose restart multi-mcp`. |
| Credentialed git clones  | Fill in `secrets/ttk_git_remotes` ([format](../../secrets/README.md#git-remotes)), then `docker compose restart sandbox`.              |
| A2A peers                | `TTK_AGENT_PEERS_FILE` plus a token file ([how](../guides/coding-sandbox-and-agents.md#a2a)).                                          |
| Prometheus metrics       | `TTK_METRICS=true` in an override ([monitoring](../guides/setting-up-monitoring.md)).                                                  |

Next: connect your clients ([Connecting clients](../guides/connecting-clients.md)), or run the code from source
([3. Local development](03-local-development.md)).
