# GateKeeper — Claude Code project guide

Interview visitor management for the Talent Acquisition team: security checks in candidates with a face photo and a validated ID, visits are time-boxed with alerts, and the TA team can extend them.

## Read first
- `docs/SPEC.md`: the **API and data contract**. Client and server are built against it independently. Change the spec first, then the code.
- `PLAN.md`: roadmap, phases, and what is in or out of scope.
- `TASKS.md`: the task board, with an owner (agent) for each task. Update it when you finish a task.
- `docs/architecture/`: overview and system design · `docs/adr/`: decisions · `docs/testing/e2e-strategy.md`
- `.claude/rules/`: coding standards, testing and architecture rules. Follow them.

## Modules
| Module | Path | Guide | Owner agent |
|---|---|---|---|
| API server | `server/` | `server/CLAUDE.md` | `backend-developer` |
| Web shell (shared) | `client/src/*.js(x)`, `client/src/components/` | `client/CLAUDE.md` | lead (main session), designed with `architect` |
| Security desk UI | `client/src/pages/security/` | `client/src/pages/security/CLAUDE.md` | `frontend-developer` (module: security) |
| TA + Admin UI | `client/src/pages/ta/`, `client/src/pages/admin/` | `client/src/pages/ta/CLAUDE.md` | `frontend-developer` (module: ta-admin) |
| E2E tests | `scripts/e2e.sh` | `docs/testing/e2e-strategy.md` | `test-engineer` |

Agents only edit files in their own module. Shared files (`docs/SPEC.md`, `client/src/App.jsx`, `api.js`, `auth.jsx`, `useEvents.js`, `components/`) are changed by the lead only.

## Claude workflow
| Step | Slash command | Agent(s) |
|---|---|---|
| Design a feature (SPEC diff, task split, ADR) | `/plan <feature>` | `architect` |
| Build approved tasks in parallel | `/implement` | `backend-developer` + `frontend-developer` ×2 |
| Verify | `/test` | `test-engineer` |
| Review | `/review` | `code-reviewer` (read-only) |
| Where are we? | `/status` | — |

## Commands
```bash
npm run install:all          # first time
npm run dev                  # API :4000 + web :5173 (Vite proxies /api)
npm --prefix server run reset   # wipe + reseed DB (server/data/)
npm --prefix client run build   # must pass
npx --prefix client oxlint client/src   # must pass with no errors
bash scripts/e2e.sh          # end-to-end API flow (needs `npm run dev` running)
```
Demo logins: `security@corp.test`, `ta@corp.test`, `admin@corp.test`, password `password123`.

## Conventions
- Server: CommonJS, Express 5, built-in `node:sqlite` (no native deps). Errors are returned as `{error}`. Every mutation writes to `audit_log` and broadcasts an SSE event.
- Client: React 19 functional components and hooks, plain CSS with the variables on `:root` (light and dark), no UI library. Layouts must work at 375px width.
- Timestamps are ISO-8601 UTC strings. Store only the last 4 digits of an ID number (`XXXX1234`).
- ID rules live in two places, `server/src/idValidation.js` and `client/src/idValidation.js`. Keep them in sync.
- No new dependencies without an ADR (`docs/adr/template.md`).
- Full rules: `.claude/rules/coding-standards.md`.

## Definition of done
1. Matches `docs/SPEC.md` (or the spec was updated in the same change).
2. The client build and oxlint pass.
3. `scripts/e2e.sh` passes against a fresh DB.
4. `TASKS.md` is updated.

## Status
MVP. Production hardening is deliberately deferred; see "Phase 2" in `PLAN.md`.
