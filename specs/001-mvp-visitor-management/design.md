# 001 — MVP visitor management: Design

**Status:** done · **Spec:** 001 · **Updated:** 2026-12-16
**Requirements:** [requirements.md](requirements.md)

> Retrospective. The design was originally captured in [docs/SPEC.md](../../docs/SPEC.md), [docs/architecture/](../../docs/architecture/overview.md) and ADRs 0001–0005; this file indexes it by requirement and records the decisions that the code embodies.

## 1. Overview
A React SPA (`client/`) and an Express 5 API (`server/`) in one repo. The API stores everything in a single SQLite file through the built-in `node:sqlite`, keeps photos on local disk, pushes live updates over Server-Sent Events, and runs a 30-second in-process scheduler for time alerts. The contract was written first ([ADR 0004](../../docs/adr/0004-contract-first-parallel-agents.md)) so three agents could build the server, the security UI and the TA/admin UI in parallel.

## 2. Contract (`docs/SPEC.md`)
SPEC.md **is** this spec's contract; it was written in full before code. Mapping of endpoints to requirements:

| Endpoint(s) | FR |
|---|---|
| `POST /api/auth/login`, `GET /api/auth/me` | FR-1 |
| role guards on every router (`requireRole`) | FR-2 |
| `GET/POST /api/candidates`, `GET/PATCH/DELETE /api/candidates/:id` | FR-3, FR-17 |
| `POST /api/candidates/import` | FR-4 |
| `POST /api/id/validate` | FR-5, FR-6 |
| `POST /api/visits/check-in` | FR-6, FR-7, FR-10 |
| `POST /api/candidates/:id/deny` | FR-8 |
| `POST /api/candidates/:id/no-show` | FR-9 |
| `GET /api/visits/badge/:code` | FR-10, FR-11 |
| `POST /api/visits/:id/check-out` | FR-11 |
| `POST /api/visits/:id/extend` | FR-12 |
| scheduler (no endpoint) | FR-13 |
| `GET /api/events`, `GET /api/notifications`, `POST …/read`, `…/read-all` | FR-14 |
| `GET /api/dashboard/stats`, `GET /api/visits/active` | FR-15, FR-16 |
| `GET /api/visits`, `GET /api/visits/:id` | FR-17, FR-18 |
| `GET /api/reports/visits.csv` | FR-18 |
| `GET /api/audit` | FR-19 |
| `GET/POST /api/users` | FR-20 |
| `GET/PUT /api/settings` | FR-21 |
| `GET /api/visits/:id/photo`, `/id-photo` | FR-22 |

Error convention: `{error}` with 400 validation · 401 no/invalid token · 403 role · 404 missing · 409 invalid state transition · 413 image too large · 500 (message hidden, logged).

