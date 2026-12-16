# 002 — Production readiness: Requirements

**Status:** in-progress · **Spec:** 002 · **Updated:** 2026-12-16
**Author:** lead + architect · **Approver:** user (approved 2026-12-16, work started the same day)

## 1. Context
The MVP ([spec 001](../001-mvp-visitor-management/requirements.md)) runs only on a developer laptop, with a hard-coded JWT fallback secret, open CORS, no login throttling, demo accounts with a shared password, and schema changes applied by `CREATE TABLE IF NOT EXISTS`. Before a real security desk uses it, GateKeeper needs safe configuration, HTTPS (browsers only allow the webcam on secure origins), a repeatable deployment, CI with security scanning, and a design document. This spec covers PLAN.md Phase 2 except the data-retention purge and the Postgres/S3 move, which get their own specs.

## 2. Goals and non-goals
- **Goals:** fail-safe production configuration; login rate limiting; security headers and restricted CORS; versioned schema migrations; a production bootstrap admin without demo data; container images, HTTPS and a one-VM AWS deployment created by Terraform; CI (lint, build, e2e, image build); security scanning; tagged releases with rollback; Claude skills for repeatable engineering tasks; a Software Design Document and a spec-driven workflow.
- **Non-goals:** photo/ID retention and purge (next spec; see [SDD §8](../../docs/SDD.md#8-privacy-design-dpdp-act-2023)); Postgres and S3; multiple instances or high availability; cookie-based auth instead of `?token=`; per-user notification read state; SSO.

## 3. Actors
| Actor | Interest |
|---|---|
| Operator (the person deploying GateKeeper) | Deploy, configure, back up, roll back without reading code |
| Admin | A real admin account on first start, no demo accounts |
| Security / TA users | HTTPS so the tablet camera works; the app behaves as before |
| Developer (human or Claude agent) | CI catches regressions and vulnerabilities before merge; skills encode repeatable procedures |
| Attacker (threat actor) | Guess passwords, forge tokens, steal photos — must be stopped or slowed |

## 4. User stories and acceptance criteria

### FR-23 — Environment-based configuration that fails safe
**Story:** As an operator, I want all runtime settings to come from environment variables and the server to refuse unsafe production settings, so that a misconfiguration can't silently ship.

| ID | Acceptance criterion |
|---|---|
| AC-23.1 | THE SYSTEM SHALL read `PORT`, `NODE_ENV`, `JWT_SECRET`, `CORS_ORIGIN`, `TRUST_PROXY`, `DATA_DIR`, `SEED_DEMO`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `LOGIN_RATE_LIMIT` from the environment in one place (`server/src/config.js`). |
| AC-23.2 | WHILE `NODE_ENV` is not `production` and no variables are set THE SYSTEM SHALL start with the MVP dev defaults (port 4000, `server/data`, demo seed, dev secret with a warning). |
| AC-23.3 | IF `NODE_ENV=production` and `JWT_SECRET` is missing or shorter than 32 characters THEN THE SYSTEM SHALL log a fatal message and exit non-zero before listening. |
| AC-23.4 | WHERE `DATA_DIR` is set THE SYSTEM SHALL keep the database and `uploads/` under it. |
| AC-23.5 | THE SYSTEM SHALL document every variable with its default in `docs/SPEC.md` (Runtime configuration), `infra/.env.example` and [SDD §11.2](../../docs/SDD.md#112-configuration). |

### FR-24 — Login rate limiting
**Story:** As an admin, I want repeated failed logins to be blocked for a while, so that passwords can't be brute-forced.

| ID | Acceptance criterion |
|---|---|
| AC-24.1 | WHEN the number of failed logins for one (client IP + email) reaches `LOGIN_RATE_LIMIT` (default 10) within 15 minutes THE SYSTEM SHALL answer further login attempts for that key with 429 `{error}` and a `Retry-After` header until the window ends. |
| AC-24.2 | WHEN a login succeeds THE SYSTEM SHALL reset the failure count for that key. |
| AC-24.3 | WHERE `TRUST_PROXY` is on THE SYSTEM SHALL use the client IP forwarded by the reverse proxy (one hop), not the proxy's IP. |

### FR-25 — Security headers and restricted CORS
**Story:** As an admin, I want the browser to enforce safe defaults, so that clickjacking, MIME sniffing, token leakage via Referer and cross-origin API calls are blocked.

| ID | Acceptance criterion |
|---|---|
| AC-25.1 | THE SYSTEM SHALL send `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a `Referrer-Policy`, and `Permissions-Policy` allowing only `camera=(self)` on API responses. |
| AC-25.2 | THE SYSTEM SHALL serve face and ID photos with `Cache-Control: no-store`. |
| AC-25.3 | WHILE `NODE_ENV=production` and `CORS_ORIGIN` is unset THE SYSTEM SHALL send no CORS headers (same-origin only); WHERE `CORS_ORIGIN` is set THE SYSTEM SHALL allow only the listed origins. |
| AC-25.4 | WHEN served through the edge proxy THE SYSTEM SHALL add HSTS and a Content-Security-Policy that allows only same-origin scripts, styles, connections and `data:`/`blob:` images. |

### FR-26 — Versioned, forward-only database migrations
**Story:** As a developer, I want schema changes as numbered SQL files applied automatically, so that every environment has the same schema and upgrades are repeatable.

| ID | Acceptance criterion |
|---|---|
| AC-26.1 | WHEN the server starts THE SYSTEM SHALL apply every `server/src/migrations/NNN-*.sql` not yet listed in `schema_migrations`, in numeric order, each in its own transaction, and record version, name and time. |
| AC-26.2 | IF a migration fails THEN THE SYSTEM SHALL roll it back, report the file name, and not start. |
| AC-26.3 | IF two migration files share a number or a file name doesn't match `NNN-description.sql` THEN THE SYSTEM SHALL refuse to run. |
| AC-26.4 | WHEN an MVP database (created before migrations) is upgraded THE SYSTEM SHALL adopt it through `001-initial-schema.sql` without data loss. |
| AC-26.5 | THE SYSTEM SHALL offer `npm --prefix server run migrate` to apply migrations without starting the API. |

### FR-27 — Production bootstrap without demo data
**Story:** As an operator, I want the first start in production to create one real admin and no demo accounts, so that `password123` never exists in production.

| ID | Acceptance criterion |
|---|---|
| AC-27.1 | WHILE `SEED_DEMO` is false (the production default) THE SYSTEM SHALL NOT create demo users or demo candidates. |
| AC-27.2 | WHEN `SEED_DEMO` is false, no users exist, and `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set THE SYSTEM SHALL create exactly one `admin` user with that email. |
| AC-27.3 | IF `NODE_ENV=production` and `ADMIN_PASSWORD` is shorter than 12 characters THEN THE SYSTEM SHALL exit with a fatal message. |
| AC-27.4 | WHILE `SEED_DEMO` is true (dev default) THE SYSTEM SHALL seed the MVP demo data so `scripts/e2e.sh` keeps working. |

### FR-28 — Containerised HTTPS deployment on AWS
**Story:** As an operator, I want one command to create the server and one to deploy a release, so that GateKeeper runs on HTTPS with the camera working on tablets.

| ID | Acceptance criterion |
|---|---|
| AC-28.1 | THE SYSTEM SHALL build two images — server (Node, non-root, `/data` volume, health check) and client (static build on unprivileged nginx that proxies `/api`) — published to GHCR. |
| AC-28.2 | THE SYSTEM SHALL run as a Docker Compose stack of Caddy → client (nginx) → server with a named volume for `/data`, where only Caddy publishes ports 80/443. |
| AC-28.3 | WHEN `DOMAIN` points at the VM THE SYSTEM SHALL obtain and renew a Let's Encrypt certificate automatically and redirect HTTP to HTTPS. |
| AC-28.4 | THE SYSTEM SHALL stream SSE through both proxies without buffering. |
| AC-28.5 | WHEN an operator runs `terraform apply` in `infra/terraform` THE SYSTEM SHALL create one EC2 instance (encrypted root volume, Elastic IP, security group with 80/443 and optional SSH, SSM access) that installs Docker and the stack on first boot. |
| AC-28.6 | THE SYSTEM SHALL keep JWTs out of access logs (no query strings logged by nginx; Caddy access logs off). |

### FR-29 — Continuous integration
**Story:** As a developer, I want every push and PR checked automatically, so that a broken build or flow never reaches `main`.

| ID | Acceptance criterion |
|---|---|
| AC-29.1 | WHEN a PR is opened or `main` is pushed THE SYSTEM SHALL run oxlint, the client build, `scripts/e2e.sh` against a fresh stack, and a Docker build of both images (`.github/workflows/ci.yml`). |
| AC-29.2 | IF any of those steps fails THEN THE SYSTEM SHALL mark the check failed and print server and client logs. |
| AC-29.3 | WHEN a PR is opened or updated, or someone comments `@claude`, THE SYSTEM SHALL run a Claude review of the diff against the project rules (`.github/workflows/claude-review.yml`). |

### FR-30 — Security scanning
**Story:** As an admin, I want code, dependencies, secrets and images scanned continuously, so that known vulnerabilities and leaked secrets are caught early.

| ID | Acceptance criterion |
|---|---|
| AC-30.1 | WHEN a PR is opened, `main` is pushed, or the weekly schedule fires THE SYSTEM SHALL run CodeQL, Semgrep, gitleaks (history and working tree), `npm audit --omit=dev --audit-level=high` for server and client, and dependency review on PRs (`.github/workflows/security.yml`). |
| AC-30.2 | THE SYSTEM SHALL scan the repository (vulnerabilities, secrets, Dockerfile and Terraform misconfiguration) and both built images with Trivy, and fail on fixable HIGH/CRITICAL findings. |
| AC-30.3 | THE SYSTEM SHALL upload SARIF results to GitHub code scanning where the tool supports it. |

### FR-31 — Tagged release, deploy and rollback
**Story:** As an operator, I want pushing a `vX.Y.Z` tag to publish images and deploy them, and an older tag to roll back, so that releases are traceable and reversible.

| ID | Acceptance criterion |
|---|---|
| AC-31.1 | WHEN a tag matching `v*.*.*` is pushed THE SYSTEM SHALL build and push both images to GHCR tagged with the version (with build provenance), and, after approval on the `production` environment, deploy that tag to the VM over SSH and smoke-test it (`.github/workflows/release.yml`). |
| AC-31.2 | WHEN a deploy runs THE SYSTEM SHALL pull the images, restart the stack, wait for `/api/health` to report `ok`, and record the deployed tag (`infra/scripts/deploy.sh`). |
| AC-31.3 | WHEN the operator deploys an older tag THE SYSTEM SHALL roll back the application images; the database is not rolled back (forward-only migrations must stay compatible with the previous release). |
| AC-31.4 | THE SYSTEM SHALL report its version at `GET /api/health` → `{ok:true, version}`. |
| AC-31.5 | THE SYSTEM SHALL provide an online backup of the database and uploads (`infra/scripts/backup.sh`) with local retention and optional copy to S3. |

### FR-32 — Claude skills for repeatable engineering tasks
**Story:** As a developer working with Claude, I want the project's recurring procedures encoded as skills, so that agents do them the same way every time.

| ID | Acceptance criterion |
|---|---|
| AC-32.1 | THE SYSTEM SHALL provide skills in `.claude/skills/`: `add-endpoint`, `add-page`, `add-id-type`, `db-migration`, `security-audit`, `privacy-check`, `release`, `refresh-screenshots`, `write-adr`, each with a `SKILL.md` stating when to use it and its steps. |
| AC-32.2 | THE SYSTEM SHALL make each skill follow the project rules (contract first, module ownership, mutation order, masked IDs, migrations forward-only). |

### FR-33 — Design documentation and spec-driven workflow
**Story:** As a reviewer or new team member, I want one design document and a spec per change, so that I can understand the system and trace every requirement to code and tests.

| ID | Acceptance criterion |
|---|---|
| AC-33.1 | THE SYSTEM SHALL have `docs/SDD.md` covering architecture, data, interfaces, security, privacy, operations, testing and risks, with a traceability table of every FR to its spec. |
| AC-33.2 | THE SYSTEM SHALL keep change proposals in `specs/NNN-title/` (requirements → design → tasks) with review gates, as described in [specs/README.md](../README.md). |
| AC-33.3 | THE SYSTEM SHALL provide `/spec`, and update `/plan`, `/implement`, `/status` and the `architect` agent to follow that workflow. |

## 5. Non-functional requirements
This spec delivers NFR-2 (availability target and restart policy), NFR-3 (security), NFR-5 (HTTPS for the tablet camera), NFR-10 (observability: health, version, logs) from [SDD §3.2](../../docs/SDD.md#32-non-functional-requirements).

## 6. Privacy and data
No new personal data. Changes in handling: photos are no longer cacheable (`no-store`); tokens are kept out of access logs; backups contain all personal data and are therefore classified like the database (P0, encrypted at rest on the EBS volume and, if used, in S3). Data stays in `ap-south-1` (Mumbai) by default. Retention and purge remain open (next spec).

## 7. Open questions (resolved)
1. Rate-limit key — per IP or per IP + email? → **IP + email**, so one shared office IP (NAT) doesn't lock out everyone.
2. Rate-limit storage → **in memory**, acceptable for a single instance; resets on restart.
3. Security headers via `helmet`? → **No new dependency**; a small middleware plus Caddy headers.
4. Where is TLS terminated? → **Caddy** on the VM (automatic Let's Encrypt), no AWS load balancer.
5. Rollback of the database? → **No**; restore from backup is the only DB rollback, so migrations must be additive.

## 8. Approval
- [x] Requirements approved by the user (2026-12-16)
