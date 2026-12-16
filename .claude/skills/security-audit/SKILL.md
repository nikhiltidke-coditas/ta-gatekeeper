---
name: security-audit
description: Runs a GateKeeper security audit - local scanners when installed (gitleaks, semgrep with .semgrep.yml, npm audit for server and client, trivy fs) plus a manual checklist from .claude/rules (role guards on every route, photos only via auth routes, no full ID numbers, JWT_SECRET required in production, CORS, login rate limit) - and outputs a findings table by severity. Use when asked for a "security audit", "security scan", "check for vulnerabilities/secrets", before a release, or after changes to auth, routes, uploads or dependencies.
---

# Security audit

Rules being audited (don't restate): `.claude/rules/coding-standards.md` (Server, Privacy),
`.claude/rules/architecture.md`, `server/CLAUDE.md` (Rules). Runtime config contract:
`server/src/config.js`. Read-only: report, don't fix unless asked. For personal-data handling run the
`privacy-check` skill as well.

## 1. Scanners (skip any that is not installed; say "not run" - never claim a pass you didn't run)
Same tools and gates as CI in `.github/workflows/security.yml`:
```bash
command -v gitleaks && gitleaks dir --config .gitleaks.toml --redact --exit-code 1 .     # CI also: gitleaks git (history)
command -v semgrep  && semgrep scan --config p/javascript --config p/nodejsscan --config p/secrets \
                        --config .semgrep.yml --severity ERROR --error .
npm --prefix server audit --omit=dev --audit-level=high
npm --prefix client audit --omit=dev --audit-level=high
command -v trivy    && trivy fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL .
```
If `.gitleaks.toml` / `.semgrep.yml` are missing, run without `--config <file>` and note it.
CI-only checks with no local equivalent: CodeQL, dependency-review, trivy image scan.

## 2. Manual checklist
1. **Role guards** - `bash .claude/skills/security-audit/route-guards.sh` lists public mounts,
   handlers without `requireRole`, and static serving. Compare every listed handler with the Roles
   column in `docs/SPEC.md` → Endpoints: only `public`/`any` endpoints may appear. Any
   POST/PUT/PATCH/DELETE in the list needs a reason (e.g. `/api/id/validate`, own notifications).
2. **Auth boundary** - in `server/src/index.js`, only `/api/health` and `/api/auth` are above
   `app.use('/api', requireAuth)`; the `/api` 404 handler is last.
3. **Photos** - served only by `sendImage()` in `server/src/routes/visits.js` (`path.basename`, auth'd,
   `Cache-Control` not public); no `express.static` on `data/`; client uses `tokenUrl()`
   (`grep -rn -A1 "photo_url" client/src` → every `src`/`href` wraps it in `tokenUrl()`).
4. **ID numbers** - only `maskId` output is stored/returned/logged
   (`grep -rn "idNumber" server/src` → validate + check-in input only).
5. **JWT_SECRET** - `NODE_ENV=production` without a ≥32-char `JWT_SECRET` must exit
   (`server/src/config.js`). Check: `NODE_ENV=production node server/src/config.js; echo $?` → non-zero.
   Token TTL in `server/src/auth.js`; `?token=` accepted only for SSE/images/downloads.
6. **CORS** - `CORS_ORIGIN` allow-list; production default is no CORS (`config.corsOrigins`,
   `server/src/index.js`). Never `cors()` with no options.
7. **Rate limit** - failed logins limited per IP+email (`server/src/security.js`, `LOGIN_RATE_LIMIT`);
   after `LOGIN_RATE_LIMIT` (default 10) failures the next login is refused with 429 until the window resets. `TRUST_PROXY` only when behind the Caddy proxy (`infra/`).
8. **Input** - prepared statements only (`grep -rn "prepare(\`" server/src` and check no `${` builds SQL
   from input; `VISIT_SELECT` / WHERE-array patterns are fine); uploads via `saveDataUrlImage`
   (`server/src/utils.js`: images only, size cap); JSON body limit in `index.js`.
9. **Headers / errors** - `securityHeaders` applied; `x-powered-by` disabled; 5xx returns a generic
   message without stack (`index.js` error handler).
10. **Secrets & demo data** - no secrets in repo or `infra/` tfvars; demo users not seeded in production (`seed()` in `server/src/db.js`).

## 3. Output
Findings most severe first:
```
| Severity | Area | Finding | Evidence (file:line / tool) | Fix |
|---|---|---|---|---|
| High | Role guard | POST /api/x has no requireRole | server/src/routes/x.js:12 | add requireRole('ta') |
| Info | Scanner | trivy not installed | - | covered by CI trivy-fs |
```
Severity: **Critical** (auth bypass, secret leaked, full ID exposed) · **High** (missing role guard,
photo without auth, high/critical CVE in prod deps) · **Medium** (weak config default, missing header)
· **Low** · **Info** (scanner not run, accepted risk). End with a scanner table: tool → PASS / FAIL / not run.

## Verify
- Each scanner line shows its actual exit status; each manual item cites file:line.
- `bash scripts/e2e.sh` still contains a passing "role guard ... (403)" and "photo blocked without token" step.
