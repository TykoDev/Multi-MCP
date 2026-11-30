# Contributing to Multi-MCP

Thank you for considering a contribution. Multi-MCP gives AI assistants a real, sandboxed browser and gives people a
live view of it; every bug report, documentation fix, test and well-scoped feature makes it safer and more useful for
everyone who runs it. You do not need to know the whole codebase to help — this page gets you from a fresh clone to a
reviewed pull request. Everyone taking part follows the [Code of Conduct](CONDUCT.md).

## How you can contribute

- **Report a bug** with the [bug report template](.github/ISSUE_TEMPLATE/bug_report.md); include `deno task doctor`
  output (it never prints secrets) and the exact error text.
- **Suggest a feature** with the [feature request template](.github/ISSUE_TEMPLATE/feature_request.md); describe the use
  case and check its ground rules.
- **Write code**: fix a reported bug, add a test, or build an agreed feature.
- **Improve the documentation** under [docs/](docs/index.md): unclear steps, missing examples, out-of-date facts.
- **Report a vulnerability** privately, never in an issue: [SECURITY.md](SECURITY.md).

Open an issue before starting anything beyond a small fix, so the design can be agreed first.

## Development setup

You need [Deno](https://deno.com) 2.9.x, Git and a Chromium-family browser (Chrome, Chromium, Edge or Brave); Docker
only for the container, sandbox and Compose test tiers. Full detail:
[Local development](docs/getting-started/03-local-development.md).

1. **Clone the repository.**

   ```sh
   git clone https://github.com/TykoDev/Multi-MCP.git
   cd Multi-MCP
   ```

2. **Install all dependencies** from the frozen lockfile (no `npm install`: Deno resolves the npm and JSR packages):

   ```sh
   deno install --frozen
   ```

3. **Set up secrets and environment.** `setup` writes every file in `secrets/` (git-ignored) and `.env` from
   `.env.example`, and prints an admin password and API key once:

   ```sh
   deno task setup
   ```

   `.env` holds only the Compose settings (the essentials active, every other one commented out at its default); the
   `dev` task does not read it and finds `setup`'s files by itself. Every variable:
   [Environment variables](docs/reference/environment-variables.md).

4. **Build the project** (the web app bundle the gateway serves; the container images if you need them):

   ```sh
   deno task build:web
   docker compose build      # optional: both images
   ```

5. **Run the test suite** — the pre-commit gate (format, lint, types, task gate, lockfile gate, unit tests):

   ```sh
   deno task ok
   ```

   Higher tiers (browser, stdio, container, sandbox, Compose) and when you need them:
   [Running tests](docs/guides/run-tests.md).

6. **Run it** at <http://127.0.0.1:8787> with file watching:

   ```sh
   deno task dev
   ```

## Submission guidelines

### Branching

Branch from the default branch (`main`): `feature/<short-name>` for features, `bugfix/<short-name>` for fixes. Keep one
topic per branch.

### Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `feat: …`, `fix: …`, `docs: …`, `refactor: …`, `test: …`,
`build: …`, `ci: …`, `chore: …`; add `!` or a `BREAKING CHANGE:` footer for a breaking change.

### Pull requests

1. Keep `deno task ok` and the affected tiers green; add tests at the lowest tier that proves the change.
2. Update `docs/` in the same change when behaviour, a tool, a route or a `TTK_*` variable changes, and add an entry
   under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
3. Open the pull request against `main` (unless the maintainer asks for another base), fill in the
   [pull request template](.github/PULL_REQUEST_TEMPLATE.md) — its checklist and security-considerations section — and
   link the issue (`Closes #123`).
4. [CODEOWNERS](.github/CODEOWNERS) requests review automatically.

Adding a dependency needs explicit approval from the maintainer.

### Coding standards

| Standard                                                                                       | Enforced by                                 |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Tabs, single quotes, 120 columns                                                               | `deno task fmt` / `fmt:check` (`deno.json`) |
| Recommended lint rules plus `no-external-import`, `no-sync-fn-in-async-fn`, `no-throw-literal` | `deno task lint`                            |
| `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`; every function typed               | `deno task check`                           |
| Exact Deno permissions in every task, `--deny-ffi` first                                       | `deno task gate:tasks`                      |
| Packages expose only `mod.ts`; layers point downward; tool failures are results                | review ([AGENTS.md](AGENTS.md))             |

The project's non-negotiables (security, secrets, egress, least privilege, architecture, wire stability) are in
[AGENTS.md](AGENTS.md); the planning and review process is in
[Development planning](docs/guides/development-planning.md).

## License

Contributions are licensed under the [MIT License](LICENSE).
