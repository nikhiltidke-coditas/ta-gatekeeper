# 002 — Production readiness: Design

**Status:** in-progress · **Spec:** 002 · **Updated:** 2026-12-16
**Requirements:** [requirements.md](requirements.md)

## 1. Overview
Four streams that touch disjoint files, so they run in parallel:

| Stream | Owner | Files | FR |
|---|---|---|---|
| Server hardening | `backend-developer` | `server/` | FR-23 … FR-27, AC-31.4 |
| Infrastructure | `lead` (infra) | `infra/`, `.dockerignore` | FR-28, AC-31.2, AC-31.5 |
| CI/CD and scanning | `lead` (CI) | `.github/workflows/` | FR-29, FR-30, AC-31.1 |
| Claude skills | `lead` (tooling) | `.claude/skills/` | FR-32 |
| Design docs and SDD workflow | `architect` | `docs/SDD.md`, `specs/`, `.claude/commands/{spec,plan,implement,status}.md`, `.claude/agents/architect.md` | FR-33 |

The application's behaviour for users does not change; the API contract only gains documented configuration, a `version` field on health, and a 429 response on login.

## 2. Contract changes (`docs/SPEC.md`)

```diff
+## Runtime configuration
+The server reads these environment variables (`server/src/config.js`). With none set it runs in dev mode.
+| Var | Default | Behaviour |
+| `PORT` | `4000` | HTTP port |
+| `NODE_ENV` | unset | `production` enables strict mode |
+| `JWT_SECRET` | dev secret (warning) | Required in production, ≥ 32 chars, else exit |
+| `CORS_ORIGIN` | dev: `http://localhost:5173`; production: CORS disabled | Comma-separated origins |
+| `TRUST_PROXY` | off | `1`/`true`: trust one reverse proxy hop for the client IP |
+| `DATA_DIR` | `server/data` | DB file and `uploads/` |
+| `SEED_DEMO` | `true` dev / `false` production | false: no demo data; bootstrap admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD` on an empty DB |
+| `LOGIN_RATE_LIMIT` | `10` | Failed logins per (IP + email) per 15 min, then 429 + `Retry-After` |
+
+`GET /api/health` (public) → `{ok:true, version}`.
+Schema changes ship as forward-only SQL migrations in `server/src/migrations/`.
```

Endpoint changes:
| Endpoint | Change |
|---|---|
| `POST /api/auth/login` | New response **429** `{error}` with `Retry-After` (FR-24) |
| `GET /api/health` | Adds `version` (package version) (AC-31.4) |
| `GET /api/visits/:id/photo`, `/id-photo` | `Cache-Control: no-store` instead of `private, max-age=3600` (AC-25.2) |
| all | Security headers (AC-25.1); CORS restricted (AC-25.3) |

## 3. Data model and migration
- New table `schema_migrations(version INTEGER PK, name TEXT, applied_at TEXT)`, created by the runner itself.
- `server/src/migrations/001-initial-schema.sql` is the MVP schema written with `IF NOT EXISTS`, so an MVP database is adopted as version 1 without changes (AC-26.4).
- Runner `server/src/migrate.js`: lists `NNN-description.sql`, rejects bad names and duplicate numbers, applies pending files in order, one transaction each, records them; called from `db.js` on start and runnable as `npm run migrate`.
- Seeding stays in code (`db.js`) after migrations; it is data, not schema.
- **Rules for future migrations** (also in the `db-migration` skill): forward-only; never edit an applied file; additive changes first (new nullable column / new table), destructive cleanup in a later release, so the previous release still runs against the new schema (rollback, AC-31.3).
- No new personal data.

## 4. Server design
| File | Change |
|---|---|
| `server/src/config.js` (new) | Parses and validates env once; `fatal()` exits on unsafe production config (AC-23.3, AC-27.3) |
| `server/src/security.js` (new) | `securityHeaders` middleware; in-memory `loginLimiter` keyed by `req.ip + email`, fixed 15-min window, swept every minute |
| `server/src/migrate.js`, `server/src/migrations/` (new) | Migration runner and baseline |
| `server/src/reset.js` (new) | `npm run reset` deletes only GateKeeper's own files in `DATA_DIR` (DB, WAL, uploads), then migrates and seeds |
| `server/src/index.js` | Loads config first; `trust proxy` when `TRUST_PROXY`; headers; CORS only for configured origins; health with version |
| `server/src/db.js` | Paths from config; runs migrations; seed honours `SEED_DEMO` and bootstrap admin |
| `server/src/auth.js` | Secret from config (no fallback in production) |
| `server/src/routes/auth.js` | Rate limiter around login |
| `server/src/routes/visits.js` | Photos `no-store` |

