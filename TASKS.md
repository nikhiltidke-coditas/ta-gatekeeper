# Tasks

Legend: `[x]` done · `[ ]` todo · **owner** = agent defined in `.claude/agents/`

## Phase 1 — MVP ✅

### Foundation — owner: lead
- [x] Requirements review with the user, feature list, stack choice
- [x] `docs/SPEC.md`: data model, endpoints, object shapes, roles, timer rules, ID rules
- [x] Scaffold server (Express, node:sqlite) and client (Vite + React + router + qrcode.react)
- [x] Client shell: `api.js`, `auth.jsx`, `useEvents.js`, `App.jsx` routes, Login
- [x] Shared components: Layout, NotificationBell (SSE + browser notification + beep), Countdown, ExtendDialog, StatusPill
- [x] Design tokens and styles (light/dark, print, mobile)

### Backend — owner: `backend-developer`
- [x] Schema, seed (3 users, settings, 6 demo candidates for today)
- [x] JWT auth via Bearer header or `?token=`; role guard
- [x] Candidates CRUD, CSV import, deny, no-show
- [x] ID validation (Verhoeff checksum for Aadhaar, PAN, Passport, DL, Voter ID); masked storage
- [x] Check-in with photos (data URL → file), badge code, check-out, extend (capped)
- [x] SSE hub; notifications; 30-second scheduler (warning and overdue)
- [x] Dashboard stats, CSV report, audit log, users, settings

### Security desk UI — owner: `frontend-developer` (security)
- [x] Arrivals: search, filters, late flag, deny/no-show, badge-code quick checkout
- [x] Check-in wizard: details → face photo → ID (type, number, photo, validation) → review and allow/deny
- [x] Camera component with file fallback; stops tracks on unmount
- [x] Printable badge with QR code and EXPIRED stamp
- [x] On-site list with countdowns, extend, check out, evacuation roster print

### TA + Admin UI — owner: `frontend-developer` (ta-admin)
- [x] Live board: stats, ending-soon/overdue strip, on-site cards, today's timeline
- [x] Candidates: filters, add/edit, cancel, detail with visit history, CSV import with template
- [x] Reports: date range, summary, CSV export
- [x] Admin: users, settings, audit log

### Integration — owner: `test-engineer`
- [x] Run the full flow through the Vite proxy (schedule → import → validate → check-in → photo → badge → extend → overdue → stats → check-out → report → role guard)
- [x] Fix: an already-overdue visit no longer also gets an "ends in 0 min" warning
- [x] Clean up lint warnings in shared code

### Project structure — owner: lead
- [x] CLAUDE.md (root and per module), PLAN.md, TASKS.md
- [x] `.claude/` agents, commands, rules, settings
- [x] `docs/architecture`, `docs/adr` (0001–0005 + template), `docs/testing/e2e-strategy.md`
- [x] `scripts/e2e.sh` as a reusable, self-checking test runner

### README and polish — owner: lead
- [x] README setup steps, test IDs, troubleshooting, screenshots (`docs/screenshots/`)
- [x] Fix: share one SSE connection per tab (`useEvents.js`); one stream per component could use up the browser's 6-connection limit and hang page loads
- [x] Fix: readable text on green/red buttons in dark mode (`--on-solid` token)

## Phase 2 — Hardening (deferred, MVP accepted)
- [ ] Require `JWT_SECRET` env (remove fallback in `server/src/auth.js`) — `backend-developer`
- [ ] Restrict CORS to the app origin — `backend-developer`
- [ ] Rate-limit `/api/auth/login` — `backend-developer`
- [ ] Photo/ID retention setting and purge job — `backend-developer` + `frontend-developer` (ta-admin)
- [ ] Remove demo users in production seed — `backend-developer`
- [ ] HTTPS setup notes for the tablet camera — lead

## Phase 3 — Product
- [ ] Interviewer email/WhatsApp on arrival
- [ ] OCR the ID number from the ID photo
- [ ] Face match between the face and ID photos
- [ ] Calendar sync
- [ ] Visitor blocklist
- [ ] Candidate pre-registration link
