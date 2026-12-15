# server/ — API module

Express 5 + built-in `node:sqlite`, CommonJS, port 4000. Contract: `../docs/SPEC.md`.

## Layout
| File | Responsibility |
|---|---|
| `src/index.js` | App setup, JSON limit (15mb for photos), router mounting, error handler |
| `src/db.js` | Schema, seed data, `getSettings()`, `nowIso()`; creates `data/` and `data/uploads/` |
| `src/auth.js` | JWT sign/verify (Bearer or `?token=`), `requireAuth`, `requireRole` (admin always passes) |
| `src/events.js` | SSE hub: subscribe, broadcast, 25s heartbeat |
| `src/scheduler.js` | 30s tick: `time_warning` / `overdue`. `tick(now)` is exported for tests |
| `src/services.js` | `audit()`, `notify()` (insert + SSE), `emitVisit` / `emitCandidate` |
| `src/serializers.js` | Builds the Visit / Candidate / Notification shapes from SPEC (computed `remaining_seconds`, `is_overdue`, URLs) |
| `src/utils.js` | Date ranges, data-URL → file (images only, 7MB max), CSV parse/escape, badge codes |
| `src/idValidation.js` | ID rules. **Mirror of `client/src/idValidation.js`** |
| `src/routes/*.js` | One router per resource |

## Rules
- Every mutation: write to `audit_log` → `notify()` if user-facing → `emitVisit`/`emitCandidate`.
- Never return or store a full ID number; use `maskId`.
- Photos are served only through auth'd routes, never statically.
- Status transitions are guarded (e.g. deny only from `scheduled`/`no_show`). Return 409 on an invalid transition.

## Commands
`npm run dev` (watch) · `npm start` · `npm run reset` (wipe + reseed)
