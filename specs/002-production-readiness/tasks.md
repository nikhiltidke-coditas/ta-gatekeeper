# 002 — Production readiness: Tasks

**Status:** in-progress · **Spec:** 002 · **Updated:** 2026-12-16
**Design:** [design.md](design.md) · **Requirements:** [requirements.md](requirements.md)

Boxes are ticked by the lead **after verification**, not when an agent reports. No two owners share a file.

## Tasks

### 0. Contract and docs — owner: `lead`
- [x] **T0.1** Add "Runtime configuration", health `version` and login 429 to `docs/SPEC.md`
  - Files: `docs/SPEC.md` · Satisfies: AC-23.5, AC-24.1, AC-31.4 · Verify: matches `server/src/config.js`
- [x] **T0.2** Update `CLAUDE.md`, `PLAN.md`, `TASKS.md`, `README.md` for production config, deployment, CI, skills and the spec-driven workflow
  - Files: those four · Satisfies: AC-33.3 · Verify: links resolve; workflow table lists `/spec`

### 1. Server hardening — owner: `backend-developer`
- [x] **T1.1** `config.js`: read and validate all env vars; fatal on missing/short `JWT_SECRET` and short `ADMIN_PASSWORD` in production
  - Files: `server/src/config.js`, `server/src/auth.js` · Satisfies: AC-23.1 … AC-23.4, AC-27.3 · Verify: start with `NODE_ENV=production` and no secret → exit 1
- [x] **T1.2** Login rate limiting per (IP + email), 429 + `Retry-After`, reset on success; `trust proxy` when `TRUST_PROXY`
  - Files: `server/src/security.js`, `server/src/routes/auth.js`, `server/src/index.js` · Satisfies: AC-24.1 … AC-24.3 · Verify: 11 bad logins → 429
- [x] **T1.3** Security headers middleware; CORS only for `CORS_ORIGIN`; photos `no-store`
  - Files: `server/src/security.js`, `server/src/index.js`, `server/src/routes/visits.js` · Satisfies: AC-25.1 … AC-25.3 · Verify: `curl -I`
- [x] **T1.4** Forward-only migrations: runner, `schema_migrations`, `001-initial-schema.sql`, `npm run migrate`
  - Files: `server/src/migrate.js`, `server/src/migrations/001-initial-schema.sql`, `server/src/db.js`, `server/package.json` · Satisfies: AC-26.1 … AC-26.5 · Verify: fresh DB and an MVP DB both start; bad file name refuses
- [x] **T1.5** `SEED_DEMO` and bootstrap admin; safe `npm run reset` honouring `DATA_DIR`
  - Files: `server/src/db.js`, `server/src/reset.js` · Satisfies: AC-27.1, AC-27.2, AC-27.4 · Verify: production start creates one admin, no demo users
- [x] **T1.6** `/api/health` returns `{ok:true, version}`; update `server/CLAUDE.md`
  - Files: `server/src/index.js`, `server/CLAUDE.md` · Satisfies: AC-31.4

### 2. Infrastructure — owner: `lead` (infra agent)
- [x] **T2.1** Server and client Dockerfiles (non-root, health checks), nginx template with SSE and no-query access log, `.dockerignore`
  - Files: `infra/docker/**`, `.dockerignore` · Satisfies: AC-28.1, AC-28.4, AC-28.6 · Verify: both images build
- [ ] **T2.2** Compose stack with Caddy (auto-HTTPS, HSTS, CSP), local variant, `.env.example`
  - Files: `infra/docker-compose.yml`, `infra/docker-compose.local.yml`, `infra/caddy/Caddyfile`, `infra/.env.example` · Satisfies: AC-25.4, AC-28.2, AC-28.3 · Verify: local stack serves the app; SSE events arrive
- [ ] **T2.3** Terraform for one EC2 VM (encrypted volume, EIP, SG, SSM, cloud-init)
  - Files: `infra/terraform/**` · Satisfies: AC-28.5 · Verify: `terraform validate` and `plan`
- [ ] **T2.4** `deploy.sh` (deploy/rollback by tag, health wait) and `backup.sh` (online backup, retention, optional S3)
  - Files: `infra/scripts/**` · Satisfies: AC-31.2, AC-31.3, AC-31.5 · Verify: deploy, roll back, restore drill

### 3. CI/CD and security scanning — owner: `lead` (CI agent)
- [x] **T3.1** `ci.yml`: lint-build, e2e on a fresh stack with logs on failure, docker-build
  - Files: `.github/workflows/ci.yml` · Satisfies: AC-29.1, AC-29.2 · Verify: green on a PR
