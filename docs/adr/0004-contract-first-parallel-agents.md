# 0004 — Contract-first spec so agents can build in parallel
**Status:** accepted · **Date:** 2026-12-08
**Context:** We wanted the backend, security UI and TA UI built at the same time by separate Claude agents without conflicts.
**Decision:**
1. Write `docs/SPEC.md` (data model, endpoints, exact object shapes) before any feature code.
2. The lead writes all shared client code (api, auth, SSE hook, components, routes, page stubs) first.
3. Each agent owns one folder (`frontend-developer` instances scoped by module, plus `backend-developer`) and never edits shared files; CSS is appended in marked blocks.
4. The lead integrates and runs the E2E flow.
**Consequences:** Three agents ran concurrently in about 5 minutes of wall-clock time, with zero merge conflicts and no "backend not ready" blocking. The cost is that a spec change has to go through the lead.
