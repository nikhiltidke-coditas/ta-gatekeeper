# GateKeeper — Plan

## Problem
TA runs on-site interviews. Security has to verify each candidate's identity before letting them in, and both teams need to know who is inside, for how long, and when time is up.

## Goals (MVP)
1. Security captures a face photo and an ID photo, validates the ID number, and allows or denies entry.
2. Track in-time and out-time per visit.
3. Alert before time runs out and when a visit is overdue, and allow extensions.
4. Recommended extras: roles, scheduling with CSV import, QR badge, quick checkout, TA live board, no-show tracking, reports with CSV export, audit log, evacuation list, admin settings.

## Architecture
```
 Browser (React + Vite :5173)                     Server (Express :4000)
 ┌──────────────────────────────┐  /api (proxy)   ┌───────────────────────────┐
 │ pages/security  pages/ta     │ ──────────────▶ │ routes/* → services.js    │
 │ pages/admin     components/  │                 │ serializers.js            │
 │ useEvents (EventSource) ◀────┼── SSE /events ──│ events.js (SSE hub)       │
 └──────────────────────────────┘                 │ scheduler.js (30s tick)   │
                                                  │ db.js → node:sqlite file  │
                                                  │ data/uploads (photos)     │
                                                  └───────────────────────────┘
```
Details: `docs/architecture/`. Key decisions are recorded in `docs/adr/`.

## How we built it with Claude (parallel agents)
| Phase | Who | Output |
|---|---|---|
| 0. Requirements and design | Lead (main session) + user review | Feature list, stack, `docs/SPEC.md` |
| 1. Shared foundation | Lead | Client shell, `api.js`, auth, SSE hook, shared components, styles |
| 2. Build, in parallel | `backend-developer`, `frontend-developer` (security), `frontend-developer` (ta-admin) | Server; security pages; TA and admin pages |
| 3. Integration | Lead / `test-engineer` | E2E run through the proxy, scheduler fix |

For the next features this is the `/plan` → `/implement` → `/test` → `/review` loop (see CLAUDE.md).

Why it parallelized cleanly: the **contract came first** (SPEC.md), each agent **owned its own folder**, and shared code was written **before** the agents started. No merge conflicts, and no agent waited on another.

## Phases
Each phase is delivered as specs in `specs/` (`/spec` → `/plan` → `/implement`; ADR 0009).

- **Phase 1: MVP** ✅ done: [spec 001](specs/001-mvp-visitor-management/requirements.md)
- **Phase 2: Production readiness** 🔄 in progress: [spec 002](specs/002-production-readiness/requirements.md)
  - ✅ Fail-safe config (`JWT_SECRET` required), CORS allowlist, login rate limit, security headers, forward-only migrations, bootstrap admin with no demo data in production
  - ✅ Claude skills, SDD, spec-driven workflow, ADRs 0006–0009
  - 🔄 Docker + Caddy (HTTPS) on one EC2 VM via Terraform; CI, security scanning and Claude PR review on GitHub (written; need a first green run and a deploy)
- **Phase 3: Data and scale** (future specs)
  - Photo/ID retention policy and auto-purge (DPDP Act)
  - Postgres and object storage (S3) for photos; shared rate-limit/SSE state for more than one instance
- **Phase 4: Product** (future specs)
  - Email or WhatsApp the interviewer on arrival
  - OCR the ID number from the ID photo; face match between the face and ID photos
  - Calendar (Google/Outlook) sync for the schedule
  - Visitor blocklist; candidate pre-registration link

## Out of scope (MVP)
Automated face recognition, ID authenticity checks against government databases, multi-site support.
