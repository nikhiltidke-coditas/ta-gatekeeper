# E2E strategy

## Layers
| Layer | Tool | Gate |
|---|---|---|
| Static | `oxlint` on `client/src` | no errors |
| Build | `vite build` | must succeed |
| API end-to-end | `scripts/e2e.sh` (curl through the Vite proxy) | every step passes |
| Manual UI | browser checklist below | before a demo or release |

## `scripts/e2e.sh` covers (21 checks)
| Area | Checks |
|---|---|
| Auth | TA and security login · security cannot create candidates (403) |
| Candidates | create · CSV import (1 created, 1 line error) |
| ID | valid Aadhaar is accepted and masked · bad checksum is rejected · only the masked number is stored |
| Check-in | visit and badge issued · double check-in refused |
| Photos | served with token (200 image/*) · blocked without token (401) |
| Visit | badge lookup · extend +30 · forced overdue → scheduler alert ≤35s · dashboard counts overdue · check-out |
| Reports | visit appears in the CSV export |
| Hardening | health reports `version` · security headers · photos `no-store` · login 429 after 10 failures |

Requires the stack to be running (`npm run dev`) against a fresh DB (`npm --prefix server run reset`, then restart).

## Manual UI checklist
- [ ] Camera capture and retake work on the desk device; the file fallback works when permission is denied
- [ ] Invalid Aadhaar shows ✗ and blocks Next
- [ ] Allow entry stays disabled until all three checkboxes are ticked
- [ ] The badge prints on one page with a scannable QR
- [ ] The TA window gets the arrival toast and browser notification while Security checks someone in
- [ ] Warning and overdue alerts appear (set warning_minutes high in Settings to test quickly)
- [ ] Layout works at 375px width and in dark mode

## Manual production checklist (spec 002)
- [ ] `NODE_ENV=production` with no or a short `JWT_SECRET` refuses to start with a clear `[config] FATAL` message
- [ ] A production start with `ADMIN_EMAIL`/`ADMIN_PASSWORD` creates exactly one admin and no demo data
- [ ] `docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml up --build` serves the app on http://localhost:8080 and live updates arrive
- [ ] On the VM: HTTPS certificate issued, the tablet camera works, and `/api/health` shows the deployed version
- [ ] `infra/scripts/backup.sh` produces a tarball, and restoring it into a fresh volume brings back the visits and photos
- [ ] Rollback: `infra/scripts/deploy.sh <previous-tag>` returns to the previous version

## CI
Every pull request and push to `main` runs the gates above in GitHub Actions (`.github/workflows/ci.yml`, Node 24):

| Job | What it does | Fails on |
|---|---|---|
| `Lint and build` | `npm ci` in `server/` and `client/`, `npx oxlint src` in `client/`, `npm run build`; uploads `client/dist` as the `client-dist` artifact | any oxlint error (warnings are only reported), build failure |
| `E2E (scripts/e2e.sh)` | fresh DB (`server/data` removed), starts the API and Vite as `npm run dev` does, waits up to 60s for `http://localhost:5173/api/health`, runs `bash scripts/e2e.sh` (about 35s of that is the scheduler wait) | any failed check; server and client logs are printed in the job output |
| `Docker build (server/client)` | builds `infra/docker/{server,client}.Dockerfile` with Buildx and the GHA cache, no push | build failure; skipped while a Dockerfile does not exist |

Security scanning runs separately in `.github/workflows/security.yml` (see `SECURITY.md`). Newer pushes to the same branch cancel a running CI.

Recommended required status checks for `main` (branch protection): `Lint and build`, `E2E (scripts/e2e.sh)`, `Docker build (server)`, `Docker build (client)`, plus the security jobs `CodeQL`, `Semgrep`, `Gitleaks`, `npm audit (server)`, `npm audit (client)`, `Dependency review`, `Trivy filesystem (vuln, secret, misconfig)`.

To reproduce the e2e job locally: `npm --prefix server run reset && npm run dev`, then in a second terminal `bash scripts/e2e.sh`.
