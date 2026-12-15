# 0002 — Built-in node:sqlite for the MVP
**Status:** accepted · **Date:** 2026-12-08
**Context:** The MVP must run with zero infrastructure. Native modules (better-sqlite3) can fail to build on new Node versions (we are on Node 25).
**Decision:** Use Node's built-in `node:sqlite` (`DatabaseSync`). The DB file is `server/data/gatekeeper.db`.
**Consequences:** No install or ops cost, and synchronous queries keep the code simple. It is single-node only and the API is marked experimental. Move to Postgres in Phase 2.