## 3. Data model
Seven tables created with `CREATE TABLE IF NOT EXISTS` at startup in `server/src/db.js` (no migration framework in the MVP; spec 002 adds one). ER diagram, table dictionary and state machines: [docs/SDD.md §5](../../docs/SDD.md#5-data-design).

Key choices:
- `visits.id_number_masked` only; the full number lives in memory for validation and is discarded (FR-6, [ADR 0005](../../docs/adr/0005-masked-id-storage.md)).
- `visits.warned_at` / `overdue_notified_at` make the scheduler idempotent; extend clears them (FR-12, FR-13).
- `candidates.status` is the scheduling state; `visits.status` is the physical presence state. A candidate can have several visits (re-visit after checkout).
- Settings are a key/value table so new settings don't need a schema change.

## 4. Server design
| File | Responsibility | FR |
|---|---|---|
| `server/src/index.js` | Express app, 15 MB JSON limit (two photos), routers, `{error}` handler, starts scheduler | all |
| `server/src/db.js` | Schema, seed (3 users, settings, 6 demo candidates today), `getSettings()` | FR-21 |
| `server/src/auth.js` | JWT sign/verify (Bearer or `?token=`), `requireAuth`, `requireRole` (admin passes) | FR-1, FR-2 |
| `server/src/idValidation.js` | ID rules, Verhoeff, `maskId` | FR-5, FR-6 |
| `server/src/utils.js` | Data URL → file (JPEG/PNG magic bytes, ≤ 7 MB, random name), CSV parse/escape, badge codes, day bounds | FR-4, FR-7, FR-18 |
| `server/src/services.js` | `audit()`, `notify()` (insert + SSE), `emitVisit`, `emitCandidate`, `HttpError` | FR-14, FR-19 |
| `server/src/serializers.js` | SPEC shapes; `remaining_seconds`, `is_overdue`, photo URLs | FR-13 |
| `server/src/events.js` | SSE hub (set of responses, 25 s heartbeat) | FR-14 |
| `server/src/scheduler.js` | 30 s `tick(now)` (exported for tests) | FR-13 |
| `server/src/routes/*.js` | One router per resource | — |

Mutation order everywhere: validate → write (check-in in a transaction) → `audit()` → `notify()` if user-facing → `emitVisit` / `emitCandidate`.

## 5. UI design
| Route | File | Owner | FR |
|---|---|---|---|
| `/login` | `client/src/pages/Login.jsx` | lead | FR-1 |
| `/security` | `pages/security/Arrivals.jsx` | security | FR-8, FR-9, FR-11 |
| `/security/check-in/:candidateId` | `pages/security/CheckIn.jsx`, `Camera.jsx` | security | FR-5, FR-7 |
| `/security/on-site` | `pages/security/OnSite.jsx` | security | FR-12, FR-16 |
| `/badge/:visitId` | `pages/security/Badge.jsx` (outside Layout, print CSS) | security | FR-10 |
| `/ta` | `pages/ta/Dashboard.jsx` | ta-admin | FR-15 |
| `/ta/candidates` | `pages/ta/Candidates.jsx` + `CandidateForm`, `CandidateDetail`, `ImportCsv` | ta-admin | FR-3, FR-4, FR-17 |
| `/ta/reports` | `pages/ta/Reports.jsx` | ta-admin | FR-18 |
| `/admin/users`, `/admin/settings`, `/admin/audit` | `pages/admin/*.jsx` | ta-admin | FR-19, FR-20, FR-21 |

Shared shell written by the lead before agents started: `App.jsx` (routes + `Guard`), `api.js` (`api()`, `tokenUrl()`, formatters, `homeFor`), `auth.jsx`, `useEvents.js` (one shared EventSource per tab), `idValidation.js`, `components/` (`Layout`, `NotificationBell`, `Countdown`, `ExtendDialog`, `StatusPill`), `styles.css` tokens (light/dark, print, mobile). Each feature module appends CSS in its own marked block.

## 6. Security and privacy
- bcrypt password hashes; JWT 12 h; role guard per route; admin passes all.
- Photos: images only (magic bytes), ≤ 7 MB, random hex names, served only through authenticated routes with `Cache-Control: private`.
- Masked ID numbers only (ADR 0005); the full number is never logged.
- Consent checkbox is mandatory server-side (`consent: true`).
- Accepted MVP risks: see [requirements §7](requirements.md#7-known-gaps-accepted-for-the-mvp); full threat model in [docs/SDD.md §7](../../docs/SDD.md#7-security-design).

## 7. Operations
`npm run dev` (API :4000, Vite :5173 with `/api` proxy). `npm --prefix server run reset` wipes and reseeds. No deployment target in the MVP.

## 8. Decisions
| ADR | Title | Status |
|---|---|---|
| [0001](../../docs/adr/0001-initial-architecture.md) | React SPA + Express API + SSE | accepted |
| [0002](../../docs/adr/0002-database-choice.md) | Built-in `node:sqlite` | accepted |
| [0003](../../docs/adr/0003-sse-for-realtime.md) | SSE instead of WebSockets | accepted |
| [0004](../../docs/adr/0004-contract-first-parallel-agents.md) | Contract-first spec for parallel agents | accepted |
| [0005](../../docs/adr/0005-masked-id-storage.md) | Store only masked ID numbers | accepted |

## 9. Test plan (as executed)
| AC | How verified | Where |
|---|---|---|
| AC-1.1, AC-2.2 | login ta + security; security → POST /candidates = 403 | `scripts/e2e.sh` |
| AC-3.1 | TA creates candidate | `scripts/e2e.sh` |
| AC-4.1, AC-4.2 | import: 1 created, 1 line error | `scripts/e2e.sh` |
| AC-5.1, AC-6.1 | valid Aadhaar masked `XXXXXXXX2346`; bad checksum rejected | `scripts/e2e.sh` |
| AC-7.4, AC-7.5 | check-in issues visit + badge; double check-in refused | `scripts/e2e.sh` |
| AC-22.2 | photo 200 with token, 401 without | `scripts/e2e.sh` |
| AC-10.3, AC-12.1 | badge lookup; extend +30 | `scripts/e2e.sh` |
| AC-13.3, AC-15.1 | forced overdue → alert ≤ 35 s; dashboard counts it | `scripts/e2e.sh` |
| AC-11.1, AC-18.2 | check-out → completed; visit in CSV | `scripts/e2e.sh` |
| AC-7.2, AC-7.3, AC-10.1, AC-14.3, NFR-6 | camera/fallback, Allow gating, badge print, TA alert, 375px/dark | manual checklist in [docs/testing/e2e-strategy.md](../../docs/testing/e2e-strategy.md) |

## 10. Alternatives considered
WebSockets (ADR 0003), better-sqlite3 / Postgres (ADR 0002), a UI component library (rejected: plain CSS keeps the bundle small and agents consistent), storing full ID numbers encrypted (rejected: ADR 0005).

## 11. Approval
- [x] Design approved (MVP accepted, 2026-12-08)
