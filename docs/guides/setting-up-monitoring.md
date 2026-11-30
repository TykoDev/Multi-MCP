# Setting up monitoring

How to watch a running deployment: health checks, diagnostics, Prometheus metrics, logs and the alerts worth setting.
The server exports no OpenTelemetry; `/metrics` and the logs are its only telemetry.

**Health.** `GET /healthz` (`{"status":"ok","version":"0.2.0","sessions":3}`) is public, not rate-limited and answers
while draining; the image probes it every 30 s. The sandbox has its own health check.

**Diagnostics.** `GET /api/v1/system/diagnostics` (`admin`) returns uptime, memory, sessions and the effective
configuration; System › Overview shows the capabilities. `ttk doctor` prints the database summary (providers, sealed
secrets, memory items, whether the key is set). An MCP client can call `browser_health`: session counts, unresponsive
browsers (each probed with a 2 s timeout) and the capability block. Alert when:

| Diagnostics `config` field   | Alert when                                 |
| ---------------------------- | ------------------------------------------ |
| `chromiumSandboxed`          | `false`                                    |
| `hasAdminUser`               | `false` (no enabled account holds `admin`) |
| `userStore`, `loginStore`    | `unreadable`                               |
| `sandboxEnabled`             | `false` where the sandbox is deployed      |
| `modelProviders[].reachable` | `false`                                    |

**Prometheus.** With `TTK_METRICS=true`, `GET /metrics` serves Prometheus text to `metrics:read` or `admin`
(`deno task doctor --new-key prometheus --scopes metrics:read`). No credential, URL, session id or argument becomes a
label. `/metrics` and the logs are the server's only telemetry: it exports no OpenTelemetry.

```yaml
scrape_configs:
  - job_name: multi-mcp
    scheme: https
    authorization: { type: Bearer, credentials_file: /etc/prometheus/ttk_key }
    static_configs: [{ targets: ['mcp.example.com:443'] }]
```

| Family                     | Type    | Labels                                              |
| -------------------------- | ------- | --------------------------------------------------- |
| `ttk_http_requests_total`  | counter | `route`, `status`                                   |
| `ttk_tool_calls_total`     | counter | `tool`, `outcome` (`ok`, `error`, `input_required`) |
| `ttk_sessions`             | gauge   | `state` (`active`, `idle`, `human_control`)         |
| `ttk_viewers`              | gauge   | —                                                   |
| `ttk_rate_limited_total`   | counter | —                                                   |
| `ttk_login_failures_total` | counter | —                                                   |
| `ttk_process_*_bytes`      | gauge   | resident, heap total, heap used, external           |

**Logs.** One JSON object per line (`TTK_LOG_FORMAT=pretty` for people; `TTK_LOG_LEVEL` `debug`…`error`); correlate with
`x-request-id`. Secrets, passwords and tokens are never logged.

```sh
docker compose logs -f multi-mcp | jq 'select(.level == "warn" or .level == "error")'
```

Worth alerting on: start-up lines `error: …` (exit 1, restart loop), `auth.login_failed`, `auth.login_throttled`,
`auth.csrf_failed`, `auth.credential_refused` (a malformed or conflicting `X-API-Key`), `rate limit exceeded for …`,
`… is not reachable; its tools are withheld`, `no enabled account holds the admin scope…`,
`TTK_CHROMIUM_NO_SANDBOX is set…`, and any `level: "error"`.

| Signal                | Source                                 | Alert                    |
| --------------------- | -------------------------------------- | ------------------------ |
| Liveness              | `/healthz`, container health           | Unhealthy for 2 minutes  |
| Restart loop          | Container restarts                     | Any                      |
| Session pressure      | `sessions.total` vs `TTK_MAX_SESSIONS` | Above 80% for 10 minutes |
| Memory                | `memory.rss`, container stats          | Near the container limit |
| Failed sign-ins       | `rate(ttk_login_failures_total[5m])`   | A spike                  |
| Unresponsive browsers | `browser_health`                       | Above 0 for 5 minutes    |
| Optional services     | `… is not reachable` log lines         | Any                      |
