# Data model

Where Multi-MCP keeps state, what each store holds and its exact shape. The schemas below are taken from the code:
`packages/gateway/src/database.ts` (SQLite schema), `vault.ts` (sealed rows), `users.ts`, `admin_auth.ts`, `logins.ts`,
`origins.ts`, `memory.ts`, `seed.ts`, `model_providers_admin.ts` and `agent_settings.ts`. How data moves between these
stores: [Architectural overview › Data flow](../concepts/architectural-overview.md#data-flow). How secrets are sealed:
[Security model › Data at rest](../concepts/security-model.md#data-at-rest).

## Persistence modes

| `TTK_DATA_DIR` | `TTK_DB_KEY_FILE` | Behaviour                                                                                                                                       |
| -------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| unset          | —                 | Everything is in memory. Writes that need storage answer `409 persistence-required`; `memory_*` tools are withheld.                             |
| set            | unset             | Files and `ttk.db` persist, but the vault is locked: nothing secret can be stored, and a database that already holds sealed rows refuses start. |
| set            | set               | Full persistence; provider keys, browser secrets and the generated link-signing key are sealed in `ttk.db`.                                     |

The image sets `TTK_DATA_DIR=/data` (the `ttk-data` volume under Compose); the checkout's `dev`, `stdio` and `seed`
tasks use `./data` once `deno task setup` has written the database key.

## Directory layout

```
<TTK_DATA_DIR>/                    (/data in the image; the ttk-data volume in Compose)
├── ttk.db (+ -wal, -shm)          SQLite: model providers, sealed secrets, settings, agent memory   (0600)
├── users.json                     accounts: PBKDF2 password hashes, account-key hashes
├── logins.json                    sign-in sessions (token hashes): sign-ins survive restarts
├── origins.json                   per-credential origin lists (narrowing only)
├── agents/tasks.json              agent tasks, their run logs and push webhooks           (0600)
├── agents/surfaces.json           A2UI surfaces                                           (0600)
├── mcp/sessions.json              stateful MCP sessions and their initialize parameters   (0600)
├── profiles/<name>/               named Chromium profiles (cookies survive restarts)
├── storage/<name>.json            saved storage states (shared mode)
├── storage/owners/<digest>/<name>.json   saved storage states per owner (owner mode)
├── sessions/<id>.json             scratch state of an unprofiled session (removed on close)
├── downloads/<id>-<ulid>/         session downloads and printed files (removed on close)
├── recordings/<name>.webm         recordings
├── share/                         the file share
├── skills/<name>/                 SKILL.md plus files
└── prompts/                       prompt templates
```

JSON stores are written to a temporary file and renamed. The share and the recordings together are held to
`TTK_DISK_BUDGET_MB` (2048 MiB by default, `disk_budget.ts`). Profiles, storage states, the share, memory and task files
are **not encrypted**: protect the volume and its backups.

## `ttk.db`

SQLite through Deno's built-in `node:sqlite` (no FFI). Opened with `journal_mode = WAL` (file databases),
`synchronous = NORMAL`, `secure_delete = ON`, `trusted_schema = OFF` and a busy timeout, so `serve` and a local `stdio`
process can open it at once. Every table is `STRICT`. The schema is versioned by `PRAGMA user_version`: migrations are
appended, never edited, and a database newer than the server refuses to open. The current schema is version **1**.

```mermaid
erDiagram
  settings {
    TEXT key PK
    TEXT value
  }
  secrets {
    TEXT name PK
    BLOB nonce
    BLOB sealed
    TEXT key_id
    TEXT updated_at
  }
  model_providers {
    TEXT id PK
    INTEGER position
    TEXT origin "seed | admin"
    TEXT entry "JSON, never a key"
    TEXT key_host
    TEXT updated_at
  }
  memory_collections {
    TEXT owner PK
    TEXT name PK
    TEXT embedder
    INTEGER dims
    TEXT created_at
  }
  memory_items {
    TEXT owner PK
    TEXT collection PK
    TEXT id PK
    TEXT text
    TEXT metadata "JSON"
    BLOB embedding "Float32"
    TEXT updated_at
  }
  memory_collections ||--o{ memory_items : "ON DELETE CASCADE"
  model_providers ||--o| secrets : "model-provider/<id>"
```

| Table                | Columns                                                                           | Holds                                                                                       |
| -------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `settings`           | `key` PK, `value`                                                                 | Seed markers, the default provider, the default memory embedder, the agent settings.        |
| `secrets`            | `name` PK, `nonce`, `sealed`, `key_id`, `updated_at`                              | Provider keys, browser secrets and the generated link-signing key, AES-256-GCM sealed.      |
| `model_providers`    | `id` PK, `position`, `origin` (`seed`/`admin`), `entry`, `key_host`, `updated_at` | Providers in force, in order; no key in the row. `key_host` binds a sealed key to its host. |
| `memory_collections` | (`owner`, `name`) PK, `embedder`, `dims`, `created_at`                            | One row per collection: owner, name, embedder, dimensions.                                  |
| `memory_items`       | (`owner`, `collection`, `id`) PK, `text`, `metadata`, `embedding`, `updated_at`   | Items; cascade-deleted with their collection.                                               |

### Settings keys

| Key                       | Written by                                   | Value                                          |
| ------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `seed.model_providers`    | `seed.ts` (first seed of the providers file) | Seed marker: providers were copied in.         |
| `seed.browser_secrets`    | `seed.ts` (first seed of browser secrets)    | Seed marker: browser secrets were copied in.   |
| `model_providers.default` | `model_providers_admin.ts`                   | The default provider id.                       |
| `memory.embedder`         | `memory.ts`                                  | The embedder new memory collections use.       |
| `agents.settings`         | `agent_settings.ts`                          | Per-agent settings (built-in agent, SlopLord). |

### Sealed rows

| `secrets.name`        | Holds                                                                         |
| --------------------- | ----------------------------------------------------------------------------- |
| `vault/check`         | A known value that proves the configured key opens this database.             |
| `model-provider/<id>` | One provider's API key, bound to its `base_url` host.                         |
| `browser-secrets`     | The browser-typed secrets document.                                           |
| `link-signing-key`    | The generated signed-link key (when `TTK_SIGNED_LINK_KEY_FILE` is not given). |

Each value has a fresh nonce, and its additional data binds the row name and context, so a row copied elsewhere or a key
moved to another host does not decrypt.

### Seeding

`TTK_MODEL_PROVIDERS_FILE` and `TTK_SECRETS(_FILE)` are copied in once, when never seeded and empty, at `serve`, `stdio`
or `seed`. Afterwards the database is the source; a changed file is logged, not applied, until `seed --force`. Nothing
is written back to a source file. `TTK_SECRETS_REF` is never seeded.

### Agent memory

| Rule      | Value                                                                                                            |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| Owner     | The principal (e.g. `api-key:ci-bot`); stdio and loopback development share one owner.                           |
| Limits    | 64 collections per owner, 10 000 items per collection, text ≤16 KiB, metadata ≤4 KiB.                            |
| Embedders | `builtin:lexical-512` (offline, lexical) or `provider:<id>/<model>` (an `openai`-kind provider's `/embeddings`). |
| Search    | Cosine similarity over one collection. A collection keeps the embedder it was created with.                      |

## JSON stores

### `users.json`

Schema version 2 (`USERS_SCHEMA_VERSION`; a version 1 file is upgraded on first start). Seeded once from
`TTK_ADMIN_USER(_FILE)`, the authority afterwards.

```jsonc
{
	"version": 2,
	"seed": "<sha256 fingerprint of the last TTK_ADMIN_USER record applied>", // optional
	"users": [{
		"username": "admin", // 1–64 printable characters
		"salt": "<hex, ≥16 bytes>",
		"hash": "<64 hex: PBKDF2-SHA256>",
		"iterations": 100000, // ≥10 000
		"scopes": ["mcp:invoke", "admin"],
		"disabled": false, // optional
		"created_at": "…",
		"updated_at": "…",
		"keys": [{ // optional, ≤25
			"id": "<[A-Za-z0-9_-]{1,64}>",
			"label": "…", // optional, ≤64
			"prefix": "<display prefix>",
			"sha256": "<64 hex>",
			"scopes": ["mcp:invoke"],
			"created_at": "…"
		}]
	}]
}
```

### `logins.json`

```jsonc
{
	"version": 1,
	"logins": [{
		"hash": "<sha256 of the ttks_ token>",
		"principal": { "kind": "api-key", /* or anonymous-loopback */ "id": "…", "scopes": ["…"], "label": null },
		"backing": "<the credential the sign-in is bound to>",
		"created": 0, // epoch ms
		"expires": 0
	}]
}
```

Scopes are re-derived on every request, so the stored list is not authoritative. One credential holds at most 32
sign-ins, the oldest dropped first.

### `origins.json`

`{ "version": 1, "tokens": { "<credential id>": ["https://…"] } }`: up to 64 origins per credential, which can only
narrow the process-wide list (`PUT /api/v1/live/origins`).

### Agent, surface and MCP session files

`agents/tasks.json` (tasks, run logs, push configurations with webhook tokens sealed by a key derived from
`TTK_DB_KEY_FILE`), `agents/surfaces.json` (A2UI surfaces) and `mcp/sessions.json` (stateful MCP sessions) are written
`0600`. Their record shapes are internal to `packages/agents` and `packages/gateway` and are not a stable contract; the
run-log entry shape is documented in [API endpoints › Agents and A2A](api-endpoints.md#agents-and-a2a).

## Read-only inputs

Files the server reads and never writes:

| Variable                                                                           | Content                                                                                                                     |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `TTK_API_KEYS_FILE`                                                                | `[{ "id", "sha256", "scopes"?, "label"? }]`; watched, edits apply live.                                                     |
| `TTK_ADMIN_USER_FILE`                                                              | One `users.json` user record without timestamps or keys (the seed).                                                         |
| `TTK_DB_KEY_FILE`                                                                  | 32 bytes, base64url, base64 or hex. Never inside `TTK_DATA_DIR`.                                                            |
| `TTK_MODEL_PROVIDERS_FILE`                                                         | `{ "version": 1, "default"?, "providers": [...] }` seed ([format](../guides/coding-sandbox-and-agents.md#model-providers)). |
| `TTK_SECRETS_FILE`                                                                 | Browser secrets seed ([format](../../secrets/README.md#browser-typed-secrets)).                                             |
| `TTK_SANDBOX_TOKEN_FILE`                                                           | The gateway ↔ sandbox bearer (≥32 characters).                                                                              |
| `TTK_AGENT_PEERS_FILE`                                                             | `[{ "id", "url", "token_file" }]` A2A peers.                                                                                |
| `TTK_SIGNED_LINK_KEY_FILE`                                                         | Link-signing key, ≥32 characters.                                                                                           |
| `TTK_VAULT_TOKEN_FILE`, `TTK_OP_CONNECT_TOKEN_FILE`, `TTK_SECRET_PROVIDER_CA_FILE` | Secret-provider credentials and CA.                                                                                         |

Every file and its format: [secrets/README.md](../../secrets/README.md).

## In memory only

Browser sessions (a restart or redeploy closes every one; profiles and saved storage states are what persists); per
session, the event ring (512 records), the network log (500 requests) and the audit ledger (200 entries); live-view
tickets, rate-limit counters and A2UI button actions. All start empty.

## Sandbox storage

The sandbox service's own volume (`ttk-code` at `/work`) holds one git checkout per workspace, a private home (package
caches) and `/tmp` per workspace, and an owner record with the SHA-256 of the owner. Workspaces survive restarts; shells
do not. Budgets: 1.5 GiB per workspace, 6 GiB per owner, 1 GiB free space kept.
