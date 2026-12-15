# 0001 — Initial architecture: React SPA + Express API + SSE
**Status:** accepted · **Date:** 2026-12-08
**Context:** The TA team needs an internal tool for a security desk (tablet with camera) and TA staff (desktop). The MVP must run with zero infrastructure and support live alerts.
**Decision:** Two packages in one repo:
- `client/`: React 19 + Vite SPA, role-guarded routes, plain CSS. The webcam is used through `getUserMedia`.
- `server/`: Express 5 REST API (contract in `docs/SPEC.md`), JWT auth, SSE for push (ADR 0003), a 30s scheduler for time alerts, SQLite storage (ADR 0002), and photos on local disk.
**Consequences:** Simple to run (`npm run dev`), with clear client and server boundaries for parallel agents (ADR 0004). Single-node only; scaling needs Postgres, object storage and a shared pub/sub for SSE (PLAN.md Phase 2).
