# GateKeeper — Claude Code project guide

Interview visitor management for the Talent Acquisition team: security checks in candidates with a face photo and a validated ID, visits are time-boxed with alerts, and the TA team can extend them.

## Read first
- `docs/SPEC.md`: the **API and data contract** as it is today. Client and server are built against it independently.
- `specs/`: **change proposals**. Every feature is a `specs/NNN-title/` with `requirements.md` → `design.md` → `tasks.md` (see `specs/README.md`). Approved designs update `docs/SPEC.md`.
- `docs/SDD.md`: the software design document, including architecture, data, security, privacy, operations, and FR/NFR traceability to specs.
- `PLAN.md`: roadmap and scope · `TASKS.md`: a roll-up of every spec's progress.
- `docs/architecture/` · `docs/adr/` (decisions) · `docs/testing/e2e-strategy.md`
- `.claude/rules/`: coding standards, testing, architecture and **git workflow** rules. Follow them.
- `CONTRIBUTING.md`: GitHub Flow. **Never commit to `main`**; work on `spec/NNN-…` or `fix/…` branches and merge by PR.

## Modules
| Module | Path | Guide | Owner agent |
|---|---|---|---|
| API server | `server/` | `server/CLAUDE.md` | `backend-developer` |
| Web shell (shared) | `client/src/*.js(x)`, `client/src/components/` | `client/CLAUDE.md` | lead (main session), designed with `architect` |
| Security desk UI | `client/src/pages/security/` | `client/src/pages/security/CLAUDE.md` | `frontend-developer` (module: security) |
| TA + Admin UI | `client/src/pages/ta/`, `client/src/pages/admin/` | `client/src/pages/ta/CLAUDE.md` | `frontend-developer` (module: ta-admin) |
| E2E tests | `scripts/e2e.sh` | `docs/testing/e2e-strategy.md` | `test-engineer` |
| Infrastructure | `infra/` (Docker, Compose + Caddy, Terraform, deploy/backup) | `infra/README.md` | lead |
| CI/CD and security scanning | `.github/` | `docs/testing/e2e-strategy.md#ci`, `SECURITY.md` | lead |
| Claude tooling | `.claude/` (agents, commands, skills, rules) | this file | lead |
| Design docs | `docs/SDD.md`, `specs/`, `docs/adr/` | `specs/README.md` | `architect` |

Agents only edit files in their own module. Shared files (`docs/SPEC.md`, `client/src/App.jsx`, `api.js`, `auth.jsx`, `useEvents.js`, `components/`) are changed by the lead only.

## Claude workflow (spec-driven)
| Step | Slash command | Agent(s) |
|---|---|---|
| Write requirements for a feature | `/spec <feature>` | `architect` |
| Design + task split for an approved spec | `/plan specs/NNN-…` | `architect` |
| Build the spec's tasks in parallel | `/implement specs/NNN-…` | `backend-developer` + `frontend-developer` ×2 |
| Verify | `/test` | `test-engineer` |
| Review | `/review` | `code-reviewer` (read-only) |
| Where are we? | `/status` | — |

Each step stops for your approval before the next one.

**Skills** (`.claude/skills/`, picked up automatically when a task matches): `add-endpoint`, `add-page`, `add-id-type`, `db-migration`, `security-audit`, `privacy-check`, `release`, `refresh-screenshots`, `write-adr`.

## Commands
```bash
npm run install:all          # first time
npm run dev                  # API :4000 + web :5173 (Vite proxies /api)
npm --prefix server run reset     # wipe + reseed DB (stop the server first)
npm --prefix server run migrate   # apply pending migrations (also runs on start)
npm --prefix client run build     # must pass
npx --prefix client oxlint client/src   # must pass with no errors
bash scripts/e2e.sh          # 21-check end-to-end flow (needs `npm run dev` running)
node .claude/skills/add-id-type/scripts/check-id-sync.mjs   # client/server ID rules agree
```
Demo logins (dev only): `security@corp.test`, `ta@corp.test`, `admin@corp.test`, password `password123`.
Production configuration (env vars) is in `docs/SPEC.md#runtime-configuration`; deployment is in `infra/README.md`.

## Conventions
- Server: CommonJS, Express 5, built-in `node:sqlite` (no native deps). Errors are returned as `{error}`. Every mutation writes to `audit_log` and broadcasts an SSE event. Env vars are read only in `server/src/config.js`.
- Schema changes go in a new `server/src/migrations/NNN-*.sql` (forward-only, ADR 0006). Never edit a merged migration.
- Client: React 19 functional components and hooks, plain CSS with the variables on `:root` (light and dark), no UI library. Layouts must work at 375px width.
- Timestamps are ISO-8601 UTC strings. Store only the last 4 digits of an ID number (`XXXX1234`). Never log names, emails or ID numbers.
- ID rules live in two places, `server/src/idValidation.js` and `client/src/idValidation.js`. Keep them in sync.
- No new dependencies without an ADR (`docs/adr/template.md`).
- Full rules: `.claude/rules/coding-standards.md`.

## Definition of done
1. Matches `docs/SPEC.md` (or the spec was updated in the same change).
2. The client build and oxlint pass, and `scripts/e2e.sh` passes against a fresh DB.
3. CI is green: `ci.yml` and `security.yml` (CodeQL, Semgrep, gitleaks, npm audit, Trivy).
4. Merged to `main` through a reviewed PR (squash, Conventional Commit title).
5. The spec's `tasks.md` is ticked, its status is set, and `TASKS.md` rolls it up.
6. Changes touching personal data pass the `privacy-check` skill.

## Status
Spec 001 (MVP) is done. Spec 002 (production readiness: hardening, migrations, Docker/Terraform, CI/CD, security scanning, skills, SDD) is in progress; see `TASKS.md`.