No new npm dependency (headers and limiter are in-house), so no ADR for a dependency.

## 5. UI design
No UI change. The client already shows `{error}` messages, so a 429 on login appears as "Too many failed login attempts. Try again later." The production build is served by nginx instead of Vite; the browser talks only to one origin (`https://$DOMAIN`), so CORS is not needed.

## 6. Deployment design

```mermaid
flowchart LR
  U["Browser / tablet"] -->|"HTTPS :443"| C["Caddy 2<br/>TLS, HSTS, CSP"]
  C -->|"HTTP :8080"| N["client: nginx-unprivileged<br/>SPA + /api proxy"]
  N -->|"HTTP :4000"| S["server: Node 24<br/>Express + node:sqlite"]
  S --> V[("volume gatekeeper-data<br/>/data: gatekeeper.db, uploads/")]
  subgraph EC2["EC2 (Ubuntu, Docker Compose), ap-south-1"]
    C
    N
    S
    V
  end
```

- **Images** (`infra/docker/server.Dockerfile`, `infra/docker/client.Dockerfile`): multi-stage, Node 24 alpine; server runs as `node` with `NODE_ENV=production`, `DATA_DIR=/data`, `TRUST_PROXY=1`, `SEED_DEMO=false`, a health check on `/api/health`; client is the Vite build on `nginx-unprivileged` (:8080) with `/healthz`.
- **nginx** (`infra/docker/nginx/default.conf.template`): `/api/events` unbuffered with 1 h timeouts; `/api/` proxied with `client_max_body_size 16m`; immutable caching for `/assets/`, `no-cache` for the SPA shell; access log format without query strings (tokens).
- **Caddy** (`infra/caddy/Caddyfile`): automatic HTTPS for `{$DOMAIN}`, HSTS, CSP, `Permissions-Policy camera=(self)`, `flush_interval -1` for SSE, access logs off.
- **Compose** (`infra/docker-compose.yml`): only Caddy publishes 80/443; server is `read_only` with `/tmp` tmpfs, `cap_drop: ALL`, `no-new-privileges`; JSON logs rotated (10 MB × 5); client waits for a healthy server.
- **Terraform** (`infra/terraform/`): default VPC, Ubuntu AMI, `t3.small`, 20 GB encrypted gp3, Elastic IP, security group (80, 443 TCP/UDP, SSH only if `ssh_cidr` is set), IAM role with SSM and optional S3 backup `PutObject`, cloud-init (`user_data.yaml.tftpl`) that installs Docker, unattended upgrades and a nightly backup cron (20:30 UTC = 02:00 IST).
- **Scripts**: `infra/scripts/deploy.sh <tag>` (pull, up, wait for health, record tag; rollback = older tag); `infra/scripts/backup.sh` (SQLite online backup inside the container + uploads → tarball, retention, optional S3).

## 7. CI/CD design

```mermaid
flowchart LR
  PR["PR / push main"] --> CI["ci.yml<br/>lint-build · e2e · docker-build"]
  PR --> SEC["security.yml<br/>CodeQL · Semgrep · gitleaks · npm audit · dependency review · Trivy fs + image"]
  PR --> CR["claude-review.yml<br/>Claude PR review"]
  TAG["tag v*.*.*"] --> REL["release.yml<br/>build → push GHCR → approve → deploy.sh on VM → smoke test"]
  WEEK["weekly cron"] --> SEC
```

- `ci.yml`: Node 24; installs both packages; oxlint (errors fail); `vite build`; starts the stack on a fresh DB, waits for health through the Vite proxy, runs `scripts/e2e.sh`, prints logs on failure; builds both Docker images without pushing.
- `security.yml`: CodeQL (JavaScript), Semgrep (SARIF upload, gate on ERROR), gitleaks CLI (history + working tree), `npm audit --omit=dev --audit-level=high` per package, dependency review on PRs (fail on high), Trivy filesystem (vulnerabilities, secrets, Dockerfile/Terraform misconfiguration) and Trivy image scans (gate on fixable HIGH/CRITICAL), SARIF uploads; also weekly.
- `claude-review.yml`: Claude reviews the PR against `CLAUDE.md` and `.claude/rules/` (same checklist as the `code-reviewer` agent), automatically on PR open/update and on an `@claude` comment. Needs the Claude GitHub App and `ANTHROPIC_API_KEY`.
- `release.yml`: on `v*.*.*` (or manual dispatch), builds images with `APP_VERSION`, pushes `ghcr.io/nikhiltidke-coditas/ta-gatekeeper-{server,client}:<tag>` with build provenance attestation; the deploy job runs in the `production` environment (required reviewers), syncs the compose bundle to `/opt/gatekeeper` over SSH, runs `deploy.sh` with the tag, and smoke-tests.

