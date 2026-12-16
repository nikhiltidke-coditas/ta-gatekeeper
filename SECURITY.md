# Security policy

GateKeeper handles personal data about interview candidates, so we take reports seriously and
ask that you disclose privately.

## Supported versions

| Version | Supported |
|---|---|
| `main` and the latest release tag | Yes |
| Older release tags | No, upgrade to the latest release |

Security fixes land on `main` and ship in the next release image.

## Reporting a vulnerability

**Do not open a public issue, pull request or discussion for a vulnerability.**

1. Open a private report: **Security > Advisories > Report a vulnerability**
   (<https://github.com/nikhiltidke-coditas/ta-gatekeeper/security/advisories/new>).
2. Include the affected endpoint or page, steps to reproduce, the impact, and the version
   (`GET /api/health`, image tag or commit SHA).
3. Use the demo users and test ID numbers from the README. Never include real candidate data
   (ID numbers, photos, phone numbers, emails) in a report.

If you cannot use GitHub advisories, contact the repository owner (@nikhiltidke-coditas) and ask
for a private channel; do not send details in the first message.

## Response targets

| Step | Target |
|---|---|
| Acknowledge the report | 2 business days |
| Triage and severity (CVSS) | 5 business days |
| Fix released: critical | 7 days |
| Fix released: high | 30 days |
| Fix released: medium / low | next planned release |

We credit reporters in the advisory unless you ask us not to. Please give us a reasonable chance to
fix the issue before any public disclosure.

## Data GateKeeper handles

| Data | How it is protected |
|---|---|
| Candidate face photo and ID-card photo | Stored as files in the server data directory (`DATA_DIR/uploads`), random filenames, never served statically; only returned by authenticated `GET /api/visits/:id/photo` and `/id-photo` |
| Government ID number | Validated in memory, then only the masked last 4 digits (`XXXXXXXX1234`) are stored, returned or exported; the full number is never logged |
| Candidate contact details, interview schedule, visit times | SQLite database in `DATA_DIR`; access by role (`security`, `ta`, `admin`) |
| Staff accounts | bcrypt password hashes; JWT sessions with an expiry |
| Audit trail | Every mutation is written to `audit_log` (admin-only) |

Out of scope: the demo credentials (`password123`) and test ID numbers documented in the README
are public on purpose and only exist when demo seeding is enabled (`SEED_DEMO`, off by default in
production).

## Security checks in CI

Every pull request and push to `main` runs these (`.github/workflows/security.yml`, plus a weekly
scheduled run). Results appear under **Security > Code scanning**.

| Check | What it looks for | Fails the build on |
|---|---|---|
| CodeQL (`security-extended`) | Injection, XSS, path traversal and other code flaws in JS | code scanning alerts (via branch protection) |
| Semgrep | Community rules (`p/javascript`, `p/nodejsscan`, `p/secrets`) and project rules in `.semgrep.yml`: SQL built from request input, logging full ID numbers, static serving of uploads, JWTs without expiry | ERROR-severity findings |
| Gitleaks | Secrets and full Aadhaar numbers in the code and git history (`.gitleaks.toml`) | any finding |
| npm audit | Known vulnerabilities in production dependencies of `server/` and `client/` | high or critical |
| Dependency review | New dependencies in a PR: vulnerabilities and licences | high+ vulnerabilities, GPL-3.0 / AGPL-3.0 |
| Trivy | Repo filesystem (vulnerabilities, secrets, Dockerfile and Terraform misconfig) and both container images | fixable critical or high |

Dependabot (`.github/dependabot.yml`) opens weekly update PRs for npm, GitHub Actions, Docker base
images and Terraform providers. Pull requests also get an automated Claude review focused on
privacy, role guards and contract drift (`.github/workflows/claude-review.yml`).
