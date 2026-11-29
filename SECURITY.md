# Security Policy

Multi-MCP loads untrusted web pages in a sandboxed browser, runs code in isolated workspaces and exposes both to network
clients, so security is a design constraint rather than a feature: every boundary has a named guard, secrets are files
that never enter the process environment, stored secrets are sealed with AES-256-GCM, and a bad setting refuses start-up
instead of running weakened. What guards each boundary, and where each guard ends:
[docs/concepts/security-model.md](docs/concepts/security-model.md).

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.2.x   | ✅        |
| < 0.2.0 | ❌        |

Fixes land on the latest release line.

## Reporting a vulnerability

**Do not report vulnerabilities through public issues, pull requests or discussions.** Report privately:

- **Email:** stoffe@tykotech.eu, subject starting with `[SECURITY]`.
- **GitHub:** the repository's **Security › Report a vulnerability** (a private security advisory).

Include:

- a description of the vulnerability and its impact (what an attacker gains, and from which position: network client,
  malicious page, model, workspace code, local user);
- the affected version or commit and the run mode (Compose, image, local Deno, stdio);
- the relevant configuration (`deno task doctor` or `ttk doctor` output is safe to share: it never prints secrets);
- step-by-step reproduction and any proof of concept.

Do not include live credentials, API keys, passwords or secret values.

## Disclosure process

1. **Acknowledgement** of your report within a few business days.
2. **Assessment** of severity and affected versions; you are kept informed and told the target date for a fix once the
   assessment is done (it depends on severity and complexity).
3. **Fix** — a tested fix and a patched release, noted under `Security` in [CHANGELOG.md](CHANGELOG.md), with the action
   operators must take.
4. **Public disclosure**, coordinated with you once a fix is available, crediting reporters who wish to be credited.

## Dependency security

The dependency set is small and pinned: the imports in `deno.json` resolved by the frozen `deno.lock`
(`deno task gate:lock` fails on drift), and base images pinned by digest (`tests/unit/images_test.ts` enforces it). The
complete component inventory, licenses and the vulnerability-scanning process are in the Software Bill of Materials:
[docs/reference/sbom.md](docs/reference/sbom.md) (machine-readable:
[docs/reference/sbom/sbom.cyclonedx.json](docs/reference/sbom/sbom.cyclonedx.json)).

- **Code dependencies:** `deno task audit` (`deno audit`) checks the npm and JSR packages against known advisories.
- **Images:** scan the built images for the Chromium, ffmpeg and Debian packages, for example
  `trivy image tykotech-mcp:0.2.0` and `trivy image tykotech-sandbox:0.2.0`.
- **CI:** `.github/workflows/ci.yml` includes a `deno audit` job, but CI is currently paused and runs only when started
  by hand (`workflow_dispatch`); until it runs on every change, run `deno task audit` before each release.
