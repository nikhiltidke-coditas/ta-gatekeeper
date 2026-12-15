# System design

## Components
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

## Data model
`users`, `candidates`, `visits`, `extensions`, `notifications`, `audit_log`, `settings`. Full columns are in [SPEC.md](../SPEC.md#data-model-sqlite).

### Candidate status
`scheduled` → `checked_in` → `checked_out`; `scheduled` → `denied` | `no_show` | `cancelled`; `no_show` → `denied`. Invalid transitions return 409.

### Visit lifecycle
`active` (check-in sets `expected_out_at = now + duration`) → `completed` (check-out). An extension adds minutes to `max(expected_out_at, now)` and resets the warned/overdue flags, up to `max_extensions` per visit.

## Real-time
- Every mutation calls `emitVisit` / `emitCandidate` → SSE to all connected clients.
- User-facing events go through `notify()`, which inserts into `notifications` and pushes over SSE. The client shows a toast, a browser notification and a beep (arrival, warning, overdue).
- The scheduler ticks every 30s: when `warning_minutes` before the end are reached it sends `time_warning`; at the end it sends `overdue` (an already-overdue visit gets only `overdue`).

## Security model (MVP)
- JWT in the `Authorization` header, or `?token=` for img, EventSource and downloads.
- Role guard per route; `admin` passes every guard.
- Passwords are hashed with bcrypt. Only the last 4 digits of an ID number are stored. Photos are served only through auth'd routes; uploads must be images of 7MB or less.
- Deferred hardening: see PLAN.md Phase 2.

## Scaling path
Postgres instead of SQLite; S3 for photos; Redis pub/sub so SSE works across instances; the scheduler as a single leader or a queue job.
