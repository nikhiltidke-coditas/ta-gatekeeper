# GateKeeper — Interview Visitor Management

[![CI](https://github.com/nikhiltidke-coditas/ta-gatekeeper/actions/workflows/ci.yml/badge.svg)](https://github.com/nikhiltidke-coditas/ta-gatekeeper/actions/workflows/ci.yml)
[![Security](https://github.com/nikhiltidke-coditas/ta-gatekeeper/actions/workflows/security.yml/badge.svg)](https://github.com/nikhiltidke-coditas/ta-gatekeeper/actions/workflows/security.yml)

GateKeeper helps the Talent Acquisition team and front-desk security run on-site interviews:
- Security verifies each candidate with a **face photo and a validated government ID** before letting them in.
- Every visit is **time-boxed**, with "ending soon" and "overdue" alerts.
- The TA team watches a **live board** and can **extend** visits.

![TA live board](docs/screenshots/07-ta-live-board.png)

## Features

| Area | What it does |
|---|---|
| **ID check at the gate** | A 4-step check-in: confirm details → live face photo → ID type, number and photo → side-by-side review → allow or deny |
| **ID validation** | Format checks for Aadhaar (with the Verhoeff checksum), PAN, Passport, Driving Licence and Voter ID. Only the last 4 digits are stored |
| **Time tracking** | Check-in, expected checkout and actual checkout per visit, with live countdowns |
| **Alerts** | In-app toast, browser notification and beep on arrival, N minutes before the end, and when overdue |
| **Extensions** | +15/30/45/60 min with a required reason, capped per visit, every extension logged |
| **Visitor badge** | Printable photo pass with a QR code. Scan or type the code for quick checkout |
| **Scheduling** | Add or edit candidates, or bulk-import from CSV with per-line error reporting |
| **Reports and audit** | Visit history with CSV export; an audit log of every check-in, denial, extension and checkout |
| **Safety** | Printable evacuation roster of everyone currently on-site |
| **Roles** | `security`, `ta`, `admin`. Each sees only their own screens |

## Screenshots

### Security desk
| Today's arrivals | On-site visitors with countdowns |
|---|---|
| ![Arrivals](docs/screenshots/02-security-arrivals.png) | ![On-site](docs/screenshots/06-security-onsite.png) |

| Check-in: ID validation | Check-in: review and decide |
|---|---|
| ![ID validation](docs/screenshots/03-checkin-id-validation.png) | ![Review](docs/screenshots/04-checkin-review.png) |

| Printable visitor badge | Mobile, dark mode |
|---|---|
| ![Badge](docs/screenshots/05-visitor-badge.png) | <img src="docs/screenshots/12-mobile-dark-onsite.png" alt="Mobile dark mode" width="300"> |

### TA team and admin
| Candidates | Notifications |
|---|---|
| ![Candidates](docs/screenshots/09-ta-candidates.png) | ![Notifications](docs/screenshots/08-notifications.png) |

| Reports | Audit log |
|---|---|
| ![Reports](docs/screenshots/10-ta-reports.png) | ![Audit log](docs/screenshots/11-admin-audit.png) |

> The photos in the screenshots are generated placeholders and the ID card is a sample. No real personal data is shown.

## Setup

### Prerequisites
- **Node.js 22.13 or newer**. The server uses Node's built-in `node:sqlite`, so there is no database to install. Tested on Node 25.
- npm 10+
- A browser with camera access (Chrome, Edge or Safari)

### 1. Clone and install
```bash
git clone https://github.com/nikhiltidke-coditas/ta-gatekeeper.git
cd ta-gatekeeper
npm run install:all        # installs server/ and client/ dependencies
```

### 2. Run
```bash
npm run dev
```
| Service | URL |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:4000 (the web app forwards `/api` requests to it) |

On first start the server creates `server/data/gatekeeper.db` and seeds it with demo users, default settings and **six candidates scheduled for today**.

### 3. Log in
All demo accounts use the password `password123`.

| Role | Email | Lands on |
|---|---|---|
| Security desk | `security@corp.test` | Arrivals |
| TA team | `ta@corp.test` | Live Board |
| Admin | `admin@corp.test` | Everything + Users, Settings, Audit |

### 4. Try the full flow
1. Open two windows (one private) and log in as **TA** in one and **Security** in the other. Allow notifications in the TA window.
2. In the Security window, go to **Arrivals → Check in**, allow the camera and capture a face photo.
3. Choose **Aadhaar**, enter `2341 2341 2346` (you should see ✓) and capture any card as the ID photo.
4. Tick the three checkboxes and click **Allow entry**. The badge opens, and the TA window gets an arrival alert.
5. To see the time alerts quickly, log in as admin, go to **Settings**, and set *Warning minutes* to `60`. The "ends in N min" alert fires within 30 seconds.
6. Use **Extend** to add time, then check out by typing the badge code on **Arrivals**.

Test ID numbers:

| Type | Valid | Invalid |
|---|---|---|
| Aadhaar | `234123412346` | `234123412345` (checksum fails) |
| PAN | `ABCDE1234F` | `ABCD1234F` |
| Passport | `A1234567` | `1234567A` |
| Voter ID | `ABC1234567` | `AB1234567` |
| Driving Licence | `MH-01-20190012345` | `12345` |

### Useful commands
```bash
npm --prefix server run reset    # wipe and re-seed the database (stop the server first)
npm --prefix client run build    # production build of the web app
bash scripts/e2e.sh              # 21-check end-to-end API test (needs `npm run dev` running)
```

### Troubleshooting
| Problem | Fix |
|---|---|
| Camera doesn't start | Webcam access only works on `localhost` or HTTPS. On a tablet over the network, serve the app over HTTPS. The wizard also offers a file upload as a fallback |
| `node:sqlite` not found | Upgrade Node to 22.13 or newer (`node -v`) |
| Port 4000 or 5173 is in use | Stop the other process, or run the server with `PORT=4001 npm --prefix server start` and update the proxy in `client/vite.config.js` |
| Demo candidates are from another day | Reset the DB: stop the app, run `npm --prefix server run reset`, then start it again |
| No browser notifications | Allow notifications for `localhost:5173` in the browser's site settings. In-app toasts still work |

## Deployment

Production runs on **one AWS EC2 VM** with Docker Compose: Caddy (automatic HTTPS) → nginx (web app) → Node API, with SQLite and photos on a Docker volume (ADR 0007).

```bash
# Try the production images locally (http://localhost:8080)
cp infra/.env.example infra/.env     # set JWT_SECRET (openssl rand -hex 32), ADMIN_EMAIL, ADMIN_PASSWORD
docker compose -f infra/docker-compose.yml -f infra/docker-compose.local.yml up --build
```

| Step | How |
|---|---|
| Create the VM | `infra/terraform` → `terraform apply`, then point your domain's DNS at the Elastic IP |
| Release | Push a `vX.Y.Z` tag (the `release` skill does this) → `release.yml` builds images to GHCR and deploys |
| Roll back | `infra/scripts/deploy.sh <previous-tag>` on the VM |
| Back up | `infra/scripts/backup.sh` (nightly cron; optional S3 copy) |

In production the server refuses to start without a 32+ character `JWT_SECRET`, creates only the admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD`, and seeds no demo data. All env vars are listed in [docs/SPEC.md](docs/SPEC.md#runtime-configuration); the full runbook is in [infra/README.md](infra/README.md).

## CI/CD and security
| Workflow | Runs on | Checks |
|---|---|---|
| `ci.yml` | every PR, main | oxlint, build, 21-check e2e on a fresh stack, Docker builds |
| `security.yml` | every PR, main, weekly | CodeQL, Semgrep (+ project rules in `.semgrep.yml`), gitleaks, npm audit, dependency review, Trivy (files, Terraform, images) |
| `claude-review.yml` | every PR, `@claude` | Claude reviews the change against `CLAUDE.md`, the rules and the spec |
| `release.yml` | `vX.Y.Z` tags | images to GHCR with SBOM/provenance → deploy to production (approval required) |

Dependabot keeps npm, Actions, Docker and Terraform up to date. Branching, commits and releases follow GitHub Flow; see [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Tech stack
- **Web app:** React 19, Vite 8, react-router 7, qrcode.react, and plain CSS with light and dark themes
- **Server:** Node.js, Express 5, `node:sqlite`, JWT login with bcrypt-hashed passwords, and Server-Sent Events for live updates
- **Docs:** API contract in [docs/SPEC.md](docs/SPEC.md); design in [docs/architecture/](docs/architecture/overview.md); decisions in [docs/adr/](docs/adr/README.md)

## Project structure (Claude Code)
```
CLAUDE.md  PLAN.md  TASKS.md          # project guide · roadmap · task roll-up
.claude/agents/    architect, backend-developer, frontend-developer, test-engineer, code-reviewer
.claude/commands/  /spec  /plan  /implement  /test  /review  /status
.claude/skills/    add-endpoint, add-page, add-id-type, db-migration, security-audit,
                   privacy-check, release, refresh-screenshots, write-adr
.claude/rules/     coding-standards, testing, architecture
specs/             NNN-feature/{requirements,design,tasks}.md   # spec-driven development
docs/SDD.md        software design document (architecture, data, security, privacy, ops, traceability)
docs/SPEC.md       API + data contract · docs/adr/ decisions · docs/architecture/ · docs/testing/
infra/             Dockerfiles, Compose + Caddy, Terraform (EC2), deploy/backup scripts
.github/           CI, security scanning, Claude PR review, release, Dependabot, templates
scripts/e2e.sh     21-check end-to-end runner
server/  client/   code, each with its own CLAUDE.md
```
Feature loop: `/spec <feature>` → approve requirements → `/plan` → approve design → `/implement` → `/test` → `/review`.

## Status
- **Spec 001, MVP:** done.
- **Spec 002, production readiness:** in progress (20 of 28 tasks). Hardening, migrations, skills, the SDD, CI, security scanning and branch protection are done. The first deploy and release are next; see [TASKS.md](TASKS.md).
