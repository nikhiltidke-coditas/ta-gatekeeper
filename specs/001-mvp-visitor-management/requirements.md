# 001 — MVP visitor management: Requirements

**Status:** done · **Spec:** 001 · **Updated:** 2026-12-16
**Author:** lead + architect (retrospective, written after the MVP shipped on 2026-12-08) · **Approver:** user (MVP accepted)

> This spec is **retrospective**: it records what Phase 1 actually built so that later specs have stable requirement IDs to trace against. The criteria describe the behaviour of the code as of the MVP, including its limits. Where behaviour is a known gap, it is listed in §7 rather than written as a requirement.

## 1. Context
The Talent Acquisition (TA) team runs on-site interviews. Front-desk security must verify each candidate's identity before letting them in, and both teams need to know who is inside, for how long, and when their time is up. Before GateKeeper this was a paper register and phone calls. See [PLAN.md](../../PLAN.md) "Goals (MVP)".

## 2. Goals and non-goals
- **Goals:** ID-verified check-in with face and ID photos; time-boxed visits with warning, overdue and extension; a live view for TA; scheduling (manual and CSV); badge and quick checkout; reports, audit and admin settings.
- **Non-goals:** automated face recognition or face match, OCR, ID authenticity checks against government databases, multi-site, calendar sync, messaging the interviewer (only a console stub), production hardening (spec [002](../002-production-readiness/requirements.md)).

## 3. Actors
| Actor | Uses the system? | Interest |
|---|---|---|
| Security guard (`security`) | Yes, tablet at the desk | Verify identity fast; know who is on-site; evacuation roster |
| TA recruiter (`ta`) | Yes, desktop | Schedule; see arrivals and overruns live; extend; report |
| Admin (`admin`) | Yes | Users, settings, audit; can do everything |
| Candidate | No (subject of the data) | Quick entry; their photos and ID handled lawfully |
| Interviewer | No (named on the candidate) | Know when the candidate arrives (MVP: console email stub only) |

## 4. User stories and acceptance criteria

### FR-1 — Sign-in and session
**Story:** As any staff user, I want to sign in with email and password, so that only staff can use GateKeeper.

| ID | Acceptance criterion |
|---|---|
| AC-1.1 | WHEN a user posts a valid email and password to `/api/auth/login` THE SYSTEM SHALL return a signed JWT (valid 12 h) and `{id,name,email,role}`. |
| AC-1.2 | IF the email or password is missing THEN THE SYSTEM SHALL return 400; IF they don't match a user THEN 401 `Invalid email or password`. |
| AC-1.3 | THE SYSTEM SHALL accept the token as `Authorization: Bearer` on every `/api/*` route except login and health, and as `?token=` (for EventSource, `<img>` and downloads). |
| AC-1.4 | WHEN any API call returns 401 THE SYSTEM SHALL clear the stored session in the browser and go to `/login`. |
| AC-1.5 | THE SYSTEM SHALL store passwords only as bcrypt hashes. |

### FR-2 — Role-based access
**Story:** As an admin, I want each role to see and do only its own work, so that the desk can't edit schedules and TA can't check people in.

