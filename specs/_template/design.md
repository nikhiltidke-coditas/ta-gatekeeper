# NNN — <Feature title>: Design

**Status:** draft · **Spec:** NNN · **Updated:** YYYY-MM-DD
**Requirements:** [requirements.md](requirements.md) (must be `approved` before this is written)

## 1. Overview
One paragraph: the approach, and which modules change (server, security UI, TA/admin UI, shared shell, infra, CI, docs).

## 2. Contract changes (`docs/SPEC.md`)
The exact diff, written so it can be pasted. Prefer backwards-compatible additions.

```diff
 | GET | /api/example | any | … |
+| POST | /api/example | ta,admin | `{field}` → Example |
```

New or changed object shapes, roles, error codes (400 validation · 403 role · 404 missing · 409 invalid transition · 429 rate limited).

## 3. Data model and migration
- New tables or columns, with types and defaults.
- Migration file: `server/src/migrations/NNN-<name>.sql` (forward-only; never edit an applied migration).
- Backfill and compatibility with existing rows.
- PII class of every new column (SDD §5.5) and its retention.

## 4. Server design
Routes, services, serializer changes, scheduler changes, audit actions, notifications and SSE events emitted (`notification` / `visit` / `candidate`, or a new one).

## 5. UI design
Per screen: route, owner module, what changes, states (loading, error, empty, busy), 375px and dark mode, accessibility notes. List the **shared-shell changes** (`App.jsx`, `api.js`, `auth.jsx`, `useEvents.js`, `components/`) the lead makes before agents start.

## 6. Security and privacy
- Threats introduced or changed (STRIDE row additions for SDD §7).
- Controls: role guards, input validation, rate limits, headers.
- Privacy: consent, minimisation, masking, retention (SDD §8).

## 7. Operations
New env vars (add to SDD §11 config table), deploy or migration steps, rollback notes, observability (logs, audit, health).

## 8. Decisions
| ADR | Title | Status |
|---|---|---|
| NNNN | … | proposed |

## 9. Test plan
| AC | How verified | Where |
|---|---|---|
| AC-n.1 | e2e step (happy path) | `scripts/e2e.sh` |
| AC-n.2 | e2e step (negative: 400/403/409) | `scripts/e2e.sh` |
| AC-n.3 | manual UI check | `docs/testing/e2e-strategy.md` checklist |

## 10. Alternatives considered
What else was possible and why it lost.

## 11. Approval
- [ ] Design approved by the user (date, name)