- [x] **T3.2** `security.yml`: CodeQL, Semgrep, gitleaks, npm audit, dependency review, Trivy; SARIF upload
  - Files: `.github/workflows/security.yml` · Satisfies: AC-30.1 … AC-30.3 · Verify: green on a PR; a planted test secret is caught
- [ ] **T3.3** `claude-review.yml`: Claude PR review against the project rules
  - Files: `.github/workflows/claude-review.yml` · Satisfies: AC-29.3 · Verify: review comment appears on a PR
- [ ] **T3.4** `release.yml`: on `v*.*.*` build, scan, push to GHCR, deploy
  - Files: `.github/workflows/release.yml` · Satisfies: AC-31.1 · Verify: tag `v0.2.0` reaches the VM

### 4. Claude skills — owner: `lead` (tooling agent)
- [x] **T4.1** `add-endpoint`, `add-page`, `add-id-type`, `db-migration`
  - Files: `.claude/skills/{add-endpoint,add-page,add-id-type,db-migration}/**` · Satisfies: AC-32.1, AC-32.2
- [x] **T4.2** `security-audit`, `privacy-check`, `release`, `refresh-screenshots`, `write-adr`
  - Files: `.claude/skills/{security-audit,privacy-check,release,refresh-screenshots,write-adr}/**` · Satisfies: AC-32.1, AC-32.2

### 5. Design documentation and SDD workflow — owner: `architect`
- [x] **T5.1** `docs/SDD.md` with traceability (FR-1 … FR-33, NFR-1 … NFR-10), architecture, data, security, privacy, ops
  - Files: `docs/SDD.md` · Satisfies: AC-33.1 · Verify: every relative link resolves
- [x] **T5.2** `specs/README.md`, `specs/_template/`, retrospective spec 001, this spec 002
  - Files: `specs/**` · Satisfies: AC-33.2
- [x] **T5.3** New `/spec`; `/plan`, `/implement`, `/status` and `architect` follow the spec workflow
  - Files: `.claude/commands/{spec,plan,implement,status}.md`, `.claude/agents/architect.md` · Satisfies: AC-33.3

### 6. Verification — owner: `test-engineer`
- [x] **T6.1** e2e steps: login 429 after `LOGIN_RATE_LIMIT` failures; security headers present; photo `no-store`; health has `version`
  - Files: `scripts/e2e.sh`, `docs/testing/e2e-strategy.md` · Satisfies: AC-24.1, AC-25.1, AC-25.2, AC-31.4 · Verify: passes on a fresh DB
- [ ] **T6.2** Manual checklist: production-mode start refuses bad config; local Compose stack over HTTPS; tablet camera; backup restore
  - Files: `docs/testing/e2e-strategy.md` · Satisfies: AC-23.3, AC-28.3, AC-31.5

### 7. Review and close — owner: `lead`
- [ ] **T7.1** `/review` and `security-audit` have no blocking findings
- [x] **T7.2** ADRs for migrations, deployment topology and in-house security middleware (`write-adr`)
- [x] **T7.4** GitHub Flow branching: `CONTRIBUTING.md`, `.claude/rules/git-workflow.md`, ADR 0010, branch-based `/implement` and `release` skill, push-to-main denied in `.claude/settings.json`
  - Files: those · Verify: this spec ships as PR `spec/002-production-readiness`
- [x] **T7.5** Branch protection on `main` (required checks, code-owner review, squash only)
  - Verify: `gh api repos/:owner/:repo/branches/main/protection`
- [ ] **T7.3** Roll up into `TASKS.md`; set this spec's status to `done`

## Progress
| Owner | Done / total |
|---|---|
| lead | 11 / 17 |
| backend-developer | 6 / 6 |
| architect | 3 / 3 |
| test-engineer | 1 / 2 |

**Done: 20 / 28.** Verified on PR #1: CI, security scanning (16/16 checks green, apart from Claude review) and both image builds. Branch protection is on `main` with 13 required checks.

**Open, and why:**
- T2.2: local Compose stack test (needs Docker Desktop running).
- T2.3, T2.4: `terraform plan`/apply, first deploy, and drills for backup restore and rollback (needs the AWS account and domain).
- T3.3: Claude PR review (needs the `ANTHROPIC_API_KEY` secret and the Claude GitHub App).
- T3.4: first `v1.0.0` release through `release.yml` (after PR #1 merges and the VM exists).
- T6.2: manual production checklist (`docs/testing/e2e-strategy.md`).
- T7.1, T7.3: final `/review` + `security-audit`, then close the spec.
- Accepted risk: 6 nginx CVEs in the client base image, in `.trivyignore` until 2027-01-15 (see that file).
