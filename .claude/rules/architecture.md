# Architecture rules

- **Contract first.** `docs/SPEC.md` is the source of truth for endpoints, fields, roles and shapes. Change it (via `/plan` and the `architect` agent) before code.
- **Module ownership.** One owner per file (see the module table in `CLAUDE.md`). Parallel agents never edit the same file; the shared shell is changed by the lead before agents start.
- **Boundaries.** Routes stay thin → `services.js` for side effects → `serializers.js` for output. The client reaches the server only through `/api` (Vite proxy in dev).
- **Real-time.** Server → client push uses SSE (`/api/events`) only; no polling except a slow safety re-fetch.
- **Duplication on purpose.** ID validation exists in both `server/src/idValidation.js` (authoritative) and `client/src/idValidation.js` (instant feedback). Change both together.
- **Decisions.** Record dependency or architecture choices as an ADR in `docs/adr/`.
