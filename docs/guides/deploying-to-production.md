# Deploying to production

How to run Multi-MCP for real users. Container details: [Docker reference](../reference/docker-reference.md); the threat
model: [Security model](../concepts/security-model.md); every setting:
[Environment variables](../reference/environment-variables.md).

The shape: one gateway container plus the coding sandbox (not published) behind a TLS-terminating reverse proxy, from
the one `docker-compose.yml`. Credentials and the database key come from files; state lives in the `ttk-data` volume.

```mermaid
flowchart LR
  U[Clients and browsers] -- https --> P[Reverse proxy<br/>TLS, WebSockets, no SSE buffering]
  P -- "http 127.0.0.1:8787" --> G[multi-mcp]
  G --- S[sandbox]
  G --- D[(ttk-data)]
  K[secrets/ttk_db_key<br/>backed up separately] -.-> G
```

1. **Secrets.** Run the start script (or `deno task setup`). For production, give each client its own key with minimal
   scopes and narrow or remove `client`. API keys and browser secrets can come from Vault or 1Password instead
   (`TTK_API_KEYS_REF`, `TTK_SECRETS_REF`).
2. **Configure** `.env` beside `docker-compose.yml`:

   ```sh
   TTK_BIND=127.0.0.1                        # the proxy connects here
   TTK_PUBLIC_URL=https://mcp.example.com    # what clients and browsers use
   ```

   `TTK_PUBLIC_URL` opens the Host and Origin allowlists; with `https` the sign-in cookie becomes `__Host-` and
   `Secure`, so serve the web app only there. If clients also reach the server under other names (a LAN address, the
   loopback names on the host), list every one in `TTK_ALLOWED_HOSTS`; the Origin list follows it. Every setting below
   but `TTK_METRICS` is in `.env`, commented out at its default
   ([Compose](../reference/environment-variables.md#compose)); one `.env` does not list goes under the gateway's
   `environment:` in a `docker-compose.override.yml` ([yours](../reference/docker-reference.md#overlays)):

   | Setting                                                 | Default     | Set it to                                                       |
   | ------------------------------------------------------- | ----------- | --------------------------------------------------------------- |
   | `TTK_ALLOWED_DOMAINS`                                   | any site    | The sites the browser may reach (also bounds `browser_head`).   |
   | `TTK_MAX_SESSIONS`, `TTK_SESSION_TTL_S`                 | `8`, `1800` | What the host can hold; each Chromium needs a few hundred MB.   |
   | `TTK_SESSION_OWNERSHIP`                                 | `owner`     | `shared` to let every `mcp:invoke` holder reach every session.  |
   | `TTK_METRICS`                                           | off         | `true` serves `/metrics` to a `metrics:read` key.               |
   | `TTK_DISK_BUDGET_MB`                                    | `2048`      | What the file share and recordings may hold together.           |
   | `TTK_HUMAN_HANDOFF`, `TTK_SIGNED_LINKS`, `TTK_MCP_APPS` | on          | `false` / `off` to withhold handoff, no-bearer links, MCP Apps. |

3. **Start** with `docker compose up -d --build`; `docker compose ps` shows both services healthy and
   `curl -s http://127.0.0.1:8787/healthz` answers. Keep the container settings Chromium's sandbox needs
   (`shm_size: 1gb`, the `seccomp-chromium.json` profile, **no** `no-new-privileges`); never set
   `TTK_CHROMIUM_NO_SANDBOX`.
4. **Put TLS in front.** The proxy must pass `Host` unchanged, upgrade WebSockets on `/live/`, not buffer server-sent
   events, and accept 64 MiB bodies on `/api/v1/share/file` if you use the file share.

```
# Caddy
mcp.example.com {
	reverse_proxy 127.0.0.1:8787 {
		flush_interval -1
	}
}
```

```nginx
# nginx
location / {
	proxy_pass http://127.0.0.1:8787;
	proxy_http_version 1.1;
	proxy_set_header Host $host;
	proxy_set_header Upgrade $http_upgrade;
	proxy_set_header Connection $connection_upgrade;
	proxy_buffering off;
	proxy_read_timeout 1h;
	client_max_body_size 64m;
}
```

## Scope back egress

The image grants the server unscoped outbound network; the code that dials bounds it
([security](../concepts/security-model.md#process-permissions)). To remove general egress, restate the `CMD` in
`docker-compose.override.yml` (with another `TTK_PORT`, name that port in place of `8787`):

```yaml
services:
  multi-mcp:
    command:
      - deno
      - run
      - --cached-only
      - --deny-ffi
      - --allow-net=0.0.0.0:8787,127.0.0.1,sandbox:8080
      - --allow-run=/usr/bin/chromium,/usr/bin/ffmpeg
      - --allow-read=/app,/data,/tmp,/home/deno,/run/secrets
      - --allow-write=/data,/tmp,/home/deno
      - --allow-env=TTK_*,DENO_DIR,DENO_NO_PROMPT,HOME,TMPDIR,PATH
      - packages/cli/mod.ts
      - serve
```

`browser_head` is then withheld, and each model provider, secret provider, A2A peer or push host needs its `host:port`
added.

## Back up and update

Back up two things, stored **separately**: the `ttk-data` volume and `secrets/ttk_db_key`. Without the key no stored
secret can be restored; with both in one place the encryption protects nothing.

```sh
docker compose stop multi-mcp
docker run --rm -v <project>_ttk-data:/data:ro -v "$PWD":/backup debian:stable-slim tar czf /backup/ttk-data.tgz -C /data .
docker compose start multi-mcp
```

To update: `git pull`, then the start script (it rebuilds, creates only what is missing, repairs modes and restarts).
Shutdown drains: new work gets `503`, and running agent tasks come back failed ("interrupted by restart").

## Start-up refusals

A bad setting stops start-up with one line, `error: <VARIABLE>: <problem>`, before anything listens:

| Line                                                                                  | Fix                                                                        |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `TTK_HOST: refusing to bind 0.0.0.0 with no credentials configured`                   | Configure an API key or account.                                           |
| `TTK_DB_KEY_FILE: the key does not open this database`                                | Mount the key the database was created with.                               |
| `TTK_DB_KEY_FILE: the database holds encrypted secrets and no key is set`             | Set `TTK_DB_KEY_FILE`.                                                     |
| `TTK_MODEL_PROVIDERS_FILE: provider <id> has a key, and TTK_DB_KEY_FILE is not set …` | Set `TTK_DB_KEY_FILE`, or remove the key.                                  |
| `TTK_SECRETS: browser secrets are configured, and TTK_DB_KEY_FILE is not set …`       | Set `TTK_DB_KEY_FILE`.                                                     |
| `database (<path>): …`                                                                | `TTK_DATA_DIR` not writable by the process, or not this server's database. |

## Checklist

- [ ] The start script (or `deno task setup`) has run since the last pull: `secrets/` is `0700`, its files `0644`.
- [ ] `secrets/ttk_db_key` is backed up apart from `/data`.
- [ ] Every client key has explicit, minimal scopes; only administrators hold `admin`.
- [ ] `TTK_PUBLIC_URL` is the HTTPS URL clients use.
- [ ] `TTK_ALLOWED_DOMAINS` is set on networks with internal services.
- [ ] The proxy passes WebSockets and does not buffer SSE.
- [ ] Health is monitored ([Setting up monitoring](setting-up-monitoring.md)).