| ID | Acceptance criterion |
|---|---|
| AC-2.1 | THE SYSTEM SHALL support exactly the roles `security`, `ta`, `admin`, and `admin` SHALL pass every role guard. |
| AC-2.2 | IF an authenticated user calls a route outside their role THEN THE SYSTEM SHALL return 403 (role matrix in [docs/SDD.md §6.3](../../docs/SDD.md#63-authentication-and-role-matrix)). |
| AC-2.3 | WHEN a user signs in THE SYSTEM SHALL land them on their home screen (`security` → Arrivals, `ta`/`admin` → Live Board) and SHALL hide navigation and routes for other roles. |

### FR-3 — Candidate scheduling
**Story:** As a TA recruiter, I want to add, edit and cancel scheduled candidates, so that the desk knows who is expected.

| ID | Acceptance criterion |
|---|---|
| AC-3.1 | WHEN `ta` creates a candidate with a name and a valid `scheduled_at` THE SYSTEM SHALL store it with status `scheduled` and `duration_minutes` (5..480, default from settings). |
| AC-3.2 | IF the name is missing, an email is malformed, `scheduled_at` is not a date, or duration is outside 5..480 THEN THE SYSTEM SHALL return 400 with a message. |
| AC-3.3 | WHEN anyone lists candidates THE SYSTEM SHALL filter by `date` (local day), comma-separated `status` and free-text `q` (name, email, phone, position, interviewer) and sort by `scheduled_at`. |
| AC-3.4 | WHEN `ta` cancels (DELETE) a candidate THE SYSTEM SHALL set status `cancelled`; IF the candidate is `checked_in` THEN 409. |
| AC-3.5 | WHEN `ta` patches `status` THE SYSTEM SHALL only allow `scheduled` or `cancelled` and SHALL refuse (409) while `checked_in`. |

### FR-4 — CSV import
**Story:** As a TA recruiter, I want to import a day's schedule from CSV, so that I don't type 20 candidates by hand.

| ID | Acceptance criterion |
|---|---|
| AC-4.1 | WHEN `ta` posts `{csv}` whose header contains at least `name` and `scheduled_at` THE SYSTEM SHALL create one candidate per valid row and return `{created, errors:[{line, error}]}`. |
| AC-4.2 | IF a row fails validation THEN THE SYSTEM SHALL skip only that row and report its line number; valid rows are still created. |
| AC-4.3 | THE SYSTEM SHALL parse quoted fields (RFC 4180-style), ignore blank lines and a UTF-8 BOM. |
| AC-4.4 | THE SYSTEM SHALL offer a downloadable CSV template in the import dialog. |

### FR-5 — Government ID validation
**Story:** As a security guard, I want instant feedback on whether an ID number is well-formed, so that typos are caught at the desk.

| ID | Acceptance criterion |
|---|---|
| AC-5.1 | THE SYSTEM SHALL validate `aadhaar` (12 digits, first 2–9, Verhoeff checksum, spaces allowed), `pan`, `passport`, `driving_license` (dashes ignored), `voter_id` and `other` (≥ 4 characters) per the rules in [docs/SPEC.md](../../docs/SPEC.md). |
| AC-5.2 | WHEN the guard types an ID number THE SYSTEM SHALL show valid/invalid immediately from the client copy of the rules, and confirm with `POST /api/id/validate` before allowing entry. |
| AC-5.3 | THE SYSTEM SHALL keep `server/src/idValidation.js` (authoritative) and `client/src/idValidation.js` behaviourally identical. |

### FR-6 — Masked ID storage
**Story:** As the data protection owner, I want only the last 4 digits of an ID number stored, so that a breach can't leak full Aadhaar numbers.

| ID | Acceptance criterion |
|---|---|
| AC-6.1 | THE SYSTEM SHALL store, return, audit and export only the masked number (all but the last 4 characters replaced by `X`). |
| AC-6.2 | THE SYSTEM SHALL never write the full ID number to the database, logs or audit details. |

### FR-7 — ID-verified check-in
**Story:** As a security guard, I want a step-by-step check-in with a face photo and an ID photo, so that every entry is verified the same way.

| ID | Acceptance criterion |
|---|---|
| AC-7.1 | THE SYSTEM SHALL guide the guard through four steps: confirm details → face photo → ID (type, number, photo, validation) → side-by-side review. |
| AC-7.2 | WHILE the camera is unavailable or permission is denied THE SYSTEM SHALL offer a file/camera-capture input as a fallback. |
| AC-7.3 | THE SYSTEM SHALL keep "Allow entry" disabled until both photos exist, the server has validated the ID, and the name-match, face-match and consent boxes are ticked. |
| AC-7.4 | WHEN check-in is posted with both photos (JPEG/PNG data URLs ≤ 7 MB, magic bytes checked), a valid ID, `nameMatchConfirmed: true` and `consent: true` THE SYSTEM SHALL create an `active` visit with a unique 8-character badge code, `expected_out_at = now + duration`, set the candidate `checked_in`, and audit `check_in`. |
| AC-7.5 | IF the candidate is `checked_in`, `denied` or `cancelled`, or already has an active visit THEN THE SYSTEM SHALL return 409; IF a photo, confirmation or consent is missing or the ID is invalid THEN 400; and no photo files SHALL be left behind on failure. |
| AC-7.6 | WHEN a check-in succeeds THE SYSTEM SHALL send an `arrival` notification and log an interviewer email stub to the server console. |
| AC-7.7 | THE SYSTEM SHALL stop camera tracks on capture, step change and unmount. |

### FR-8 — Deny entry
**Story:** As a security guard, I want to deny entry with a reason, so that TA knows why a candidate was turned away.

| ID | Acceptance criterion |
|---|---|
| AC-8.1 | WHEN `security` denies a `scheduled` or `no_show` candidate THE SYSTEM SHALL set status `denied`, audit the reason, and send a `denied` notification. |
| AC-8.2 | IF the candidate is in any other status THEN THE SYSTEM SHALL return 409. |

### FR-9 — No-show
**Story:** As a TA recruiter or guard, I want to mark a candidate as a no-show, so that the day's numbers are right.

| ID | Acceptance criterion |
|---|---|
| AC-9.1 | WHEN `ta` or `security` marks a `scheduled` candidate no-show THE SYSTEM SHALL set status `no_show` and audit it; any other status → 409. |
| AC-9.2 | WHEN a `no_show` candidate arrives late THE SYSTEM SHALL still allow check-in. |
| AC-9.3 | WHILE a `scheduled` candidate's time has passed THE SYSTEM SHALL flag them "Late" on Arrivals. |

### FR-10 — Visitor badge
**Story:** As a security guard, I want a printable badge with photo and QR code, so that visitors are identifiable and checkout is fast.

| ID | Acceptance criterion |
|---|---|
| AC-10.1 | WHEN check-in succeeds THE SYSTEM SHALL open a printable one-page badge with the face photo, name, position, interviewer, times, badge code and a QR code of the badge code. |
| AC-10.2 | WHILE a visit is no longer active (checked out) THE SYSTEM SHALL stamp the badge EXPIRED. |
| AC-10.3 | WHEN anyone looks up `/api/visits/badge/:code` (case-insensitive) THE SYSTEM SHALL return that visit; unknown code → 404. |

### FR-11 — Check-out
**Story:** As a guard or TA recruiter, I want to check a visitor out (also by typing or scanning the badge code), so that the on-site list stays accurate.

| ID | Acceptance criterion |
|---|---|
| AC-11.1 | WHEN `security` or `ta` checks out an active visit THE SYSTEM SHALL set `check_out_at`, visit `completed`, candidate `checked_out`, audit `check_out` with duration, and send `checked_out`. |
| AC-11.2 | IF the visit is not active THEN THE SYSTEM SHALL return 409. |
| AC-11.3 | WHEN the guard enters a badge code on Arrivals THE SYSTEM SHALL find the visit and offer one-click checkout. |

### FR-12 — Time-boxed visits and extensions
**Story:** As a TA recruiter, I want to extend a visit with a reason, so that a longer interview isn't flagged as overdue.

| ID | Acceptance criterion |
|---|---|
| AC-12.1 | WHEN `security` or `ta` extends an active visit by 5..120 minutes THE SYSTEM SHALL set `expected_out_at = max(expected_out_at, now) + minutes`, increment `extensions_count`, record an `extensions` row with reason and user, clear `warned_at` and `overdue_notified_at`, audit `extend`, and send `extended`. |
| AC-12.2 | IF `extensions_count` has reached `max_extensions` THEN THE SYSTEM SHALL return 409; IF minutes are outside 5..120 THEN 400; IF the visit is not active THEN 409. |
| AC-12.3 | THE SYSTEM SHALL offer +15/30/45/60 presets and require a reason in the UI. |

### FR-13 — Warning and overdue alerts
**Story:** As TA and security, we want to be told before a visit ends and when it overruns, so that nobody is left in the building unnoticed.

| ID | Acceptance criterion |
|---|---|
| AC-13.1 | WHILE a visit is active THE SYSTEM SHALL check it every 30 s. |
| AC-13.2 | WHEN `now ≥ expected_out_at − warning_minutes` and no warning was sent THE SYSTEM SHALL send one `time_warning` ("ends in N min") and set `warned_at`. |
| AC-13.3 | WHEN `now ≥ expected_out_at` and no overdue alert was sent THE SYSTEM SHALL send one `overdue` and set `overdue_notified_at`. |
| AC-13.4 | IF a visit is already overdue when first seen THEN THE SYSTEM SHALL send only `overdue`, not a stale "ends in 0 min" warning. |
| AC-13.5 | THE SYSTEM SHALL compute `remaining_seconds` (negative when overdue) and `is_overdue` server-side on every Visit response. |

### FR-14 — Live updates and notifications
**Story:** As any user, I want arrivals and alerts to appear without refreshing, so that the board is always current.

| ID | Acceptance criterion |
|---|---|
| AC-14.1 | THE SYSTEM SHALL push `notification`, `visit` and `candidate` events over SSE (`/api/events`) to every connected user, with a 25 s heartbeat and a 3 s reconnect hint. |
| AC-14.2 | WHEN any visit or candidate mutation happens THE SYSTEM SHALL broadcast the updated object. |
| AC-14.3 | WHEN a notification arrives THE SYSTEM SHALL show a toast and add it to the bell; WHEN its type is `arrival`, `time_warning` or `overdue` THE SYSTEM SHALL also beep and show a browser notification if permitted. |
| AC-14.4 | THE SYSTEM SHALL open at most one EventSource per browser tab, shared by all components. |
| AC-14.5 | WHEN a user marks one or all notifications read THE SYSTEM SHALL persist it (MVP: read state is global, not per user). |

### FR-15 — TA live board
**Story:** As a TA recruiter, I want a live board, so that I see today's status at a glance.

| ID | Acceptance criterion |
|---|---|
| AC-15.1 | THE SYSTEM SHALL show today's stats: scheduled (excluding cancelled), checked in now, completed, overdue now, denied, no-show, average visit minutes. |
| AC-15.2 | THE SYSTEM SHALL show an ending-soon/overdue strip, on-site cards with countdowns and extend/check-out, and today's timeline. |
| AC-15.3 | WHILE the page is open THE SYSTEM SHALL update from SSE and re-fetch every 60 s as a safety net. |

### FR-16 — On-site list and evacuation roster
**Story:** As a security guard, I want a list of everyone on-site, so that I can manage overruns and print a roster in an emergency.

| ID | Acceptance criterion |
|---|---|
| AC-16.1 | THE SYSTEM SHALL list active visits sorted by expected end with countdowns, extend and check-out. |
| AC-16.2 | WHEN the guard prints THE SYSTEM SHALL produce an evacuation roster of current visitors. |

### FR-17 — Candidate detail and visit history
| ID | Acceptance criterion |
|---|---|
| AC-17.1 | WHEN anyone opens a candidate THE SYSTEM SHALL return the candidate plus all its visits, newest first. |
| AC-17.2 | WHEN anyone opens a visit THE SYSTEM SHALL return it with its extensions (minutes, reason, who, when). |

### FR-18 — Reports and CSV export
**Story:** As a TA recruiter, I want a date-range report with CSV export, so that I can share interview-day numbers.

| ID | Acceptance criterion |
|---|---|
| AC-18.1 | WHEN `ta` picks a date range THE SYSTEM SHALL list visits checked in within it with a summary. |
| AC-18.2 | WHEN `ta` exports THE SYSTEM SHALL download `visits.csv` with candidate, email, position, interviewer, times, duration, extensions, ID type, masked ID and status, with CSV escaping. |

### FR-19 — Audit log
| ID | Acceptance criterion |
|---|---|
| AC-19.1 | THE SYSTEM SHALL write an `audit_log` row (user, action, entity, id, JSON details, time) for every mutation: candidate create/import/update/cancel, deny, no_show, check_in, check_out, extend, user_create, settings_update. |
| AC-19.2 | WHEN `admin` opens the audit log THE SYSTEM SHALL list the latest rows (default 200, max 1000) with the user's name and an action filter. |

### FR-20 — User management
| ID | Acceptance criterion |
|---|---|
| AC-20.1 | WHEN `admin` adds a user with a name, valid unique email, password ≥ 8 characters and a role THE SYSTEM SHALL create it and audit `user_create`. |
| AC-20.2 | IF the email exists THEN 409; IF any field is invalid THEN 400. |

### FR-21 — Settings
| ID | Acceptance criterion |
|---|---|
| AC-21.1 | THE SYSTEM SHALL let `admin` set `warning_minutes` (1..120, default 10), `default_duration` (5..480, default 60) and `max_extensions` (0..20, default 3), and audit the change. |
| AC-21.2 | WHEN settings change THE SYSTEM SHALL use them on the next scheduler tick and the next check-in or extension. |

### FR-22 — Protected photos
**Story:** As the data protection owner, I want face and ID photos only visible to signed-in staff.

| ID | Acceptance criterion |
|---|---|
| AC-22.1 | THE SYSTEM SHALL store photos under the data directory with random file names and SHALL never serve that directory statically. |
| AC-22.2 | WHEN an authenticated user requests `/api/visits/:id/photo` or `/id-photo` THE SYSTEM SHALL return the image with `Cache-Control: private`; IF there is no valid token THEN 401. |

## 5. Non-functional requirements
NFR-1 … NFR-10 as defined in [docs/SDD.md §3.2](../../docs/SDD.md#32-non-functional-requirements). The MVP met NFR-4 (masked IDs), NFR-6 (375px and dark mode), NFR-7 (tablet camera on localhost) and NFR-9 (zero-infrastructure dev). NFR-2, NFR-3 and NFR-5 were explicitly deferred to spec 002.

## 6. Privacy and data
Collected: candidate name, email, phone, position; face photo; ID photo; ID type and masked number; staff accounts. Classes and retention: [docs/SDD.md §5.5](../../docs/SDD.md#55-data-classification-and-retention). Consent is captured as a mandatory check-in checkbox (not stored as a separate record; implied by the `check_in` audit row). Retention and purge were deferred (see §7).

## 7. Known gaps accepted for the MVP
1. `JWT_SECRET` has a hard-coded fallback; CORS is open; login is not rate-limited (→ spec 002).
2. Demo users with a shared password are always seeded (→ spec 002).
3. No retention or purge of photos (→ future spec, PLAN Phase 2).
4. Notifications' read state is global, not per user.
5. No user deactivation, password change or delete.
6. The token is kept in `localStorage` and appears in URLs for SSE and images (ADR [0003](../../docs/adr/0003-sse-for-realtime.md)).
7. "Today" and date filters use the server's local time zone.

## 8. Approval
- [x] Requirements approved by the user (MVP accepted, 2026-12-08)
