# 0008 — In-house security headers and login rate limiting
**Status:** accepted · **Date:** 2026-12-16
**Context:** Spec 002 needs security headers, a CORS allowlist and login rate limiting. Each dependency adds supply-chain surface that CI must scan and Dependabot must update.
**Decision:** Implement them in `server/src/security.js` (~100 lines): fixed headers (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self)`), `no-store` on photo routes, and an in-memory failed-login counter per (IP + email) with a 15-minute window and `Retry-After`. CORS uses the existing `cors` package, restricted to `CORS_ORIGIN`. Caddy adds HSTS and CSP at the edge.
**Alternatives considered:** `helmet` and `express-rate-limit` (well maintained, but more configuration surface than we use and two more dependencies).
**Consequences:** No new dependencies, and the behaviour is easy to read and test. The rate-limit state is per process and resets on restart; that's acceptable for one instance (ADR 0007), but needs a shared store (e.g. Redis) before scaling out.
