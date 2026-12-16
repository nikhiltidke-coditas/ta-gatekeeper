# GateKeeper — Interview Visitor Management (TA team)

Single source of truth for all agents. **Do not change the contract without updating this file.**

## Stack
- `server/` — Node 25, Express 5, CommonJS, built-in `node:sqlite` (`DatabaseSync`), `jsonwebtoken`, `bcryptjs`. Port **4000**. DB file `server/data/gatekeeper.db`. Photos stored in `server/data/uploads/` (never served statically).
- `client/` — React 19 + Vite, `react-router-dom`, `qrcode.react`. Port **5173**, Vite proxies `/api` → `http://localhost:4000`. Plain CSS (`src/styles.css`), no UI framework.

## Roles
- `admin` — everything
- `ta` — Talent Acquisition: manage candidates, live board, extend, reports
- `security` — front desk: check-in (photo + ID), deny, check-out, extend

Seed users (password `password123`): `admin@corp.test`, `ta@corp.test`, `security@corp.test`.

## Data model (SQLite)
```
users(id, name, email UNIQUE, password_hash, role, created_at)
candidates(id, name, email, phone, position, interviewer_name, interviewer_email,
           scheduled_at TEXT ISO, duration_minutes INT DEFAULT 60,
           status TEXT  -- scheduled | checked_in | checked_out | denied | no_show | cancelled
           notes, created_by, created_at, updated_at)
visits(id, candidate_id, badge_code TEXT UNIQUE (8 char upper alnum),
       check_in_at, expected_out_at, check_out_at NULL,
       photo_file, id_photo_file, id_type, id_number_masked,
       checked_in_by, checked_out_by, extensions_count INT DEFAULT 0,
       warned_at NULL, overdue_notified_at NULL,
       status TEXT  -- active | completed)
extensions(id, visit_id, minutes, reason, by_user, created_at)
notifications(id, type, message, visit_id NULL, candidate_id NULL, is_read INT 0, created_at)
  -- type: arrival | time_warning | overdue | extended | checked_out | denied
audit_log(id, user_id, action, entity, entity_id, details TEXT JSON, created_at)
settings(key PRIMARY KEY, value)  -- warning_minutes (default 10), default_duration (60), max_extensions (3)
```
All timestamps are ISO-8601 UTC strings (`new Date().toISOString()`).

