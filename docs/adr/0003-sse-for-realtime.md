# 0003 — Server-Sent Events for live updates
**Status:** accepted · **Date:** 2026-12-08
**Context:** Alerts (arrival, time warning, overdue) and live boards only need server → client push.
**Decision:** `GET /api/events` SSE stream with `notification`, `visit` and `candidate` events and a 25s heartbeat. Auth is via `?token=`, because EventSource cannot set headers.
**Consequences:** No extra library, and the browser reconnects automatically. The token appears in the URL; acceptable for an internal MVP and revisited in Phase 2 (cookie auth).