## 8. Claude skills
| Skill | Purpose |
|---|---|
| `add-endpoint` | SPEC row → route → services/serializers → audit + SSE → e2e step |
| `add-page` | Route in `App.jsx` (lead), page in the owning module, states, 375px |
| `add-id-type` | Add a rule to both `idValidation.js` copies and check they agree |
| `db-migration` | Create the next `NNN-*.sql`, forward-only and additive |
| `security-audit` | Route guard scan and security checklist |
| `privacy-check` | DPDP checklist: PII class, masking, retention, logs |
| `release` | Version bump, changelog, tag `vX.Y.Z`, verify deploy |
| `refresh-screenshots` | Regenerate `docs/screenshots/` with placeholder data |
| `write-adr` | New ADR from the template and index it |

## 9. Security and privacy
New controls and threats are recorded in [SDD §7](../../docs/SDD.md#7-security-design): fail-fast secrets (spoofing), login throttling (brute force), headers and CSP (XSS impact, clickjacking), restricted CORS, no tokens in logs, `no-store` photos, non-root read-only containers, encrypted volume, SSM instead of open SSH, secret scanning. Privacy: data stays in `ap-south-1`; backups are P0 data; retention still open.

## 10. Operations
Config table: [SDD §11.2](../../docs/SDD.md#112-configuration). Runbook: create VM with Terraform → set `.env` (from `infra/.env.example`, `chmod 600`) → `deploy.sh vX.Y.Z` → log in as the bootstrap admin, create real users → schedule `backup.sh` (cron).

## 11. Decisions
| ADR | Title | Status |
|---|---|---|
| (to be written by the lead with `write-adr`) | Forward-only SQL migrations with `schema_migrations` | proposed |
| (to be written) | Single EC2 VM with Docker Compose and Caddy instead of ECS/ALB | proposed |
| (to be written) | In-house security headers and login limiter instead of `helmet` / `express-rate-limit` | proposed |

## 12. Test plan
| AC | How verified | Where |
|---|---|---|
| AC-23.2, AC-27.4 | `scripts/e2e.sh` still passes with zero config | CI `e2e` job |
| AC-23.3, AC-27.3 | `NODE_ENV=production node src/index.js` without / with a short secret exits non-zero | manual + `security-audit` skill |
| AC-24.1, AC-24.2 | 11 bad logins → 429 + `Retry-After`; good login resets | e2e step (test-engineer) |
| AC-25.1, AC-25.2 | `curl -I` shows headers; photo `no-store` | e2e step |
| AC-25.3 | production without `CORS_ORIGIN`: no `Access-Control-Allow-Origin` | manual |
| AC-26.1 … AC-26.4 | fresh DB → `schema_migrations` has 001; MVP DB upgraded keeps rows; bad file name refuses | manual (`npm run migrate`) |
| AC-28.* | `docker compose up` locally (`infra/docker-compose.local.yml`), camera works over HTTPS on a tablet | manual checklist |
| AC-29.*, AC-30.* | Workflows green on a PR | GitHub Actions |
| AC-31.1 … AC-31.3 | Tag `v0.2.0` deploys; redeploying the previous tag rolls back | release dry run |
| AC-31.5 | Backup tarball restores to a working stack | restore drill |

## 13. Alternatives considered
- **ECS Fargate + ALB + EFS**: more resilient but several times the cost and complexity for one desk; SQLite on EFS is risky. Revisit with Postgres.
- **Nginx terminating TLS with certbot**: Caddy does certificates with no cron.
- **Running migrations by hand**: forgotten steps; automatic on start is safer for a single instance.
- **Redis-backed rate limit**: unnecessary for one instance.

## 14. Approval
- [x] Design approved by the user (2026-12-16)