## Auth
`POST /api/auth/login {email,password}` → `{token, user:{id,name,email,role}}`. All other `/api/*` routes need `Authorization: Bearer <token>`. SSE and image routes also accept `?token=` (EventSource/img can't set headers). 401 → client logs out. 403 for wrong role.

## Object shapes
```js
Candidate = {id,name,email,phone,position,interviewer_name,interviewer_email,scheduled_at,duration_minutes,status,notes,created_at,updated_at,
             active_visit: Visit|null }   // active_visit included on list & get
Visit = {id,candidate_id,candidate_name,position,interviewer_name,badge_code,check_in_at,expected_out_at,check_out_at,
         id_type,id_number_masked,extensions_count,status,
         photo_url,      // "/api/visits/:id/photo"  (client appends ?token=)
         id_photo_url,   // "/api/visits/:id/id-photo"
         remaining_seconds, // computed server-side at response time; negative = overdue
         is_overdue }
Notification = {id,type,message,visit_id,candidate_id,is_read,created_at}
```
Errors: `{error: "message"}` with 4xx/5xx.

## Endpoints
| Method | Path | Roles | Body / Query → Response |
|---|---|---|---|
| POST | /api/auth/login | public | see above |
| GET | /api/auth/me | any | `{user}` |
| GET | /api/candidates | any | `?date=YYYY-MM-DD&status=&q=` → `Candidate[]` sorted by scheduled_at |
| POST | /api/candidates | ta,admin | Candidate fields → Candidate |
| POST | /api/candidates/import | ta,admin | `{csv}` header: `name,email,phone,position,interviewer_name,interviewer_email,scheduled_at,duration_minutes` → `{created:n, errors:[{line,error}]}` |
| GET | /api/candidates/:id | any | Candidate + `visits: Visit[]` |
| PATCH | /api/candidates/:id | ta,admin | partial → Candidate |
| DELETE | /api/candidates/:id | ta,admin | sets status `cancelled` → `{ok:true}` |
| POST | /api/candidates/:id/deny | security,admin | `{reason}` → Candidate (status denied, notification `denied`) |
| POST | /api/candidates/:id/no-show | ta,security,admin | → Candidate |
| POST | /api/id/validate | any | `{idType,idNumber}` → `{valid, message, masked}` |
| POST | /api/visits/check-in | security,admin | `{candidateId, photo:dataURL, idPhoto:dataURL, idType, idNumber, durationMinutes, nameMatchConfirmed:true, consent:true}` → Visit. Rejects if ID invalid, photos missing, confirmations false, or candidate already checked in/denied/cancelled. Creates `arrival` notification. |
| POST | /api/visits/:id/check-out | security,ta,admin | → Visit (notification `checked_out`) |
| POST | /api/visits/:id/extend | security,ta,admin | `{minutes (5..120), reason}` → Visit. Max `max_extensions`. Resets warned/overdue flags. Notification `extended`. |
| GET | /api/visits/active | any | → `Visit[]` sorted by expected_out_at |
| GET | /api/visits | any | `?from=YYYY-MM-DD&to=YYYY-MM-DD` → `Visit[]` |
| GET | /api/visits/:id | any | Visit + `extensions[]` |
| GET | /api/visits/badge/:code | any | → Visit (for badge/QR scan at checkout) |
| GET | /api/visits/:id/photo, /id-photo | any (token query ok) | image bytes |
| GET | /api/notifications | any | `?unread=1` → `Notification[]` (latest 100) |
| POST | /api/notifications/:id/read, /api/notifications/read-all | any | `{ok:true}` |
| GET | /api/events | any (token query) | SSE. events: `notification` (Notification), `visit` (Visit), `candidate` (Candidate). Heartbeat comment every 25s. |
| GET | /api/dashboard/stats | any | `{scheduled_today, checked_in_now, completed_today, overdue_now, denied_today, no_show_today, avg_visit_minutes_today}` |
| GET | /api/reports/visits.csv | ta,admin | `?from&to&token=` → CSV download |
| GET | /api/audit | admin | `?limit=200` → rows with `user_name` |
| GET/POST | /api/users | admin | list / `{name,email,password,role}` |
| GET/PUT | /api/settings | GET any, PUT admin | `{warning_minutes, default_duration, max_extensions}` |

## Timer / notification engine (server)
Every 30s scan `visits` where status='active':
- `now >= expected_out_at - warning_minutes` and `warned_at` null → notification `time_warning` ("X's visit ends in N min"), set warned_at.
- `now >= expected_out_at` and `overdue_notified_at` null → `overdue`, set overdue_notified_at.
Every notification is inserted AND broadcast over SSE. Every visit/candidate mutation broadcasts `visit`/`candidate`.

## ID validation rules (server `src/idValidation.js`, also mirrored client-side for instant feedback)
- `aadhaar`: 12 digits (spaces allowed), first digit 2-9, Verhoeff checksum
- `pan`: `^[A-Z]{5}[0-9]{4}[A-Z]$`
- `passport`: `^[A-Z][0-9]{7}$`
- `driving_license`: `^[A-Z]{2}[0-9]{2}[0-9A-Z ]{9,13}$` (after removing `-`)
- `voter_id`: `^[A-Z]{3}[0-9]{7}$`
- `other`: length ≥ 4
Store only masked number (all but last 4 replaced by `X`). Never store full ID number.

## Client structure (scaffold provided — owners noted)
```
src/api.js              shared: api(path,{method,body}), tokenUrl(path), auth storage   [scaffold]
src/auth.jsx            AuthProvider, useAuth()                                          [scaffold]
src/useEvents.js        SSE hook: useEvents(handler)                                     [scaffold]
src/components/         Layout, NotificationBell, Countdown, ExtendDialog, StatusPill    [scaffold]
src/idValidation.js     client copy of rules                                             [scaffold]
src/pages/Login.jsx                                                                      [scaffold]
src/pages/security/*    Security desk: Arrivals, CheckIn wizard, OnSite, Badge           [frontend-developer: security]
src/pages/ta/*          TA: Dashboard live board, Candidates (+CSV import), Reports      [frontend-developer: ta-admin]
src/pages/admin/*       Users, Settings, Audit                                           [frontend-developer: ta-admin]
```

## Runtime configuration
The server reads these environment variables (`server/src/config.js`). With none set it runs in dev mode.

| Var | Default | Behaviour |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `NODE_ENV` | unset | `production` enables strict mode |
| `JWT_SECRET` | random dev secret, generated once into `DATA_DIR/.dev-jwt-secret` | Required in production, at least 32 chars; otherwise the server exits with an error |
| `CORS_ORIGIN` | dev: `http://localhost:5173`; production: CORS disabled | Comma-separated allowed origins |
| `TRUST_PROXY` | off | `1` or `true`: trust one reverse proxy so the client IP is used for rate limiting |
| `DATA_DIR` | `server/data` | Directory for `gatekeeper.db` and `uploads/` |
| `SEED_DEMO` | `true` (dev), `false` (production) | When false: no demo users or candidates; if `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set and no users exist, one admin is created (password at least 12 chars in production) |
| `LOGIN_RATE_LIMIT` | `10` | Failed logins allowed per (IP + email) per 15 minutes; then `POST /api/auth/login` returns 429 `{error}` with `Retry-After`. A successful login resets the count |

`GET /api/health` (public) → `{ok:true, version}`, where `version` is the server package version.
Schema changes ship as forward-only SQL migrations in `server/src/migrations/` (see `server/CLAUDE.md`).
