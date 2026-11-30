# Environment variables

Read once at startup. An invalid value stops startup with `<VARIABLE>: <problem>`, never quoting a secret.
`deno task doctor` (or `ttk doctor` in the image) prints what the server parsed. The gateway image presets a few
([Docker reference › The gateway image](docker-reference.md#the-gateway-image)).

| Format   | Rule                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| list     | Comma-separated; entries trimmed, empty entries dropped.                                                                                                                        |
| integer  | Whole number in the stated range.                                                                                                                                               |
| boolean  | `1`, `true`, `yes`, `on` / `0`, `false`, `no`, `off`, any case.                                                                                                                 |
| `*_FILE` | Path to a file holding the value, never copied into the environment. A secret file loses one trailing newline; a byte-order mark, an empty file or stray whitespace is refused. |

## Quick reference

Every variable the gateway, the sandbox service or Compose reads, at a glance; each name links to its section below,
which gives the valid values, ranges and rules. The browser-layer and test-only variables are listed in their own
sections at the end.

| Variable                                             | Required     | Default                                                                                                             | Description                                                                                                                              |
| ---------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [`TTK_HOST`](#reachability)                          | No           | 127.0.0.1                                                                                                           | Bind address.                                                                                                                            |
| [`TTK_PORT`](#reachability)                          | No           | 8787 (0–65535)                                                                                                      | Bind port.                                                                                                                               |
| [`TTK_PUBLIC_URL`](#reachability)                    | No           | `http://127.0.0.1:<port>` on loopback, else `http://<host>:<port>`                                                  | The URL clients use.                                                                                                                     |
| [`TTK_ALLOWED_HOSTS`](#reachability)                 | No           | derived from the public URL and the bind                                                                            | Host header allowlist (DNS-rebinding guard).                                                                                             |
| [`TTK_ALLOWED_ORIGINS`](#reachability)               | No           | `TTK_ALLOWED_HOSTS` when set, else derived from the public URL (plus loopback names on a loopback or wildcard bind) | Browser Origin allowlist as bare hostnames (a scheme or port refuses startup).                                                           |
| [`TTK_API_KEYS`](#authentication)                    | Conditional¹ | none                                                                                                                | Inline JSON array of hashed key records.                                                                                                 |
| [`TTK_API_KEYS_FILE`](#authentication)               | Conditional¹ | none                                                                                                                | File holding the hashed key records.                                                                                                     |
| [`TTK_ADMIN_USER`](#authentication)                  | Conditional¹ | none                                                                                                                | Inline PBKDF2 account record that seeds the user store.                                                                                  |
| [`TTK_ADMIN_USER_FILE`](#authentication)             | Conditional¹ | none; secrets/ttk_admin_user.json is tried                                                                          | File holding the account record that seeds the user store.                                                                               |
| [`TTK_LOGIN_TTL_S`](#authentication)                 | No           | 604800 (60–31536000)                                                                                                | Lifetime of sign-in sessions, in seconds.                                                                                                |
| [`TTK_ANON_SCOPES`](#authentication)                 | No           | the default grant                                                                                                   | Scopes for credential-less principals (loopback development, stdio).                                                                     |
| [`TTK_API_KEYS_REF`](#authentication)                | Conditional¹ | none                                                                                                                | Read the key records once at startup from a secret provider (vault: or op: reference).                                                   |
| [`TTK_SECRETS_REF`](#authentication)                 | No           | none                                                                                                                | Read the browser secrets once at startup from a secret provider.                                                                         |
| [`TTK_VAULT_ADDR`](#secret-providers)                | Conditional⁴ | none                                                                                                                | Vault address for vault: references.                                                                                                     |
| [`TTK_VAULT_TOKEN_FILE`](#secret-providers)          | Conditional⁴ | none                                                                                                                | File holding the Vault token.                                                                                                            |
| [`TTK_VAULT_NAMESPACE`](#secret-providers)           | No           | none                                                                                                                | Vault Enterprise namespace.                                                                                                              |
| [`TTK_OP_CONNECT_URL`](#secret-providers)            | Conditional⁴ | none                                                                                                                | The 1Password Connect server address for op: references.                                                                                 |
| [`TTK_OP_CONNECT_TOKEN_FILE`](#secret-providers)     | Conditional⁴ | none                                                                                                                | File holding the Connect token.                                                                                                          |
| [`TTK_SECRET_PROVIDER_CA_FILE`](#secret-providers)   | No           | none                                                                                                                | PEM file with the certificate authority that signed the provider certificate.                                                            |
| [`TTK_ALLOWED_DOMAINS`](#browser)                    | No           | empty (unrestricted)                                                                                                | Navigation allowlist, which `browser_head` follows too: a host matches itself and its subdomains.                                        |
| [`TTK_ALLOWED_DOMAINS_SCOPE`](#browser)              | No           | documents                                                                                                           | What Chromium judges against the allowlist: document requests only, or every request (`all` needs a non-empty allowlist).                |
| [`TTK_SESSION_OWNERSHIP`](#browser)                  | No           | owner                                                                                                               | Whether sessions are shared among mcp:invoke holders or bound to their creator.                                                          |
| [`TTK_BROWSER_PATH`](#browser)                       | No           | discovered                                                                                                          | Chromium executable.                                                                                                                     |
| [`TTK_BROWSER_ARGS`](#browser)                       | No           | none                                                                                                                | Extra Chromium switches.                                                                                                                 |
| [`TTK_CHROMIUM_NO_SANDBOX`](#browser)                | No           | false                                                                                                               | Runs Chromium without its sandbox.                                                                                                       |
| [`TTK_HEADLESS`](#browser)                           | No           | true                                                                                                                | Run Chromium headless.                                                                                                                   |
| [`TTK_MAX_SESSIONS`](#browser)                       | No           | 8 (1–128)                                                                                                           | Concurrent browser sessions.                                                                                                             |
| [`TTK_SESSION_TTL_S`](#browser)                      | No           | 1800 (10–86400)                                                                                                     | Idle seconds before a session is closed.                                                                                                 |
| [`TTK_MEMORY_LIMIT`](#browser)                       | No           | unset (1536m under Compose)                                                                                         | The container's memory limit (1536m, 1.5g); under Compose it also sets the container's `mem_limit`.                                      |
| [`TTK_SECRETS`](#browser)                            | No           | none                                                                                                                | Inline JSON object of browser secrets.                                                                                                   |
| [`TTK_SECRETS_FILE`](#browser)                       | No           | none                                                                                                                | File holding the browser secrets a model references by name.                                                                             |
| [`TTK_DATA_DIR`](#storage-and-recording)             | No           | none (ephemeral)                                                                                                    | Persistent data directory: profiles, downloads, recordings, the share, users, agent state, ttk.db.                                       |
| [`TTK_DB_KEY_FILE`](#storage-and-recording)          | Conditional² | none (no secret is stored)                                                                                          | File holding the 32-byte key (base64url, base64 or hex.                                                                                  |
| [`TTK_FFMPEG`](#storage-and-recording)               | No           | none (recording off)                                                                                                | Path to ffmpeg.                                                                                                                          |
| [`TTK_DISK_BUDGET_MB`](#storage-and-recording)       | No           | 2048 (64–1048576)                                                                                                   | MiB the file share and recordings may hold together.                                                                                     |
| [`TTK_SIGNED_LINKS`](#signed-links)                  | No           | true with TTK_SIGNED_LINK_KEY_FILE, or with TTK_DATA_DIR plus TTK_DB_KEY_FILE; else false                           | Enables browser_file_link and the public links route.                                                                                    |
| [`TTK_SIGNED_LINK_TTL_S`](#signed-links)             | No           | 3600 (10–3600)                                                                                                      | Default link life, in seconds.                                                                                                           |
| [`TTK_SIGNED_LINK_KEY_FILE`](#signed-links)          | No           | none (generated and sealed in ttk.db)                                                                               | File holding the link-signing key, at least 32 characters.                                                                               |
| [`TTK_MAX_VIEWERS`](#live-view)                      | No           | 4 (1–64)                                                                                                            | Live-view viewers per session.                                                                                                           |
| [`TTK_CAST_QUALITY`](#live-view)                     | No           | 60 (1–100)                                                                                                          | Screencast JPEG quality.                                                                                                                 |
| [`TTK_MCP_APPS`](#mcp-apps)                          | No           | control (off without the embed build)                                                                               | Serves the ui:// embeds.                                                                                                                 |
| [`TTK_MCP_APPS_ORIGINS`](#mcp-apps)                  | No           | none                                                                                                                | Host-sandbox origins (`https://host[:port]`, `http://` only on loopback) a ticket may be bound to, each admitted by TTK_ALLOWED_ORIGINS. |
| [`TTK_MCP_APPS_DOMAIN`](#mcp-apps)                   | No           | none                                                                                                                | Passed to the host as _meta.ui.domain.                                                                                                   |
| [`TTK_RATE_RPM`](#limits-and-transport)              | No           | 120 (1–100000)                                                                                                      | Requests per minute per principal.                                                                                                       |
| [`TTK_MCP_STATEFUL`](#limits-and-transport)          | No           | true                                                                                                                | Serve 2025-era clients a stateful session (Mcp-Session-Id, change push).                                                                 |
| [`TTK_MCP_TOOL_GROUPS`](#limits-and-transport)       | No           | true                                                                                                                | stdio and stateful sessions list one `use_<group>` tool per group until the model opens it.                                              |
| [`TTK_MAX_BODY_KB`](#limits-and-transport)           | No           | 256 (1–65536)                                                                                                       | Largest request body on the other API routes and `/a2a`, in KiB.                                                                         |
| [`TTK_METRICS`](#limits-and-transport)               | No           | false                                                                                                               | Serves Prometheus metrics at GET /metrics to metrics:read or admin.                                                                      |
| [`TTK_CONFIRM_DESTRUCTIVE`](#limits-and-transport)   | No           | true                                                                                                                | Ask a client that declared form elicitation to confirm the seven destructive tools.                                                      |
| [`TTK_HUMAN_HANDOFF`](#limits-and-transport)         | No           | true                                                                                                                | Offers browser_request_human over HTTP, which hands out live-view links the person opens by signing in.                                  |
| [`TTK_LOG_LEVEL`](#logging)                          | No           | info                                                                                                                | Log level.                                                                                                                               |
| [`TTK_LOG_FORMAT`](#logging)                         | No           | json                                                                                                                | pretty for human-readable lines.                                                                                                         |
| [`TTK_SANDBOX_URL`](#coding-sandbox)                 | Conditional³ | none (off)                                                                                                          | Origin of the sandbox service (http or https, no path, credentials, query or fragment).                                                  |
| [`TTK_SANDBOX_TOKEN_FILE`](#coding-sandbox)          | Conditional³ | none                                                                                                                | File holding the shared bearer token (at least 32 characters, no whitespace) the gateway and the sandbox read.                           |
| [`TTK_SANDBOX_BACKEND`](#sandbox-service)            | No           | bwrap                                                                                                               | A bubblewrap cage per command, or one hardened container per workspace through the Engine API.                                           |
| [`TTK_SANDBOX_DOCKER_SOCKET`](#sandbox-service)      | No           | /var/run/docker.sock                                                                                                | The Engine API unix socket, an absolute path.                                                                                            |
| [`TTK_SANDBOX_WORKSPACE_IMAGE`](#sandbox-service)    | No           | tykotech-sandbox-workspace:0.2.0                                                                                    | The image each workspace container runs, named by a tag or a digest.                                                                     |
| [`TTK_SANDBOX_DOCKER_VOLUME`](#sandbox-service)      | No           | ttk-code                                                                                                            | The Docker volume that holds the workspaces.                                                                                             |
| [`TTK_SANDBOX_DOCKER_SOCK_VOLUME`](#sandbox-service) | No           | ttk-sandbox-sock                                                                                                    | The Docker volume that carries the registry proxy socket into workspace containers.                                                      |
| [`TTK_SANDBOX_GIT_HOSTS`](#sandbox-service)          | No           | none (off); Compose: four public forges                                                                             | Exact host names (at most 64) a public sandbox_clone may reach over https.                                                               |
| [`TTK_SANDBOX_GIT_REMOTES_FILE`](#sandbox-service)   | No           | none (off)                                                                                                          | Must be /run/secrets/ttk_git_remotes: credentialed remotes a caller names by id.                                                         |
| [`TTK_AGENT_PEERS_FILE`](#agents)                    | No           | none                                                                                                                | File holding a JSON array of A2A peers.                                                                                                  |
| [`TTK_A2UI_ACTIONS`](#agents)                        | No           | []                                                                                                                  | Inline JSON array of up to 32 operator-defined A2UI button actions, `{ name, tool, arguments?, context? }`.                              |
| [`TTK_AGENT_TASK_TIMEOUT_S`](#agents)                | No           | 600 (10–86400)                                                                                                      | How long a text or delegation task may run, in seconds.                                                                                  |
| [`TTK_AGENT_TASK_RETENTION_S`](#agents)              | No           | 86400 (60–2592000)                                                                                                  | How long finished agent tasks are kept, in seconds.                                                                                      |
| [`TTK_A2A_PUSH_ALLOWED_HOSTS`](#agents)              | No           | empty (push off)                                                                                                    | Hosts (`host` or `host:port`) A2A push webhooks may target over https.                                                                   |
| [`TTK_MODEL_PROVIDERS_FILE`](#agents)                | No           | none (add providers in System › Agents)                                                                             | Seed file of model providers, copied into the database once with its keys sealed (a key needs `TTK_DB_KEY_FILE`).                        |
| [`TTK_BIND`](#compose)                               | No           | 127.0.0.1                                                                                                           | Host address the container port is published on.                                                                                         |
| [`TTK_SANDBOX_DOCKER_GID`](#compose)                 | No           | 0                                                                                                                   | The group that owns the Docker socket on the host, for the docker sandbox overlay.                                                       |
| [`TTK_HEAP_MB`](#compose)                            | No           | 1024                                                                                                                | The gateway's JavaScript heap limit in MiB (DENO_V8_FLAGS --max-old-space-size).                                                         |
| [`TTK_GATEWAY_MEMORY`](#compose)                     | No           | none                                                                                                                | Earlier name of `TTK_MEMORY_LIMIT`, read by Compose only while `TTK_MEMORY_LIMIT` is unset.                                              |
| [`TTK_GATEWAY_HEAP_MB`](#compose)                    | No           | none                                                                                                                | Earlier name of `TTK_HEAP_MB`, read by Compose only while `TTK_HEAP_MB` is unset.                                                        |

1. A non-loopback bind refuses to start without at least one API key or account; any one form (inline, `_FILE`, `_REF`)
   of either satisfies it. A loopback bind without any serves anonymous requests with `TTK_ANON_SCOPES`.
2. Needed to store any secret. With `TTK_DATA_DIR`, a providers file carrying a key, or browser secrets, refuse startup
   without it, and signed links default off.
3. Both or neither: one alone refuses startup.
4. Needed when a `vault:` or `op:` reference (`TTK_API_KEYS_REF`, `TTK_SECRETS_REF`) is used.

## Reachability

Behind a reverse proxy or on a LAN, set `TTK_PUBLIC_URL` to the address clients use; it opens both allowlists to that
host.

| Variable              | Default                                                                                                             | Meaning                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `TTK_HOST`            | 127.0.0.1                                                                                                           | Bind address; a non-loopback bind needs API keys or a user account.                                                       |
| `TTK_PORT`            | 8787 (0–65535)                                                                                                      | Bind port; 0 picks a free port.                                                                                           |
| `TTK_PUBLIC_URL`      | http://127.0.0.1:<port> on loopback, else http://<host>:<port>                                                      | The URL clients use; it seeds the Host and Origin allowlists, and `https:` makes the sign-in cookie `__Host-` and Secure. |
| `TTK_ALLOWED_HOSTS`   | derived from the public URL and the bind                                                                            | Host header allowlist (DNS-rebinding guard); setting it replaces the derived list, and the Origin list follows it.        |
| `TTK_ALLOWED_ORIGINS` | `TTK_ALLOWED_HOSTS` when set, else derived from the public URL (plus loopback names on a loopback or wildcard bind) | Browser Origin allowlist as bare hostnames (a scheme or port refuses startup); setting it replaces that default.          |

## Authentication

A non-loopback bind refuses to start without API keys or an account. The inline, `_FILE` and `_REF` forms of one secret
cannot be combined. A key record is `{ "id", "sha256", "scopes"?, "label"? }`
([Managing access › API keys](../guides/managing-access.md#api-keys)): ids are unique, at most 128 printable characters
and never start with `admin:`; a label is at most 64 printable characters without `<`, `>` or `&`; a record without
`scopes` gets the default grant.

| Variable              | Default                                    | Meaning                                                                                                                          |
| --------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_API_KEYS`        | none                                       | Inline JSON array of hashed key records; prefer the file form.                                                                   |
| `TTK_API_KEYS_FILE`   | none                                       | File holding the hashed key records; watched and reloaded on change.                                                             |
| `TTK_ADMIN_USER`      | none                                       | Inline PBKDF2 account record that seeds the user store; prefer the file form.                                                    |
| `TTK_ADMIN_USER_FILE` | none; secrets/ttk_admin_user.json is tried | File holding the account record that seeds the user store; a changed record replaces that account once.                          |
| `TTK_LOGIN_TTL_S`     | 604800 (60–31536000)                       | Lifetime of sign-in sessions, in seconds.                                                                                        |
| `TTK_ANON_SCOPES`     | the default grant                          | Scopes for credential-less principals (loopback development, stdio); set but empty means none; an unknown scope refuses startup. |
| `TTK_API_KEYS_REF`    | none                                       | Read the key records once at startup from a secret provider (vault: or op: reference).                                           |
| `TTK_SECRETS_REF`     | none                                       | Read the browser secrets once at startup from a secret provider.                                                                 |

## Secret providers

References: `vault:<mount>/<path>#<key>` (Vault KV v2) or `op:<vault-id>/<item-id>#<field>` (1Password Connect). Read
once at startup; never copied into `ttk.db`. Addresses must be `https:` (`http:` only on loopback); redirects are
refused; any failure refuses startup without echoing the value.

| Variable                      | Default | Meaning                                                                       |
| ----------------------------- | ------- | ----------------------------------------------------------------------------- |
| `TTK_VAULT_ADDR`              | none    | Vault address for vault: references.                                          |
| `TTK_VAULT_TOKEN_FILE`        | none    | File holding the Vault token.                                                 |
| `TTK_VAULT_NAMESPACE`         | none    | Vault Enterprise namespace.                                                   |
| `TTK_OP_CONNECT_URL`          | none    | The 1Password Connect server address for op: references.                      |
| `TTK_OP_CONNECT_TOKEN_FILE`   | none    | File holding the Connect token.                                               |
| `TTK_SECRET_PROVIDER_CA_FILE` | none    | PEM file with the certificate authority that signed the provider certificate. |

## Browser

`TTK_BROWSER_ARGS` takes only `--name` or `--name=value` entries and refuses any switch that weakens the sandbox or site
isolation (`--disable-web-security`, `--disable-site-isolation-trials`, the file-access and unpacked-extension switches,
`--disable-features` naming site isolation, `--js-flags` with a V8 sandbox or `--allow-natives-syntax` flag), relocates
the DevTools endpoint or profile, or runs another program. `CHROMIUM_FLAGS` and `CHROMIUM_USER_FLAGS`, which Debian's
`chromium` wrapper would pass to the browser, are blanked for every child process. A proxy switch in `TTK_BROWSER_ARGS`
makes `browser_head` refuse: the server's own requests follow `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY` instead.

`TTK_ALLOWED_DOMAINS_SCOPE=all` judges every request Chromium makes over HTTP(S) and WebSockets, and disables WebRTC.
Every document gets `RTCPeerConnection` and the other RTC interfaces removed before its own script runs, child frames
and `window.open` pop-ups included, and they cannot be restored. Behind that, Chromium launches with
`webrtc.ip_handling_policy` set to `disable_non_proxied_udp`, so WebRTC sends no UDP, and WebRTC over TCP meets the same
resolver rules as every other connection, so it reaches no off-list name or address. With a proxy in `TTK_BROWSER_ARGS`
that TCP goes to the proxy, as WebSockets do, and only the removed interfaces stand in the way. The allowlist is not a
network boundary; for one, use a network that reaches only allowed sites.

| Variable                    | Default              | Meaning                                                                                                                                                                                                                     |
| --------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_ALLOWED_DOMAINS`       | empty (unrestricted) | Navigation allowlist, which `browser_head` follows too: a host matches itself and its subdomains. `browser_head` reaches a loopback or private literal, or a non-default port, only when it is named exactly (`host:port`). |
| `TTK_ALLOWED_DOMAINS_SCOPE` | documents            | What Chromium judges against the allowlist: document requests only, or every request (`all` needs a non-empty allowlist). One of `documents`, `all`.                                                                        |
| `TTK_SESSION_OWNERSHIP`     | owner                | Whether sessions are shared among mcp:invoke holders or bound to their creator. One of `shared`, `owner`.                                                                                                                   |
| `TTK_BROWSER_PATH`          | discovered           | Chromium executable.                                                                                                                                                                                                        |
| `TTK_BROWSER_ARGS`          | none                 | Extra Chromium switches; anything that weakens the sandbox is refused.                                                                                                                                                      |
| `TTK_CHROMIUM_NO_SANDBOX`   | false                | Runs Chromium without its sandbox; the only way to do so, and no shipped image sets it.                                                                                                                                     |
| `TTK_HEADLESS`              | true                 | Run Chromium headless.                                                                                                                                                                                                      |
| `TTK_MAX_SESSIONS`          | 8 (1–128)            | Concurrent browser sessions.                                                                                                                                                                                                |
| `TTK_SESSION_TTL_S`         | 1800 (10–86400)      | Idle seconds before a session is closed; a session with a viewer is never closed for idleness.                                                                                                                              |
| `TTK_MEMORY_LIMIT`          | unset                | The container's memory limit (1536m, 1.5g; at least 64m); the Sessions screen's memory meters measure against it. Under Compose the same value is the container's `mem_limit` (default 1536m).                              |
| `TTK_SECRETS`               | none                 | Inline JSON object of browser secrets; prefer the file form.                                                                                                                                                                |
| `TTK_SECRETS_FILE`          | none                 | File holding the browser secrets a model references by name; with `TTK_DATA_DIR` sealed into ttk.db once, which needs `TTK_DB_KEY_FILE`. Values are never returned.                                                         |

## Storage and recording

Startup refuses a `TTK_DB_KEY_FILE` inside `TTK_DATA_DIR`, and a `TTK_BROWSER_PATH` or `TTK_FFMPEG` inside it.

| Variable             | Default                    | Meaning                                                                                                                         |
| -------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_DATA_DIR`       | none (ephemeral)           | Persistent data directory: profiles, downloads, recordings, the share, users, agent state, ttk.db.                              |
| `TTK_DB_KEY_FILE`    | none (no secret is stored) | File holding the 32-byte key (base64url, base64 or hex; `doctor --new-db-key` writes one) that encrypts every secret in ttk.db. |
| `TTK_FFMPEG`         | none (recording off)       | Path to ffmpeg; recording needs this and TTK_DATA_DIR.                                                                          |
| `TTK_DISK_BUDGET_MB` | 2048 (64–1048576)          | MiB the file share and recordings may hold together; a write past it is refused (413), a recording stops at it.                 |

## Signed links

| Variable                   | Default                                                                                   | Meaning                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `TTK_SIGNED_LINKS`         | true with TTK_SIGNED_LINK_KEY_FILE, or with TTK_DATA_DIR plus TTK_DB_KEY_FILE; else false | Enables browser_file_link and the public links route; `true` without a key refuses startup. |
| `TTK_SIGNED_LINK_TTL_S`    | 3600 (10–3600)                                                                            | Default link life, in seconds.                                                              |
| `TTK_SIGNED_LINK_KEY_FILE` | none (generated and sealed in ttk.db)                                                     | File holding the link-signing key, at least 32 characters.                                  |

## Live view

| Variable           | Default    | Meaning                        |
| ------------------ | ---------- | ------------------------------ |
| `TTK_MAX_VIEWERS`  | 4 (1–64)   | Live-view viewers per session. |
| `TTK_CAST_QUALITY` | 60 (1–100) | Screencast JPEG quality.       |

## MCP Apps

Add the MCP host's sandbox hostname to `TTK_ALLOWED_ORIGINS`, or its embeds cannot connect.

| Variable               | Default                               | Meaning                                                                                                                                                                                         |
| ---------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_MCP_APPS`         | control (off without the embed build) | Serves the ui:// embeds; control lets an embed take control on a click. A mode named on a build without the embeds refuses startup. One of `off`, `watch`, `control`.                           |
| `TTK_MCP_APPS_ORIGINS` | none                                  | Host-sandbox origins (`https://host[:port]`, `http://` only on loopback) a ticket may be bound to, each admitted by TTK_ALLOWED_ORIGINS; empty admits any https one TTK_ALLOWED_ORIGINS admits. |
| `TTK_MCP_APPS_DOMAIN`  | none                                  | Passed to the host as _meta.ui.domain; at most 253 characters, no control characters.                                                                                                           |

## Limits and transport

| Variable                  | Default        | Meaning                                                                                                                                                   |
| ------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_RATE_RPM`            | 120 (1–100000) | Requests per minute per principal; the burst is a third of this.                                                                                          |
| `TTK_MCP_STATEFUL`        | true           | Serve 2025-era clients a stateful session (Mcp-Session-Id, change push).                                                                                  |
| `TTK_MCP_TOOL_GROUPS`     | true           | stdio and stateful sessions list one `use_<group>` tool per group until the model opens it.                                                               |
| `TTK_MAX_BODY_KB`         | 256 (1–65536)  | Largest request body on the other API routes and `/a2a`, in KiB; `/mcp`, sign-in and share uploads have fixed caps ([API](api-endpoints.md#conventions)). |
| `TTK_METRICS`             | false          | Serves Prometheus metrics at GET /metrics to metrics:read or admin.                                                                                       |
| `TTK_CONFIRM_DESTRUCTIVE` | true           | Ask a client that declared form elicitation to confirm the seven destructive tools.                                                                       |
| `TTK_HUMAN_HANDOFF`       | true           | Offers browser_request_human over HTTP, which hands out live-view links the person opens by signing in.                                                   |

## Logging

| Variable         | Default | Meaning                                                                          |
| ---------------- | ------- | -------------------------------------------------------------------------------- |
| `TTK_LOG_LEVEL`  | info    | Log level. One of `debug`, `info`, `warn`, `error`.                              |
| `TTK_LOG_FORMAT` | json    | pretty for human-readable lines; anything else is JSON. One of `json`, `pretty`. |

## Coding sandbox

| Variable                 | Default    | Meaning                                                                                                        |
| ------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------- |
| `TTK_SANDBOX_URL`        | none (off) | Origin of the sandbox service (http or https, no path, credentials, query or fragment).                        |
| `TTK_SANDBOX_TOKEN_FILE` | none       | File holding the shared bearer token (at least 32 characters, no whitespace) the gateway and the sandbox read. |

The gateway needs both or neither: one set alone refuses startup. `docker-compose.yml` sets both, with the token `setup`
writes ([secrets/README.md › Sandbox token](../../secrets/README.md#sandbox-token)).

## Sandbox service

Read by the sandbox service, not the gateway, and only the names its `--allow-env` grants: the image's `CMD` grants
`TTK_SANDBOX_TOKEN_FILE` and the two `TTK_SANDBOX_GIT_*` names, the Docker overlay's command the rest. Any other name
reads as unset.

| Variable                         | Default                          | Meaning                                                                                                                                                                         |
| -------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_SANDBOX_BACKEND`            | bwrap                            | A bubblewrap cage per command, or one hardened container per workspace through the Engine API. One of `bwrap`, `docker`.                                                        |
| `TTK_SANDBOX_DOCKER_SOCKET`      | /var/run/docker.sock             | The Engine API unix socket, an absolute path.                                                                                                                                   |
| `TTK_SANDBOX_WORKSPACE_IMAGE`    | tykotech-sandbox-workspace:0.2.0 | The image each workspace container runs, named by a tag or a digest.                                                                                                            |
| `TTK_SANDBOX_DOCKER_VOLUME`      | ttk-code                         | The Docker volume that holds the workspaces.                                                                                                                                    |
| `TTK_SANDBOX_DOCKER_SOCK_VOLUME` | ttk-sandbox-sock                 | The Docker volume that carries the registry proxy socket into workspace containers; must differ from the code volume.                                                           |
| `TTK_SANDBOX_GIT_HOSTS`          | none (off)                       | Exact host names (at most 64) a public sandbox_clone may reach over https; Compose names GitHub, GitLab, Bitbucket and Codeberg unless `.env` sets it (empty turns clones off). |
| `TTK_SANDBOX_GIT_REMOTES_FILE`   | none (off)                       | Must be /run/secrets/ttk_git_remotes: credentialed remotes a caller names by id.                                                                                                |

## Agents

Model providers file format:
[Coding sandbox and agents › Model providers](../guides/coding-sandbox-and-agents.md#model-providers).

| Variable                     | Default                                 | Meaning                                                                                                                                                  |
| ---------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TTK_AGENT_PEERS_FILE`       | none                                    | File holding a JSON array of A2A peers ([A2A](../guides/coding-sandbox-and-agents.md#a2a)); without it `agent_delegate` is absent.                       |
| `TTK_A2UI_ACTIONS`           | []                                      | Inline JSON array of up to 32 operator-defined A2UI button actions, `{ name, tool, arguments?, context? }`; a tool that cannot run as a task is refused. |
| `TTK_AGENT_TASK_TIMEOUT_S`   | 600 (10–86400)                          | How long a text or delegation task may run, in seconds.                                                                                                  |
| `TTK_AGENT_TASK_RETENTION_S` | 86400 (60–2592000)                      | How long finished agent tasks are kept, in seconds.                                                                                                      |
| `TTK_A2A_PUSH_ALLOWED_HOSTS` | empty (push off)                        | Hosts (`host` or `host:port`) A2A push webhooks may target over https; private, loopback and link-local addresses are refused.                           |
| `TTK_MODEL_PROVIDERS_FILE`   | none (add providers in System › Agents) | Seed file of model providers, copied into the database once with its keys sealed (a key needs `TTK_DB_KEY_FILE`); never written.                         |

## Compose

Compose reads `.env` beside `docker-compose.yml`. `setup` (run by the start scripts) writes it from `.env.example`,
which lists every variable the shipped compose files read: the essentials active (`TTK_BIND`, `TTK_PORT`,
`TTK_PUBLIC_URL`, `TTK_ALLOWED_HOSTS`, `TTK_ALLOWED_DOMAINS`, `TTK_MEMORY_LIMIT`), every other one commented out at its
default. `tests/unit/images_test.ts` keeps the two in step. Compose passes these to the services as they are, an empty
value keeping the server's default; `TTK_SANDBOX_GIT_HOSTS` is the exception, where unset keeps the four public forges
and an empty value turns public clones off. In the container `TTK_HOST` is always `0.0.0.0` (`TTK_BIND` decides what the
host publishes) and `TTK_PORT` is the same port on both sides of the mapping. A variable `.env.example` does not list
goes under `environment:` in a `docker-compose.override.yml`
([Docker reference › Overlays](docker-reference.md#overlays)).

The variables in this table are Compose interpolation only; the server never reads them.

| Variable                 | Default   | Meaning                                                                             |
| ------------------------ | --------- | ----------------------------------------------------------------------------------- |
| `TTK_BIND`               | 127.0.0.1 | Host address the container port is published on; 0.0.0.0 exposes it on the network. |
| `TTK_SANDBOX_DOCKER_GID` | 0         | The group that owns the Docker socket on the host, for the docker sandbox overlay.  |
| `TTK_HEAP_MB`            | 1024      | The gateway's JavaScript heap limit in MiB (DENO_V8_FLAGS --max-old-space-size).    |
| `TTK_GATEWAY_MEMORY`     | none      | Earlier name of `TTK_MEMORY_LIMIT`, read only while `TTK_MEMORY_LIMIT` is unset.    |
| `TTK_GATEWAY_HEAP_MB`    | none      | Earlier name of `TTK_HEAP_MB`, read only while `TTK_HEAP_MB` is unset.              |

## Browser-layer variables

Read by the vendored browser layer only where the process grants them (the test tasks).

| Variable                                         | Default                      | Meaning                                                         |
| ------------------------------------------------ | ---------------------------- | --------------------------------------------------------------- |
| `BUA_BROWSER_PATH`, `BROWSER_USE_BROWSER_PATH`   | —                            | Browser discovery, after `TTK_BROWSER_PATH`.                    |
| `BUA_CDP_TIMEOUT_S`, `BROWSER_USE_CDP_TIMEOUT_S` | `60`                         | Per-request CDP timeout, seconds.                               |
| `BUA_CDP_WIRE_LOG`                               | off                          | `1` or `true` logs one JSON line per CDP frame to stderr.       |
| `TIMEOUT_<EventClassName>`                       | the event's own (30 if none) | Override one event handler's timeout, seconds; `0` disables it. |

## Test-only variables

| Variable                                                                                             | Used by                     | Meaning                                                                             |
| ---------------------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| `BUA_TEST_CHROMIUM`                                                                                  | browser tier                | Chromium for the browser tests; the test tasks set it.                              |
| `BUA_REQUIRE_BROWSER`                                                                                | browser tier                | A missing browser fails instead of skipping.                                        |
| `BUA_TEST_UNSANDBOXED`                                                                               | browser tier                | Set, also runs a launch without Chromium's sandbox.                                 |
| `TTK_UI_EVIDENCE_DIR`                                                                                | browser tier                | Directory the workspaces test saves a screenshot to.                                |
| `TTK_MODEL_CONFIG`, `TTK_MODEL_BASE_URL`, `TTK_MODEL_API_KEY`, `TTK_MODEL_NAME`, `ANTHROPIC_API_KEY` | `scripts/model_endpoint.ts` | Optional real model for the sampling test leg. The server itself never reads these. |
| `TTK_SANDBOX_TEST_DIR`                                                                               | sandbox cage tests          | Temporary directory root.                                                           |

## Example configurations

**Minimal development (a checkout).** Nothing needs setting: `deno task setup` writes `secrets/`, and the `dev`,
`stdio`, `doctor` and `seed` tasks find those files through `--local-defaults`, with state in `./data`. `deno task` does
not read `.env` (that file is Compose's), so export overrides in the shell:

```sh
deno task setup
TTK_LOG_FORMAT=pretty TTK_LOG_LEVEL=debug deno task dev     # PowerShell: $env:TTK_LOG_FORMAT='pretty'; deno task dev
```

**Docker Compose development** (the active lines of `.env`, as `setup` writes it from `.env.example`):

```sh
TTK_BIND=127.0.0.1
TTK_PORT=8787
TTK_PUBLIC_URL=http://127.0.0.1:8787
TTK_ALLOWED_HOSTS=
TTK_ALLOWED_DOMAINS=
TTK_MEMORY_LIMIT=1536m
```

**One server under several names** (this machine, the LAN, a proxied domain). Name them all once: the Origin list
follows the hosts list, so the live view works under each.

```sh
TTK_BIND=0.0.0.0
TTK_PUBLIC_URL=https://mcp.example.com
TTK_ALLOWED_HOSTS=127.0.0.1,localhost,192.168.1.10,mcp.example.com
```

**Production behind a TLS proxy** (`.env`, plus a `docker-compose.override.yml` only for a name `.env.example` does not
list, such as `TTK_METRICS`):

```sh
TTK_BIND=127.0.0.1
TTK_PUBLIC_URL=https://mcp.example.com
TTK_ALLOWED_DOMAINS=example.com,docs.example.com
TTK_MEMORY_LIMIT=4g
TTK_MAX_SESSIONS=12
TTK_SESSION_TTL_S=900
TTK_DISK_BUDGET_MB=8192
```

```yaml
# docker-compose.override.yml
services:
  multi-mcp:
    environment:
      TTK_METRICS: 'true'
```

The whole procedure: [Deploying to production](../guides/deploying-to-production.md).

## Security best practices

- **Secrets are files, never values.** Use the `*_FILE` form (or a `*_REF` to Vault or 1Password); the inline forms
  (`TTK_API_KEYS`, `TTK_ADMIN_USER`, `TTK_SECRETS`) exist for tests and put the value in the process environment. No
  model-provider key is read from the environment at all (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and `TTK_MODEL_API_KEY`
  are ignored and blanked for child processes).
- **Never commit** `.env`, `secrets/*` (except `secrets/README.md` and `.gitkeep`), `data/`, `/key` or an
  `openai_compatible_api` file; `.gitignore` already excludes them.
- **Keep `TTK_DB_KEY_FILE` off the data volume** (start-up refuses a key inside `TTK_DATA_DIR`) and back it up
  separately; there is no key-rotation command, and replacing the key loses every sealed secret.
- **Rotate** API keys by minting a new one (`deno task doctor --new-key <id> --save`) and deleting the old record; the
  key file reloads live and a removed key ends its sign-ins, tasks, streams and links at once. Rotate the sandbox token
  and the admin record as [secrets/README.md](../../secrets/README.md) describes.
- **Do not widen reach casually.** `TTK_HOST`/`TTK_BIND` off loopback, `TTK_ALLOWED_ORIGINS`, `TTK_SIGNED_LINKS`,
  `TTK_MCP_APPS`, `TTK_SANDBOX_BACKEND=docker` and `TTK_CHROMIUM_NO_SANDBOX` each widen what can reach the server or
  what it can reach (the web app's Configuration panel marks them). Set `TTK_ALLOWED_DOMAINS` on networks with internal
  services.

## Troubleshooting

A bad value stops start-up with one line, `error: <VARIABLE>: <problem>`, before anything listens.

| Symptom                                                                                 | Fix                                                                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| TTK_HOST: refusing to bind 0.0.0.0 with no credentials configured                       | Configure an API key or account.                                                           |
| TTK_DB_KEY_FILE: the key does not open this database                                    | Mount the key the database was created with.                                               |
| TTK_DB_KEY_FILE: the database holds encrypted secrets and no key is set                 | Set `TTK_DB_KEY_FILE`.                                                                     |
| TTK_MODEL_PROVIDERS_FILE: provider &lt;id&gt; has a key, and TTK_DB_KEY_FILE is not set | Set `TTK_DB_KEY_FILE`, or remove the key.                                                  |
| TTK_ALLOWED_ORIGINS refuses startup                                                     | Give bare hostnames, without a scheme or port.                                             |
| A setting in `.env` has no effect under Compose                                         | Compose passes on only the names it lists; set others under `environment:` in an override. |
| An edited providers file or browser-secrets file has no effect                          | The database is the source after the first seed: `ttk seed --force`, then restart.         |

**Verify what was loaded.** `deno task doctor` (checkout) or `docker compose run --rm --no-deps multi-mcp ttk doctor`
(image) prints the parsed configuration and its warnings, never a secret, and exits 1 on an error. A running server
reports its effective configuration at `GET /api/v1/system/diagnostics` (`admin`) and in the web app's System ›
Configuration panel, each setting with its running value and whether it was set, defaulted or derived.

**Debug logging.** `TTK_LOG_LEVEL=debug` and, for people, `TTK_LOG_FORMAT=pretty`; `BUA_CDP_WIRE_LOG=1` logs every CDP
frame where the process grants it (the test tasks).
