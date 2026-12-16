---
name: privacy-check
description: DPDP Act oriented privacy review for any GateKeeper change touching personal data (face photos, ID photos, ID numbers, names, phone, email) - checks data minimisation, maskId masking, consent at check-in, access control, retention, PII in logs/audit details and the CSV export, and reports PASS/FAIL per item with file:line. Use when a change adds or exposes personal fields, touches check-in, photos, ID validation, reports/exports, audit or logging, or when asked for a "privacy review", "DPDP check" or "PII check".
---

# Privacy check (DPDP Act)

Baseline rules - cite, don't restate: `.claude/rules/coding-standards.md` (Privacy),
`server/CLAUDE.md` (Rules), `docs/adr/0005-masked-id-storage.md`, `client/src/pages/security/CLAUDE.md`
(consent invariant). Scope: the diff (`git diff`, or the files named) plus the code paths it reaches.
Read-only: report findings, don't fix unless asked.

## Personal data in GateKeeper
| Data | Stored in | Exposed by |
|---|---|---|
| Name, email, phone | `candidates` | Candidate shape, `GET /api/candidates*`, CSV export |
| Face photo, ID photo | `server/data/uploads/` (`visits.photo_file`, `id_photo_file`) | `GET /api/visits/:id/photo`, `/id-photo` (`sendImage` in `server/src/routes/visits.js`) |
| ID number | masked only: `visits.id_number_masked` | Visit shape, audit `details`, CSV `id_masked` |
| Interviewer name/email | `candidates` | Candidate shape, arrival notification, email stub log |

## Checklist - mark each PASS / FAIL / N/A with file:line evidence
1. **Minimisation** - every new field is needed for the stated purpose (gate entry, visit timing,
   audit). No new personal field "just in case"; no DOB, address or ID photo crops beyond what check-in needs.
2. **ID masking** - full numbers live only in memory inside `validateId` → `maskId`
   (`server/src/idValidation.js`). Nothing stores, returns, logs, audits or emits (SSE) `idNumber`.
   `grep -rn "idNumber\|id_number" server/src client/src | grep -v masked` → every hit is the
   validate/check-in input path only.
3. **Consent** - check-in still rejects without `consent === true` (`POST /check-in` in
   `server/src/routes/visits.js`), and the wizard (`client/src/pages/security/CheckIn.jsx`) shows the
   consent checkbox and purpose before "Allow entry". New personal data collected at the gate is covered by that consent text.
4. **Access control** - routes returning personal data are under `requireAuth` and the SPEC roles;
   run `bash .claude/skills/security-audit/route-guards.sh`. Photos never via `express.static`;
   client `<img>`/downloads use `tokenUrl()`. Photo responses are not publicly cacheable.
5. **Retention** - is there a purge for photos/ID photos and old visits? Open item:
   `TASKS.md` → Phase 2 → "Photo/ID retention setting and purge job" (and ADR 0005 Consequences).
   FAIL with that reference until it ships; a change that adds new stored personal data must say how it is purged.
6. **Logs** - no PII in `console.*`: `grep -rn "console\.\(log\|warn\|error\)" server/src`. Known:
   the email stub in `POST /check-in` logs candidate name and interviewer email - flag it if the change touches it.
   Error handler in `server/src/index.js` logs only 5xx errors; make sure request bodies (photos, IDs) are never logged.
7. **Audit details** - `audit(...)` calls carry ids and masked values only:
   `grep -n "audit(" server/src/routes/*.js` and read each `details` object. No data URLs, names, phones or full IDs.
8. **Notifications / SSE** - messages (`notify(...)`) and `broadcast` payloads go to every logged-in
   user; they must not include ID numbers, phone or email.
9. **Export** - CSV columns in `server/src/routes/reports.js` (`COLUMNS`): only `id_masked`, no photo
   paths, role-guarded (`requireRole('ta')`). Flag any new column holding phone/email/ID data and ask whether it is needed.
10. **Client storage** - no personal data in `localStorage`/`sessionStorage` beyond the session
    (`gk_token`, `gk_user` in `client/src/api.js`); camera streams stopped (`Camera.jsx`).
11. **Test data** - samples, screenshots and fixtures use synthetic people and IDs only (README test-ID table).

## Output
```
| # | Item | Result | Evidence (file:line) | Fix |
|---|------|--------|----------------------|-----|
| 2 | ID masking | PASS | server/src/routes/visits.js:73 stores idv.masked | - |
| 5 | Retention | FAIL | TASKS.md:58 purge job still open | ship retention task before prod |
```
Then a one-line verdict: **PASS** (no FAIL) or **FAIL** (list blocking items). Get line numbers with `grep -n`.

## Verify
- Every FAIL has a file:line and a concrete fix; every PASS cites the line that proves it.
- Re-run the greps from items 2, 6 and 7 after any fix; `bash scripts/e2e.sh` still shows "only masked ID stored".
