# Managing access

How to give people and programs exactly the access they need: credentials, the 14 scopes, API keys, accounts, the Host
and Origin allowlists, and browser-typed secrets. Why access works this way:
[Security model › Authentication and authorization](../concepts/security-model.md#authentication-and-authorization).

| Prefix  | Credential      | Source                                                                               |
| ------- | --------------- | ------------------------------------------------------------------------------------ |
| `ttk_`  | API key         | `deno task setup`, `doctor --new-key`, or an account's key (Users screen).           |
| `ttks_` | Sign-in session | `POST /api/v1/auth/login` with a password or an API key (the web app uses a cookie). |

Clients send either as `Authorization: Bearer <token>`; an API key may also go in `X-API-Key: <key>`, with the same
effect ([connecting clients](connecting-clients.md#http)).

With no credential configured, a loopback bind serves anonymous requests with `TTK_ANON_SCOPES` (and warns). Any other
bind refuses to start without an API key or an account.

## Scopes

| Scope             | Default | Allows                                                                                                           |
| ----------------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `mcp:invoke`      | yes     | MCP tools and resources; session events and file downloads.                                                      |
| `view:watch`      | yes     | Watch live sessions; recordings; the MCP Apps live view.                                                         |
| `view:control`    | yes     | Take over live sessions; `browser_request_human`.                                                                |
| `files:read`      | yes     | Read the file share, skills, prompts and memory.                                                                 |
| `files:write`     | no      | Change the file share, skills, prompts and memory; `browser_save_to_share`.                                      |
| `admin`           | no      | Sessions, accounts, origins, diagnostics, providers, agent and memory settings, `/metrics`, `browser_close_all`. |
| `metrics:read`    | no      | `GET /metrics` only.                                                                                             |
| `network:read`    | no      | Full URLs (and URLs inside headers) in the request log and HAR export; response bodies.                          |
| `evaluate`        | no      | `browser_evaluate`.                                                                                              |
| `task`            | no      | `browser_run_task`.                                                                                              |
| `sandbox:execute` | no      | Coding workspaces.                                                                                               |
| `agent:invoke`    | no      | A2A, agent tasks and `agent_*` tools; reading A2UI surfaces.                                                     |
| `a2ui:publish`    | no      | Publishing A2UI surfaces.                                                                                        |
| `model:invoke`    | no      | Running text tasks on a model provider. Never implied, not even by `admin`.                                      |

A credential that names no scopes gets the four defaults. Tools outside a credential's scopes are hidden and listed in
`tools_withheld`.

## API keys

`deno task doctor --new-key <id> --scopes <list> --save` prints the raw key once and adds its record to
`secrets/ttk_api_keys.json` (a record with the same id is replaced); without `--save` it prints the record
(`{ "id", "sha256", "scopes", "label"? }`) for you to add. The file is watched: an edit applies within a second, and a
removed key stops at once together with its sign-ins, tasks, streams and signed links. Under Compose the file is a bind
mount, so edit it in place (`--save` does); a replaced file reaches the container only when it is recreated
(`docker compose up -d --force-recreate multi-mcp`). `doctor --new-key-set <prefix>` mints one single-scope key per
scope.

## Accounts

`setup` creates the first administrator (`secrets/ttk_admin_user.json`: every scope), copied into `users.json` on first
start. Afterwards manage accounts on the **Users** screen or `/api/v1/users`. To recover a lost admin password,
regenerate the record with the stack down (`deno task setup --only admin --force`, or without Deno delete the file and
run the start script) and start it: a changed record replaces that account's password and scopes once
([secrets/README.md](../../secrets/README.md#administrator-account)).

- Passwords: 8–256 characters. Sign-ins last `TTK_LOGIN_TTL_S` (7 days) and survive restarts (`logins.json`); one
  credential holds at most 32, the oldest dropped first; scope changes apply on the next request.
- An account key holds any of its account's scopes and never one the account lacks; ≤25 keys per account.
- The last enabled `admin` cannot be disabled, deleted or stripped of `admin`; nobody can disable or delete their own
  account or remove their own `admin`.
- Failed sign-ins back off per source (5 free) and per username (10 free); there is no lockout.
- Sign-ins, agent tasks and streams are bound to the credential that opened them and end as soon as the key is revoked,
  the account disabled or the user signs out.

If no enabled account holds `admin`, the server warns at start-up. To recover, stop the gateway
(`docker compose stop multi-mcp`), set the account's scopes offline (`--grant` replaces them), then start it again:

```sh
# Compose: on the data volume
docker compose run --rm --no-deps multi-mcp \
  ttk doctor --grant admin --scopes mcp:invoke,view:watch,view:control,files:read,admin
# A checkout: on ./data
deno run --deny-ffi --allow-read=.,data --allow-write=data --allow-env=TTK_* \
  packages/cli/mod.ts doctor --grant admin --scopes mcp:invoke,view:watch,view:control,files:read,admin --data-dir data
```

## Hosts and origins

| Header   | Allowed by            | Default                                                                                            | Otherwise              |
| -------- | --------------------- | -------------------------------------------------------------------------------------------------- | ---------------------- |
| `Host`   | `TTK_ALLOWED_HOSTS`   | `TTK_PUBLIC_URL`'s host, plus loopback names on a loopback or wildcard bind, else the bind address | `400 host-forbidden`   |
| `Origin` | `TTK_ALLOWED_ORIGINS` | `TTK_PUBLIC_URL`'s host, plus loopback names on a loopback bind                                    | `403 origin-forbidden` |

Both hold bare hostnames; setting one replaces its derived list.

## Browser secrets

Values the browser types without the model seeing them, named with the domains each may be typed on, in
`secrets/ttk_secrets.json` (`setup` writes `{}`; the format, sealing into `ttk.db` and re-seeding after an edit:
[secrets/README.md](../../secrets/README.md#browser-typed-secrets)). A model uses one as `<secret>github_pw</secret>` in
`browser_type` / `browser_fill`, or with `browser_fill_secret` (stricter: declared domains, fresh `state_token`,
same-origin frames, audited). Values never appear in results, logs or errors.
