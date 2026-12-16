# 001 — MVP visitor management: Tasks

**Status:** done · **Spec:** 001 · **Updated:** 2026-12-16
**Design:** [design.md](design.md) · **Requirements:** [requirements.md](requirements.md)

Mirrors `TASKS.md` "Phase 1 — MVP". All tasks were completed and verified on 2026-12-08 (README/polish fixes on 2026-12-15).

## Tasks

### 0. Foundation — owner: `lead`
- [x] **T0.1** Requirements review with the user, feature list, stack choice
  - Files: `PLAN.md` · Satisfies: all FRs (scope) · Verify: user sign-off
- [x] **T0.2** `docs/SPEC.md`: data model, endpoints, object shapes, roles, timer rules, ID rules
  - Files: `docs/SPEC.md` · Satisfies: FR-1 … FR-22 (contract) · Verify: architect review
- [x] **T0.3** Scaffold server (Express, node:sqlite) and client (Vite + React + router + qrcode.react)
  - Files: `server/package.json`, `client/package.json`, `client/vite.config.js` · Verify: `npm run dev` starts both
- [x] **T0.4** Client shell: `api.js`, `auth.jsx`, `useEvents.js`, `App.jsx` routes, Login
  - Files: `client/src/{api.js,auth.jsx,useEvents.js,App.jsx,pages/Login.jsx}` · Satisfies: AC-1.4, AC-2.3, AC-14.4
- [x] **T0.5** Shared components: Layout, NotificationBell (SSE + browser notification + beep), Countdown, ExtendDialog, StatusPill
  - Files: `client/src/components/*` · Satisfies: AC-12.3, AC-14.3
- [x] **T0.6** Design tokens and styles (light/dark, print, mobile)
  - Files: `client/src/styles.css` · Satisfies: NFR-6

### 1. Backend — owner: `backend-developer`
- [x] **T1.1** Schema, seed (3 users, settings, 6 demo candidates for today)
  - Files: `server/src/db.js` · Satisfies: AC-21.1
- [x] **T1.2** JWT auth via Bearer header or `?token=`; role guard
  - Files: `server/src/auth.js`, `server/src/routes/auth.js` · Satisfies: AC-1.1 … AC-1.3, AC-1.5, AC-2.1, AC-2.2
- [x] **T1.3** Candidates CRUD, CSV import, deny, no-show
  - Files: `server/src/routes/candidates.js`, `server/src/utils.js` · Satisfies: FR-3, FR-4, FR-8, FR-9, AC-17.1
- [x] **T1.4** ID validation (Verhoeff checksum for Aadhaar, PAN, Passport, DL, Voter ID); masked storage
  - Files: `server/src/idValidation.js`, `server/src/routes/id.js` · Satisfies: FR-5, FR-6
- [x] **T1.5** Check-in with photos (data URL → file), badge code, check-out, extend (capped)
  - Files: `server/src/routes/visits.js` · Satisfies: AC-7.4 … AC-7.6, FR-10, FR-11, FR-12, FR-22, AC-17.2
- [x] **T1.6** SSE hub; notifications; 30-second scheduler (warning and overdue)
  - Files: `server/src/{events.js,services.js,scheduler.js}`, `server/src/routes/notifications.js` · Satisfies: FR-13, AC-14.1, AC-14.2, AC-14.5
- [x] **T1.7** Dashboard stats, CSV report, audit log, users, settings
  - Files: `server/src/routes/{dashboard,reports,audit,users,settings}.js` · Satisfies: AC-15.1, FR-18, FR-19, FR-20, FR-21

### 2. Security desk UI — owner: `frontend-developer:security`
- [x] **T2.1** Arrivals: search, filters, late flag, deny/no-show, badge-code quick checkout
  - Files: `client/src/pages/security/Arrivals.jsx`, `ReasonDialog.jsx` · Satisfies: AC-8.1, AC-9.1, AC-9.3, AC-11.3
- [x] **T2.2** Check-in wizard: details → face photo → ID (type, number, photo, validation) → review and allow/deny
  - Files: `client/src/pages/security/CheckIn.jsx` · Satisfies: AC-5.2, AC-7.1, AC-7.3
- [x] **T2.3** Camera component with file fallback; stops tracks on unmount
  - Files: `client/src/pages/security/Camera.jsx` · Satisfies: AC-7.2, AC-7.7
- [x] **T2.4** Printable badge with QR code and EXPIRED stamp
  - Files: `client/src/pages/security/Badge.jsx` · Satisfies: AC-10.1, AC-10.2
- [x] **T2.5** On-site list with countdowns, extend, check out, evacuation roster print
  - Files: `client/src/pages/security/OnSite.jsx` · Satisfies: FR-16

### 3. TA + Admin UI — owner: `frontend-developer:ta-admin`
- [x] **T3.1** Live board: stats, ending-soon/overdue strip, on-site cards, today's timeline
  - Files: `client/src/pages/ta/Dashboard.jsx` · Satisfies: FR-15
- [x] **T3.2** Candidates: filters, add/edit, cancel, detail with visit history, CSV import with template
  - Files: `client/src/pages/ta/{Candidates,CandidateForm,CandidateDetail,ImportCsv}.jsx` · Satisfies: FR-3, AC-4.4, AC-17.1
- [x] **T3.3** Reports: date range, summary, CSV export
  - Files: `client/src/pages/ta/Reports.jsx` · Satisfies: FR-18
- [x] **T3.4** Admin: users, settings, audit log
  - Files: `client/src/pages/admin/*.jsx` · Satisfies: AC-19.2, FR-20, FR-21

### 4. Integration — owner: `test-engineer`
- [x] **T4.1** Run the full flow through the Vite proxy (schedule → import → validate → check-in → photo → badge → extend → overdue → stats → check-out → report → role guard)
  - Files: `scripts/e2e.sh` · Verify: 17/17 PASS on a fresh DB
- [x] **T4.2** Fix: an already-overdue visit no longer also gets an "ends in 0 min" warning
  - Files: `server/src/scheduler.js` · Satisfies: AC-13.4
- [x] **T4.3** Clean up lint warnings in shared code · Verify: `oxlint` no errors

### 5. Project structure — owner: `lead`
- [x] **T5.1** CLAUDE.md (root and per module), PLAN.md, TASKS.md
- [x] **T5.2** `.claude/` agents, commands, rules, settings
- [x] **T5.3** `docs/architecture`, `docs/adr` (0001–0005 + template), `docs/testing/e2e-strategy.md`
- [x] **T5.4** `scripts/e2e.sh` as a reusable, self-checking test runner

### 6. README and polish — owner: `lead`
- [x] **T6.1** README setup steps, test IDs, troubleshooting, screenshots (`docs/screenshots/`)
- [x] **T6.2** Fix: share one SSE connection per tab (`useEvents.js`) — one stream per component could exhaust the browser's 6-connection limit · Satisfies: AC-14.4
- [x] **T6.3** Fix: readable text on green/red buttons in dark mode (`--on-solid` token) · Satisfies: NFR-6, NFR-8

## Progress
| Owner | Done / total |
|---|---|
| lead | 13 / 13 |
| backend-developer | 7 / 7 |
| frontend-developer:security | 5 / 5 |
| frontend-developer:ta-admin | 4 / 4 |
| test-engineer | 3 / 3 |
