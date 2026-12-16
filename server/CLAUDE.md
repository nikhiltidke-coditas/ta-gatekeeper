# server/ — API module

Express 5 + built-in `node:sqlite`, CommonJS, port 4000. Contract: `../docs/SPEC.md`.

## Layout
| File | Responsibility |
|---|---|
| `src/index.js` | App setup (trust proxy, security headers, CORS), JSON limit (15mb for photos), `/api/health`, router mounting, error handler |
| `src/config.js` | Reads and validates env vars (below). Required first; exits on unsafe production config |
| `src/db.js` | Opens the DB in `DATA_DIR`, runs migrations, seeds (demo or bootstrap admin), `getSettings()`, `nowIso()` |
| `src/migrate.js` | Forward-only SQL migration runner (`npm run migrate`) |
| `src/migrations/` | `NNN-description.sql` schema files |
| `src/security.js` | Security headers middleware, in-memory login rate limiter |
| `src/reset.js` | `npm run reset`: deletes the DB + uploads in `DATA_DIR`, then migrates and reseeds |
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

## Runtime configuration
Zero config = dev mode, identical to `npm run dev`. All parsing lives in `src/config.js`; never read `process.env` elsewhere.

| Var | Default | Notes |
|---|---|---|
| `PORT` | `4000` | |
| `NODE_ENV` | unset | `production` = strict mode |
| `JWT_SECRET` | random dev secret in `DATA_DIR/.dev-jwt-secret` | **Required** in production, at least 32 chars, or the process exits 1 |
| `CORS_ORIGIN` | dev: `http://localhost:5173`; prod: CORS off | Comma-separated allowlist |
| `TRUST_PROXY` | off | `1`/`true` → `trust proxy = 1` so `req.ip` is the client IP behind Caddy/nginx |
| `DATA_DIR` | `server/data` | Holds `gatekeeper.db` and `uploads/`. `scripts/e2e.sh` relies on the default |
| `SEED_DEMO` | `true` (dev), `false` (prod) | When false, no demo data; `ADMIN_EMAIL` + `ADMIN_PASSWORD` create one admin if no users exist (password at least 12 chars in production) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | unset | Bootstrap admin, see `SEED_DEMO` |
| `LOGIN_RATE_LIMIT` | `10` | Failed logins per (IP + email) per 15 min → 429 + `Retry-After`. A successful login resets the counter. In-memory, per process |

Security headers on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self), …`; photo routes send `Cache-Control: no-store`. `x-powered-by` is disabled.

## Migrations
Schema changes are **forward-only SQL files** in `src/migrations/`, applied automatically at startup (and by `npm run migrate`) in numeric order. Each file runs in its own transaction and is recorded in `schema_migrations(version, name, applied_at)`.

To change the schema:
1. Take the next number: `ls src/migrations` → highest `NNN` + 1, zero-padded to 3 digits.
2. Create `src/migrations/NNN-short-description.sql` (lowercase, hyphens). Plain SQL; several statements are fine.
3. Never edit or renumber a migration that has been merged; fix mistakes with a new one. No down-migrations.
4. Don't put `BEGIN`/`COMMIT` in the file (the runner wraps it). SQLite `ALTER TABLE` is limited: add a column with `ALTER TABLE … ADD COLUMN`; for anything else, create a new table, copy the data, drop, rename.
5. Seed data and default settings stay in code (`seed()` in `db.js`), not in migrations.
6. Update the data model in `docs/SPEC.md`, then verify with `npm run reset` and `bash scripts/e2e.sh`.

`001-initial-schema.sql` uses `CREATE … IF NOT EXISTS`, so DBs created before migrations existed adopt it without changes.

## Commands
`npm run dev` (watch) · `npm start` · `npm run migrate` (apply pending migrations only) · `npm run reset` (wipe + migrate + reseed)
