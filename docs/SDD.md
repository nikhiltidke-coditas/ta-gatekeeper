# GateKeeper — Software Design Document

| | |
|---|---|
| **System** | GateKeeper — interview visitor management for the Talent Acquisition (TA) team |
| **Version** | 1.1 (MVP + production readiness, spec 002 in progress) |
| **Updated** | 2026-12-16 |
| **Owner** | `architect` agent, approved by the lead |
| **Status** | Living document. Updated whenever a spec adds requirements or changes the architecture |

Structure loosely follows IEEE 1016 (design viewpoints), kept practical: each section says what is true **now**, and points to the spec or ADR that made it so.

---

## 1. Introduction

### 1.1 Purpose
This document describes how GateKeeper is designed: its context, architecture, data, interfaces, security, privacy, operations and testing. It is the map; [SPEC.md](SPEC.md) is the precise API contract, and the [specs/](../specs/README.md) folders are the change proposals that got us here.

Readers: developers and Claude agents changing the system, reviewers, the operator who deploys it, and anyone assessing it for privacy or security.

### 1.2 Scope
In scope: candidate scheduling, ID-verified check-in with face and ID photos, time-boxed visits with alerts and extensions, live boards, badges, reports, audit, administration, and the deployment and delivery pipeline that runs it.

Out of scope (see [PLAN.md](../PLAN.md)): automated face recognition or matching, OCR, checking IDs against government databases, multi-site, calendar sync, messaging interviewers (stubbed), SSO.

### 1.3 Definitions and acronyms
| Term | Meaning |
|---|---|
| Candidate | A person scheduled for an interview (the visitor) |
| Visit | One physical stay on-site, from check-in to check-out. A candidate can have several |
| Badge code | 8-character upper-case alphanumeric code on the printed badge; also encoded in its QR |
| Masked ID | ID number with all but the last 4 characters replaced by `X` (e.g. `XXXXXXXX2346`) |
| Warning / overdue | Alerts sent `warning_minutes` before the expected end, and at the expected end |
| SSE | Server-Sent Events: one-way server → browser push over HTTP |
| DPDP | India's Digital Personal Data Protection Act, 2023 |
| EARS | Easy Approach to Requirements Syntax ("WHEN … THE SYSTEM SHALL …") |
| FR / NFR / AC | Functional requirement / non-functional requirement / acceptance criterion |
| PII | Personally identifiable information |
| GHCR | GitHub Container Registry |
| SSM | AWS Systems Manager (Session Manager shell access without open SSH) |
| STRIDE | Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege |

More in the [Appendix](#appendix-a-glossary).

### 1.4 References
| Document | What it holds |
|---|---|
| [docs/SPEC.md](SPEC.md) | API and data contract, roles, timer and ID rules, runtime configuration |
| [specs/README.md](../specs/README.md) | Spec-driven workflow; index of specs |
| [specs/001-mvp-visitor-management](../specs/001-mvp-visitor-management/requirements.md) | FR-1 … FR-22 (done) |
| [specs/002-production-readiness](../specs/002-production-readiness/requirements.md) | FR-23 … FR-33 (in progress) |
| [docs/adr/](adr/README.md) | Architecture decision records |
| [docs/architecture/overview.md](architecture/overview.md), [system-design.md](architecture/system-design.md) | Short architecture notes (this SDD supersedes them in depth) |
| [docs/testing/e2e-strategy.md](testing/e2e-strategy.md) | Test layers, e2e checks, manual checklist |
| [PLAN.md](../PLAN.md), [TASKS.md](../TASKS.md) | Roadmap and task board |
| [CLAUDE.md](../CLAUDE.md), [.claude/rules/](../.claude/rules/architecture.md) | Conventions and rules for humans and agents |

---

## 2. System overview and context

### 2.1 Summary
Security at the front desk checks candidates in on a tablet: confirm details, take a live face photo, enter and validate a government ID number and photograph the ID, review side by side, then allow or deny. Allowed visits are time-boxed; the server warns before the end and flags overruns; TA and security can extend or check out. TA watches a live board, schedules candidates (manually or by CSV) and exports reports. Admins manage users, settings and the audit log.

### 2.2 Actors
| Actor | Role in system | Device | Main goals |
|---|---|---|---|
| Security guard | `security` | Tablet with camera at the desk (also phone, 375px) | Verify identity fast, issue badge, track who is on-site, evacuation roster |
| TA recruiter | `ta` | Desktop browser | Schedule and import, live board, extend, check out, reports |
| Admin | `admin` (passes every role guard) | Desktop | Users, settings, audit; everything TA and security can do |
| Candidate | — (data subject) | — | Get in quickly; consent to and trust the handling of their photos and ID |
| Interviewer | — (named on the candidate) | Email (stub) | Know the candidate has arrived |
| Operator | — (outside the app) | Terminal, GitHub, AWS | Deploy, configure, back up, roll back |

### 2.3 Context diagram
```
                          ┌─────────────────────────────────────────────┐
   Candidate ── shows ID ─▶│                                             │
   (data subject)  face    │                                             │
                           │                GateKeeper                   │
   Security guard ◀──────▶ │   check-in · badge · on-site · check-out    │──── console "email" stub ───▶ Interviewer
   (tablet + camera)       │                                             │       (Phase 3: real email/WhatsApp)
                           │   scheduling · live board · reports         │
   TA recruiter ◀────────▶ │                                             │
   (desktop)               │   users · settings · audit                  │
                           │                                             │
   Admin ◀───────────────▶ │                                             │
                           └───────────────┬─────────────────────────────┘
                                           │ images, releases, deploys
         Operator ──▶ GitHub (code, Actions CI, GHCR images) ──▶ AWS EC2 VM (Terraform) ──▶ Let's Encrypt (TLS)
```

### 2.4 Main flow
```
TA schedules / imports ─▶ candidate arrives ─▶ Security: details → face photo → ID (validate) → review
                                                       │ allow                          │ deny
                                                       ▼                                ▼
                               visit active + badge + "arrival" alert          candidate denied + alert
                                                       │
                       scheduler (30 s): "ends in N min" ─▶ "overdue" ─▶ extend (capped) or check out
```

---

## 3. Requirements traceability

### 3.1 Functional requirements
IDs are global and permanent. Acceptance criteria (`AC-n.m`) are in each spec's `requirements.md`. **When a spec adds requirements, the architect adds rows here** (see [specs/README.md](../specs/README.md)).

| ID | Requirement | Spec | Main code | Verified by |
|---|---|---|---|---|
| FR-1 | Sign-in and session (JWT 12 h, 401 → logout) | [001](../specs/001-mvp-visitor-management/requirements.md#fr-1--sign-in-and-session) | `server/src/auth.js`, `routes/auth.js`, `client/src/auth.jsx` | e2e |
| FR-2 | Role-based access (`security`, `ta`, `admin`) | 001 | `requireRole`, `App.jsx` `Guard` | e2e (403) |
| FR-3 | Candidate scheduling: create, edit, cancel, list/filter | 001 | `routes/candidates.js`, `pages/ta/Candidates.jsx` | e2e |
| FR-4 | CSV import with per-line errors | 001 | `routes/candidates.js`, `utils.parseCsv`, `ImportCsv.jsx` | e2e |
| FR-5 | Government ID validation (Aadhaar Verhoeff, PAN, passport, DL, voter ID) | 001 | `idValidation.js` (server + client) | e2e |
| FR-6 | Masked ID storage only | 001 | `maskId`, `routes/visits.js` | e2e |
| FR-7 | ID-verified check-in with face + ID photos, confirmations, consent | 001 | `routes/visits.js`, `CheckIn.jsx`, `Camera.jsx` | e2e + manual |
| FR-8 | Deny entry with reason | 001 | `routes/candidates.js`, `Arrivals.jsx` | manual |
| FR-9 | No-show (and late flag) | 001 | `routes/candidates.js`, `Arrivals.jsx` | manual |
| FR-10 | Printable badge with QR; badge lookup | 001 | `Badge.jsx`, `GET /visits/badge/:code` | e2e + manual |
| FR-11 | Check-out (incl. by badge code) | 001 | `routes/visits.js`, `Arrivals.jsx`, `OnSite.jsx` | e2e |
| FR-12 | Extensions (5..120 min, reason, capped) | 001 | `routes/visits.js`, `ExtendDialog.jsx` | e2e |
| FR-13 | Warning and overdue alerts (30 s scheduler) | 001 | `scheduler.js` | e2e (forced overdue) |
| FR-14 | Live updates and notifications (SSE, toast, beep, browser notification) | 001 | `events.js`, `services.notify`, `useEvents.js`, `NotificationBell.jsx` | e2e + manual |
| FR-15 | TA live board and stats | 001 | `routes/dashboard.js`, `Dashboard.jsx` | e2e (stats) |
| FR-16 | On-site list and evacuation roster | 001 | `OnSite.jsx` | manual |
| FR-17 | Candidate detail and visit history | 001 | `GET /candidates/:id`, `GET /visits/:id`, `CandidateDetail.jsx` | manual |
| FR-18 | Reports and CSV export | 001 | `routes/reports.js`, `Reports.jsx` | e2e |
| FR-19 | Audit log | 001 | `services.audit`, `routes/audit.js`, `Audit.jsx` | manual |
| FR-20 | User management | 001 | `routes/users.js`, `Users.jsx` | manual |
| FR-21 | Settings (warning, default duration, max extensions) | 001 | `routes/settings.js`, `Settings.jsx` | manual |
| FR-22 | Photos only via authenticated routes | 001 | `routes/visits.js` `sendImage` | e2e (401) |
| FR-23 | Env-based configuration that fails safe | [002](../specs/002-production-readiness/requirements.md) | `server/src/config.js` | manual (prod start) |
| FR-24 | Login rate limiting (429 + `Retry-After`) | 002 | `server/src/security.js`, `routes/auth.js` | e2e (planned T6.1) |
| FR-25 | Security headers, restricted CORS, CSP/HSTS at edge | 002 | `security.js`, `index.js`, `infra/caddy/Caddyfile` | e2e + manual |
| FR-26 | Forward-only SQL migrations | 002 | `server/src/migrate.js`, `server/src/migrations/` | manual |
| FR-27 | Production bootstrap admin, no demo data | 002 | `server/src/db.js` seed | manual |
| FR-28 | Containerised HTTPS deployment on one EC2 VM | 002 | `infra/docker/`, `infra/docker-compose.yml`, `infra/terraform/` | manual + CI docker-build |
| FR-29 | Continuous integration (lint, build, e2e, image build, Claude review) | 002 | `.github/workflows/ci.yml`, `claude-review.yml` | GitHub Actions |
| FR-30 | Security scanning (CodeQL, Semgrep, gitleaks, npm audit, dep review, Trivy) | 002 | `.github/workflows/security.yml` | GitHub Actions |
| FR-31 | Tagged release, deploy, rollback, backup | 002 | `.github/workflows/release.yml`, `infra/scripts/` | release dry run |
| FR-32 | Claude skills for repeatable tasks | 002 | `.claude/skills/` | review |
| FR-33 | SDD and spec-driven workflow | 002 | this file, `specs/`, `.claude/commands/` | review |

Planned, not yet specified: photo/ID retention and purge (next spec, §8.4); per-user notification read state; user deactivation and password change; interviewer messaging; OCR and face match (Phase 3).

### 3.2 Non-functional requirements
| ID | Category | Requirement | Target / measure | Status |
|---|---|---|---|---|
| NFR-1 | Performance | API responds fast at desk scale (≤ 200 visits/day, ≤ 30 concurrent users) | p95 < 300 ms for list/mutation endpoints excluding photo upload; SSE delivery < 2 s; alerts ≤ 30 s after the threshold | Met by design (sync SQLite, indexes on `scheduled_at`, `visits.status`); not load-tested |
| NFR-2 | Availability and recovery | Service during office hours on one VM | 99% in office hours; restart on crash (`restart: unless-stopped`, health checks); RPO ≤ 24 h (daily backup), RTO ≤ 1 h (redeploy + restore) | Spec 002 |
| NFR-3 | Security | No default secrets in production; least privilege; throttled login; hardened headers; continuous scanning | See §7; CI gates on high/critical findings | Spec 002 |
| NFR-4 | Privacy (DPDP) | Consent, minimisation, masking, access control, retention, India residency | See §8 | Partial: retention planned |
| NFR-5 | Secure origin | HTTPS everywhere outside `localhost`, required by browsers for the tablet camera | Valid TLS cert, HSTS | Spec 002 |
| NFR-6 | Usability | Works at 375px with no horizontal page scroll, on a tablet and desktop; light and dark; printable badge and roster | Manual checklist | Met (MVP) |
| NFR-7 | Device support | Webcam capture on tablet/desktop via `getUserMedia`, front camera for face, rear for ID; file/capture fallback | Manual checklist | Met (MVP) |
| NFR-8 | Accessibility | Labelled controls, keyboard operable, sufficient contrast in both themes, status not conveyed by colour alone | WCAG 2.1 AA as a target | Partial: labels and `aria-label`s on key controls, contrast fix `--on-solid`; no formal audit |
| NFR-9 | Maintainability | Zero-infrastructure dev (`npm run dev`), no native deps, contract-first, one owner per file | `node:sqlite`, ADR 0002/0004 | Met |
| NFR-10 | Observability | Health endpoint with version, structured audit trail, container logs with rotation, no secrets/PII in logs | §9 | Spec 002 |

---

## 4. Architecture

### 4.1 Logical view
```mermaid
flowchart TB
  subgraph Browser["Browser SPA (React 19)"]
    direction TB
    SHELL["Shared shell<br/>App.jsx routes + Guard · api.js · auth.jsx · useEvents.js · components/"]
    SEC["Security desk module<br/>pages/security"]
    TAUI["TA + Admin module<br/>pages/ta · pages/admin"]
    SEC --> SHELL
    TAUI --> SHELL
  end
  subgraph Server["API server (Express 5, CommonJS)"]
    direction TB
    MW["config · security headers · CORS · JSON 15 MB · requireAuth · requireRole"]
    R["routes/* (thin)"]
    SVC["services.js<br/>audit · notify · emitVisit · emitCandidate"]
    SER["serializers.js<br/>SPEC shapes, remaining_seconds"]
    HUB["events.js SSE hub"]
    SCH["scheduler.js 30 s tick"]
    DB["db.js + migrate.js<br/>node:sqlite DatabaseSync"]
    MW --> R --> SVC
    R --> SER
    SVC --> HUB
    SCH --> SVC
    R --> DB
    SVC --> DB
    SER --> DB
  end
  SHELL -- "REST /api (Bearer)" --> MW
  HUB -- "SSE /api/events (?token=)" --> SHELL
  DB --> FILE[("gatekeeper.db (WAL)")]
  R --> UP[("uploads/ photos")]
```

Layering rules ([.claude/rules/architecture.md](../.claude/rules/architecture.md)): routes stay thin; side effects go through `services.js`; output goes through `serializers.js`; every mutation follows **validate → write → `audit()` → `notify()` (if user-facing) → `emitVisit`/`emitCandidate`**. The client talks to the server only through `/api`.

### 4.2 Module decomposition and ownership
| Module | Path | Responsibility | Owner agent |
|---|---|---|---|
| API server | `server/` | REST API, auth, SSE, scheduler, persistence, migrations, config | `backend-developer` |
| Web shell (shared) | `client/src/*.js(x)`, `client/src/components/` | Routing, guards, API client, session, SSE hook, shared UI, tokens | lead (designed with `architect`) |
| Security desk UI | `client/src/pages/security/` | Arrivals, check-in wizard, camera, on-site, badge | `frontend-developer` (security) |
| TA + Admin UI | `client/src/pages/ta/`, `client/src/pages/admin/` | Live board, candidates, import, reports, users, settings, audit | `frontend-developer` (ta-admin) |
| E2E tests | `scripts/e2e.sh`, `docs/testing/` | API flow tests, manual checklist | `test-engineer` |
| Infrastructure | `infra/` | Images, nginx, Caddy, Compose, Terraform, deploy/backup scripts | lead (infra) |
| CI/CD | `.github/workflows/` | CI, security scanning, Claude review, release | lead (CI) |
| Claude tooling | `.claude/` | Agents, commands, rules, skills | lead; `architect` for spec workflow files |
| Design docs | `docs/SDD.md`, `specs/`, `docs/adr/` | Design, requirements, decisions | `architect` |

Server files: [server/CLAUDE.md](../server/CLAUDE.md). Client shell: [client/CLAUDE.md](../client/CLAUDE.md).

### 4.3 Process (runtime) view
One Node.js process holds everything: the HTTP server, the in-memory SSE client set, the in-memory login limiter and the 30 s scheduler timer. SQLite is used synchronously (`DatabaseSync`, WAL mode, foreign keys on). There is no background worker or queue. This is why the system is **single-instance** (§12).

#### Check-in and live push
```mermaid
sequenceDiagram
  autonumber
  participant TA as TA browser
  participant G as Security tablet
  participant API as Express API
  participant DB as SQLite
  participant HUB as SSE hub
  TA->>API: GET /api/events?token=JWT
  API->>HUB: subscribe(res), retry 3000
  loop every 25 s
    HUB-->>TA: heartbeat comment
  end
  G->>API: POST /api/id/validate {idType, idNumber}
  API-->>G: {valid, message, masked}
  G->>API: POST /api/visits/check-in {photo, idPhoto, idType, idNumber, consent, ...}
  API->>API: validate status, confirmations, ID, images (magic bytes, max 7 MB)
  API->>DB: write both photos to uploads, then BEGIN
  API->>DB: insert visit (masked ID, badge code), candidate to checked_in, audit check_in
  API->>DB: COMMIT
  API->>DB: insert notification arrival
  API->>HUB: broadcast notification
  HUB-->>TA: event notification (toast, beep, browser notification)
  API->>HUB: broadcast visit and candidate
  HUB-->>TA: event visit, event candidate (board updates)
  API-->>G: 201 Visit, then open badge
```

#### Scheduler tick
```mermaid
sequenceDiagram
  autonumber
  participant T as setInterval 30 s
  participant S as scheduler.tick(now)
  participant DB as SQLite
  participant N as services.notify
  participant HUB as SSE hub
  loop every 30 s (and once at start)
    T->>S: tick(Date.now())
    S->>DB: getSettings() warning_minutes
    S->>DB: SELECT active visits JOIN candidates
    alt now >= expected_out_at - warning and warned_at is null
      S->>DB: set warned_at
      opt still before expected_out_at
        S->>N: time_warning "ends in N min"
        N->>DB: insert notification
        N->>HUB: broadcast notification
      end
    end
    alt now >= expected_out_at and overdue_notified_at is null
      S->>DB: set overdue_notified_at
      S->>N: overdue "overdue by N min"
      N->>DB: insert notification
      N->>HUB: broadcast notification
    end
    S->>HUB: emitVisit(id) for every changed visit
  end
```
An extension clears both flags, so the cycle can repeat. Each alert fires once per cycle because the flags are persisted; a restart does not re-send alerts.

#### Client real-time model
`useEvents` keeps **one** `EventSource` per tab shared by all subscribers (browsers allow ~6 HTTP/1.1 connections per origin). Pages apply `visit`/`candidate` events to local state; the TA board also re-fetches every 60 s as a safety net; countdowns tick locally (1 s) from `expected_out_at`.

### 4.4 Deployment view
```mermaid
flowchart LR
  subgraph Users
    TAB["Security tablet"]
    DESK["TA / admin desktop"]
  end
  subgraph AWS["AWS ap-south-1 (Terraform: infra/terraform)"]
    EIP["Elastic IP + DNS A record"]
    subgraph VM["EC2 t3.small, Ubuntu, encrypted gp3, SG 80/443 (+SSH optional), SSM"]
      subgraph Compose["Docker Compose: infra/docker-compose.yml"]
        CADDY["caddy:2<br/>:80 :443 TLS (Let's Encrypt)<br/>HSTS, CSP, headers"]
        NGINX["client: nginx-unprivileged :8080<br/>SPA static + /api proxy<br/>SSE unbuffered"]
        NODE["server: Node 24 :4000<br/>non-root, read-only rootfs"]
        VOL[("volume gatekeeper-data<br/>/data/gatekeeper.db<br/>/data/uploads/")]
      end
      BK["backup.sh (cron)<br/>/opt/gatekeeper/backups"]
    end
    S3[("optional S3 bucket<br/>backups, SSE-AES256")]
  end
  GHCR["GHCR images<br/>ta-gatekeeper-server / -client"]
  TAB -->|HTTPS| EIP
  DESK -->|HTTPS| EIP
  EIP --> CADDY --> NGINX --> NODE --> VOL
  BK --> VOL
  BK --> S3
  GHCR -.->|"docker compose pull via deploy.sh"| Compose
```

| Hop | Responsibility |
|---|---|
| Caddy | TLS termination and renewal, HTTP→HTTPS, HSTS, CSP and other headers, `flush_interval -1` for SSE, access logs off |
| nginx (client image) | Serves the Vite build (immutable `/assets/`, `no-cache` shell), proxies `/api/` (16 MB body) and `/api/events` (no buffering, 1 h timeouts), logs without query strings |
| Node (server image) | API, SSE, scheduler; `NODE_ENV=production`, `TRUST_PROXY=1`, `DATA_DIR=/data`, `SEED_DEMO=false` |
| Volume | The only state: DB + photos. Backed up by `infra/scripts/backup.sh` |

Development stays zero-infrastructure: `npm run dev` runs the API on :4000 and Vite on :5173 with a `/api` proxy. `infra/docker-compose.local.yml` runs the container stack locally.

### 4.5 CI/CD pipeline view
```mermaid
flowchart LR
  DEV["Developer or Claude agent<br/>/spec → /plan → /implement"] --> PR["Pull request"]
  PR --> CI["ci.yml<br/>oxlint · vite build · e2e.sh on fresh stack · docker build x2"]
  PR --> SEC["security.yml<br/>CodeQL · Semgrep · gitleaks · npm audit · dependency review · Trivy fs + image"]
  PR --> CR["claude-review.yml<br/>Claude PR review (auto + @claude)"]
  CI --> MERGE{"merge to main"}
  SEC --> MERGE
  CR --> MERGE
  MERGE --> TAG["git tag vX.Y.Z (release skill)"]
  TAG --> REL["release.yml<br/>build · push GHCR :vX.Y.Z · provenance"]
  REL --> APP{"production environment<br/>reviewer approval"}
  APP --> DEP["SSH: deploy.sh vX.Y.Z on VM<br/>pull · up -d · wait /api/health · smoke test"]
  CRON["weekly cron"] --> SEC
```
Workflow files: [ci.yml](../.github/workflows/ci.yml), [security.yml](../.github/workflows/security.yml), [claude-review.yml](../.github/workflows/claude-review.yml), [release.yml](../.github/workflows/release.yml).

### 4.6 Development workflow view (Claude agents)
Changes follow spec-driven development ([specs/README.md](../specs/README.md)): `/spec` (requirements, review gate) → `/plan` (design + tasks, review gate, SPEC/ADR applied) → `/implement` (parallel agents per owner, tasks ticked) → `/test` → `/review`. Contract-first and one-owner-per-file ([ADR 0004](adr/0004-contract-first-parallel-agents.md)) let the backend and two frontend agents run concurrently without conflicts. Repeatable procedures are encoded as skills in [.claude/skills/](../.claude/skills/): `add-endpoint`, `add-page`, `add-id-type`, `db-migration`, `security-audit`, `privacy-check`, `release`, `refresh-screenshots`, `write-adr`.

---

## 5. Data design

### 5.1 Entity-relationship model
```mermaid
erDiagram
  USERS ||--o{ CANDIDATES : "created_by"
  USERS ||--o{ VISITS : "checked_in_by, checked_out_by"
  USERS ||--o{ EXTENSIONS : "by_user"
  USERS ||--o{ AUDIT_LOG : "user_id"
  CANDIDATES ||--o{ VISITS : "candidate_id"
  VISITS ||--o{ EXTENSIONS : "visit_id"
  CANDIDATES |o--o{ NOTIFICATIONS : "candidate_id"
  VISITS |o--o{ NOTIFICATIONS : "visit_id"
  USERS {
    int id PK
    text name
    text email UK
    text password_hash
    text role "admin, ta, security"
    text created_at
  }
  CANDIDATES {
    int id PK
    text name
    text email
    text phone
    text position
    text interviewer_name
    text interviewer_email
    text scheduled_at
    int duration_minutes
    text status
    text notes
    int created_by FK
  }
  VISITS {
    int id PK
    int candidate_id FK
    text badge_code UK
    text check_in_at
    text expected_out_at
    text check_out_at
    text photo_file
    text id_photo_file
    text id_type
    text id_number_masked
    int extensions_count
    text warned_at
    text overdue_notified_at
    text status "active, completed"
  }
  EXTENSIONS {
    int id PK
    int visit_id FK
    int minutes
    text reason
    int by_user
    text created_at
  }
  NOTIFICATIONS {
    int id PK
    text type
    text message
    int visit_id
    int candidate_id
    int is_read
    text created_at
  }
  AUDIT_LOG {
    int id PK
    int user_id
    text action
    text entity
    int entity_id
    text details "JSON"
    text created_at
  }
  SETTINGS {
    text key PK
    text value
  }
  SCHEMA_MIGRATIONS {
    int version PK
    text name
    text applied_at
  }
```
Only `visits.candidate_id` and `extensions.visit_id` are declared foreign keys; the other references are logical. All timestamps are ISO-8601 UTC strings.

### 5.2 Table dictionary
| Table | Purpose | Key columns and rules | Written by |
|---|---|---|---|
| `users` | Staff accounts | `email` unique, lower-cased; `role` CHECK in (`admin`,`ta`,`security`); bcrypt `password_hash` (cost 10) | seed, `POST /users` |
| `candidates` | Scheduled interviewees | `status` (§5.3); `duration_minutes` 5..480; index on `scheduled_at` | TA routes, check-in/out, deny, no-show |
| `visits` | Physical stays | `badge_code` unique 8 chars; `id_number_masked` only; photo file names (random hex); `warned_at`/`overdue_notified_at` idempotency flags; index on `status` | check-in, check-out, extend, scheduler |
| `extensions` | Extension history | `minutes` 5..120, `reason`, `by_user` | extend |
| `notifications` | Alert feed | `type` ∈ arrival, time_warning, overdue, extended, checked_out, denied; `is_read` global (not per user) | `notify()` |
| `audit_log` | Who did what | `action` (candidate_create, candidate_import, candidate_update, candidate_cancel, deny, no_show, check_in, check_out, extend, user_create, settings_update); `details` JSON — never a full ID number | `audit()` |
| `settings` | Key/value config | `warning_minutes` (1..120, default 10), `default_duration` (5..480, 60), `max_extensions` (0..20, 3) | seed, `PUT /settings` |
| `schema_migrations` | Applied migrations | `version` PK from file `NNN-*.sql` | `migrate.js` |

Files: `DATA_DIR/gatekeeper.db` (+ `-wal`, `-shm`) and `DATA_DIR/uploads/<32-hex>.jpg|png`. Schema changes ship only as new files in `server/src/migrations/` (forward-only, additive first; see the `db-migration` skill).

### 5.3 Candidate state machine
```mermaid
stateDiagram-v2
  [*] --> scheduled: create or import
  scheduled --> checked_in: check-in
  no_show --> checked_in: late check-in
  checked_out --> checked_in: new visit
  checked_in --> checked_out: visit check-out
  scheduled --> denied: deny
  no_show --> denied: deny
  scheduled --> no_show: mark no-show
  scheduled --> cancelled: cancel
  cancelled --> scheduled: PATCH status scheduled
```
Additional rules from the code: `DELETE` (cancel) and `PATCH status` (`scheduled` or `cancelled` only) are allowed from **any status except `checked_in`** (so `denied`, `no_show` and `checked_out` can also be rescheduled or cancelled). Check-in is refused from `checked_in`, `denied` and `cancelled`. Invalid transitions return 409.

### 5.4 Visit state machine
```mermaid
stateDiagram-v2
  [*] --> active: check-in (expected_out = now + duration)
  state active {
    [*] --> on_time
    on_time --> warned: tick, now past end minus warning
    warned --> overdue: tick, now past end
    on_time --> overdue: tick, first seen after end
    warned --> on_time: extend
    overdue --> on_time: extend
    on_time --> on_time: extend
  }
  active --> completed: check-out
  completed --> [*]
```
`on_time`, `warned` and `overdue` are derived, not stored: they come from `warned_at`, `overdue_notified_at` and `remaining_seconds`. Extend sets `expected_out_at = max(expected_out_at, now) + minutes`, increments `extensions_count` (cap `max_extensions`) and clears both flags.

### 5.5 Data classification and retention
| Class | Meaning | Data | Where | Who can read | Retention today | Retention planned |
|---|---|---|---|---|---|---|
| **P0 – sensitive** | Biometric-like or government-identity data; breach causes serious harm | Face photo; ID photo (shows the **full** ID number, address, DOB) | `uploads/`, backups | Any signed-in staff via `/api/visits/:id/photo`, `/id-photo` | Indefinite | Purge photos N days after check-out (setting, default 30), keep masked row; next spec |
| **P1 – personal** | Identifies a person | Candidate name, email, phone, position, notes; masked ID + ID type; interviewer name/email; notification messages (contain names) | `candidates`, `visits`, `notifications`, CSV exports, backups | Any signed-in staff; CSV: `ta`/`admin` | Indefinite | Anonymise candidates N months after last visit; notifications 90 days |
| **P2 – internal** | Staff and operational | Users (name, email, role, hash), audit log, extensions, settings | DB, backups | `admin` (users, audit); settings readable by all | Indefinite | Audit 1 year (security evidence) |
| **P3 – secret** | Credentials | `JWT_SECRET`, `ADMIN_PASSWORD`, GHCR token, deploy SSH key | `.env` (`chmod 600`), GitHub secrets | Operator | — | Rotate on staff change |
| **P4 – public** | Non-sensitive | Static assets, health `{ok, version}` | Client image | Anyone | — | — |

Never stored anywhere: the full ID number (validated in memory, then masked; [ADR 0005](adr/0005-masked-id-storage.md)). Backups contain P0–P2 data and are kept 14 days by default (`BACKUP_RETENTION_DAYS`), so purged data remains in backups for up to that long.

---

## 6. Interface design

### 6.1 REST API
The full contract (paths, bodies, shapes, errors) is [SPEC.md](SPEC.md). Summary by resource:

| Resource | Endpoints | Notes |
|---|---|---|
| Auth | `POST /api/auth/login`, `GET /api/auth/me` | Login is public, rate-limited (429 + `Retry-After`) |
| Health | `GET /api/health` | Public, `{ok:true, version}` |
| Candidates | list/create/import/get/patch/delete, `/:id/deny`, `/:id/no-show` | List filters `date`, `status`, `q` |
| ID | `POST /api/id/validate` | Returns `{valid, message, masked}`; never echoes the full number |
| Visits | `check-in`, `/:id/check-out`, `/:id/extend`, `active`, list by date, `/:id`, `badge/:code`, `/:id/photo`, `/:id/id-photo` | Visit carries computed `remaining_seconds`, `is_overdue` |
| Notifications | list (`?unread=1`, latest 100), `/:id/read`, `read-all` | Read state is global |
| Events | `GET /api/events` | SSE, token in query |
| Dashboard | `GET /api/dashboard/stats` | Today by server local time |
| Reports | `GET /api/reports/visits.csv` | Token in query for download |
| Audit, Users, Settings | `GET /api/audit`, `GET/POST /api/users`, `GET/PUT /api/settings` | Admin, except `GET /settings` |

Errors are always `{error}`: 400 validation · 401 unauthenticated · 403 role · 404 missing · 409 invalid state · 413 image too large · 429 rate limited · 500 (message hidden, logged).

### 6.2 SSE events
| Event | Payload | Emitted when | Consumers |
|---|---|---|---|
| `notification` | `Notification` | `notify()`: arrival, time_warning, overdue, extended, checked_out, denied | `NotificationBell` (toast; beep + browser notification for arrival, time_warning, overdue) |
| `visit` | `Visit` | check-in, check-out, extend, scheduler flag change | On-site, Dashboard, Badge |
| `candidate` | `Candidate` (with `active_visit`) | create, import, update, cancel, deny, no-show, check-in, check-out, extend | Arrivals, Candidates, Dashboard |
| comment `: heartbeat` | — | every 25 s | keeps proxies open |

Broadcast goes to **all** connected users regardless of role (all roles may read these objects via REST anyway).

### 6.3 Authentication and role matrix
JWT (HS256, 12 h, `sub` = user id, `role`) in `Authorization: Bearer`, or `?token=` for EventSource, `<img>` and downloads. The user is re-loaded from the DB on every request, so a deleted user is rejected immediately. `admin` passes every guard.

| Capability | `security` | `ta` | `admin` |
|---|:-:|:-:|:-:|
| Read candidates, visits, notifications, stats, settings; SSE; validate ID; view photos | ✓ | ✓ | ✓ |
| Create, import, edit, cancel candidates | — | ✓ | ✓ |
| Check in (photos + ID) | ✓ | — | ✓ |
| Deny entry | ✓ | — | ✓ |
| Mark no-show | ✓ | ✓ | ✓ |
| Check out, extend | ✓ | ✓ | ✓ |
| Export CSV report | — | ✓ | ✓ |
| Users, audit log, change settings | — | — | ✓ |

### 6.4 UI screen map
| Role | Home | Screens (route → file) |
|---|---|---|
| all | — | `/login` → `pages/Login.jsx`; `/badge/:visitId` → `pages/security/Badge.jsx` (outside Layout, print) |
| `security` | `/security` | Arrivals `/security` → `Arrivals.jsx` · Check-in `/security/check-in/:candidateId` → `CheckIn.jsx` (+ `Camera.jsx`) · On-site `/security/on-site` → `OnSite.jsx` |
| `ta` | `/ta` | Live Board `/ta` → `Dashboard.jsx` · Candidates `/ta/candidates` → `Candidates.jsx` (+ `CandidateForm`, `CandidateDetail`, `ImportCsv`) · Reports `/ta/reports` → `Reports.jsx` |
| `admin` | `/ta` | Everything above, plus Users `/admin/users`, Settings `/admin/settings`, Audit `/admin/audit` → `pages/admin/*.jsx` |

The `Layout` top bar shows only the role's links, the notification bell and logout. Unknown routes redirect to the role's home.

---

## 7. Security design

### 7.1 Assets
| Asset | Why it matters |
|---|---|
| A1 Face photos | Biometric-like PII of every candidate (P0) |
| A2 ID photos | Show full government ID numbers and personal details (P0) |
| A3 JWTs and `JWT_SECRET` | Whoever holds them acts as staff; the secret forges any role |
| A4 Staff credentials | Lead to A3 |
| A5 Candidate records, audit log | P1/P2 data; the audit log is the evidence trail |
| A6 Deployment (VM, `.env`, GHCR, CI secrets) | Compromise gives everything above |

### 7.2 Threat model (STRIDE)
| # | STRIDE | Threat | Asset | Control (status) |
|---|---|---|---|---|
| T1 | Spoofing | Forge a JWT with a known/default secret | A3 | Production refuses to start without a ≥ 32-char `JWT_SECRET` (002); outside production a random per-install dev secret (no secret in the repo) |
| T2 | Spoofing | Brute-force staff passwords | A4 | bcrypt; per (IP + email) limit, 429 after `LOGIN_RATE_LIMIT` failures in 15 min (002); `TRUST_PROXY` for real client IP; min 8 chars (users), 12 (bootstrap admin) |
| T3 | Spoofing | Demo accounts with `password123` in production | A4 | `SEED_DEMO=false` by default in production; bootstrap admin from env (002) |
| T4 | Information disclosure | Token leaks via `?token=` in URLs (logs, Referer, history) | A3 | nginx logs without query strings, Caddy access logs off, `Referrer-Policy` (002); tokens expire in 12 h. Residual: tokens in browser history and `localStorage` (cookie auth is future work, ADR 0003) |
| T5 | Information disclosure | Unauthenticated access to photos | A1, A2 | Photos never served statically; random names; auth on photo routes; `Cache-Control: no-store` (002); e2e checks 401 |
| T6 | Information disclosure | Over-broad access: any signed-in role can view any photo and candidate | A1, A2, A5 | Accepted for MVP (all roles are internal staff). Planned: restrict ID photo to `security`/`admin`, audit photo views |
| T7 | Information disclosure | Full ID number stored or logged | A2 | Validate in memory, store masked only (ADR 0005); `privacy-check` skill; reviewer checklist |
| T8 | Information disclosure | Data at rest stolen (disk, snapshot, backup) | A1, A2, A5 | Encrypted EBS root volume; backups `chmod 600`, S3 SSE-AES256; data in `ap-south-1` |
| T9 | Tampering | XSS injects script to steal tokens from `localStorage` | A3 | React escaping; strict CSP `script-src 'self'` at Caddy; no `dangerouslySetInnerHTML`; Semgrep/CodeQL |
| T10 | Tampering | Malicious upload (non-image, polyglot, oversized) | A6 | Data URL regex, PNG/JPEG magic bytes, 7 MB per image, 15 MB body, stored with server-chosen extension, served with fixed image content type + `nosniff` |
| T11 | Tampering | SQL injection | A5 | Prepared statements only (rule); dynamic `IN (…)` built from placeholders; Semgrep |
| T12 | Tampering | Clickjacking of check-in/allow | — | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'` |
| T13 | Repudiation | Staff denies having allowed entry or extended | A5 | `audit_log` on every mutation with user id; admin-only read; no delete endpoint |
| T14 | Denial of service | Flood login or large uploads | — | Rate limit, body limits, single desk-scale VM. Residual: no global request rate limit |
| T15 | Denial of service | Many SSE connections exhaust the process | — | Auth required for `/api/events`; one stream per tab |
| T16 | Elevation of privilege | Role bypass on a route | All | `requireRole` per router/route; `security-audit` skill scans route guards; e2e 403 check |
| T17 | Elevation of privilege | Container escape / host compromise | A6 | Non-root images, read-only rootfs (server), `cap_drop: ALL`, `no-new-privileges`, only Caddy publishes ports, SSM instead of open SSH |
| T18 | Information disclosure | Secrets committed to git | A3, A6 | `.env` ignored, `.dockerignore` excludes env files, gitleaks on history + tree |
| T19 | Tampering | Vulnerable dependency or base image | A6 | npm audit, dependency review, Trivy, CodeQL, Semgrep in CI; weekly scheduled scan |

### 7.3 Controls summary
- **Identity:** bcrypt hashes; JWT HS256 12 h; user re-checked per request; login throttling.
- **Authorisation:** per-route role guards (server is authoritative; client `Guard` is UX only).
- **Transport:** HTTPS via Caddy with HSTS; HTTP only inside the Docker network.
- **Headers:** server sets `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: camera=(self)`; Caddy adds HSTS, CSP, COOP and strips `Server`.
- **CORS:** disabled in production (same origin); allow-list via `CORS_ORIGIN` otherwise.
- **Input validation:** server-side for every field (emails, dates, ranges, statuses, images, ID rules).
- **Secrets:** env only; production fails fast; `.env` on the VM `chmod 600`.
- **Runtime:** minimal non-root containers; only the volume is writable.

### 7.4 Security scanning in CI
| Tool | What | When | Gate |
|---|---|---|---|
| CodeQL | JavaScript SAST | PR, push `main`, weekly | Code scanning alerts |
| Semgrep | SAST rules, SARIF | PR, push, weekly | Fails on ERROR severity |
| gitleaks | Secrets in history and working tree | PR, push, weekly | Any finding fails |
| npm audit | Server and client production deps | PR, push, weekly | High or critical fails |
| Dependency review | New vulnerable or disallowed deps in a PR | PR | Fails on high |
| Trivy (fs) | Repo: vulnerable deps, secrets, Dockerfile and Terraform misconfiguration | PR, push, weekly | Fixable high/critical fails |
| Trivy (image) | Built server/client images (OS + npm) | PR, push, weekly | Fixable high/critical fails |
| Claude review | Diff vs project rules (contract drift, privacy, guards) | PR open/update, `@claude` comment | Advisory |

The `security-audit` and `privacy-check` skills run the same checklists locally before a PR.

---

## 8. Privacy design (DPDP Act 2023)

### 8.1 Roles and purpose
The employer running GateKeeper is the **data fiduciary**; candidates are **data principals**. Purpose: verify identity for physical entry and keep visitors safe (on-site roster, evacuation). Data must not be reused for hiring decisions.

### 8.2 Consent and notice
- Check-in cannot complete without the guard ticking "Candidate consents to photo capture & visitor policy" and the server receiving `consent: true` (AC-7.3, AC-7.5).
- The consent event is evidenced by the `check_in` audit row (user, time, visit). There is no separate consent record or policy version yet.
- Planned: show the notice text on the tablet in English and the local language; store the notice version with the visit.

### 8.3 Minimisation and masking
- Full ID number: never stored or logged; validated in memory; only `XXXX…1234` kept (ADR 0005).
- ID photo is the main residual risk: it shows the full number. It is kept for manual audit, served only to signed-in staff, never cached (`no-store`).
- Candidate fields are optional except name and time; no date of birth or address fields.
- CSV export contains the masked ID only.
- No analytics or third-party scripts; CSP restricts everything to self.

### 8.4 Retention (planned)
Current state: **everything is kept indefinitely** (accepted MVP gap). Planned spec "photo retention and purge":
| Data | Proposed retention | Mechanism |
|---|---|---|
| Face and ID photos | 30 days after check-out (admin setting) | Scheduler job deletes files, nulls `photo_file`/`id_photo_file`, audits `photo_purge` |
| Candidate PII | 12 months after last visit | Anonymise name/email/phone, keep counts for reports |
| Notifications | 90 days | Delete |
| Audit log | 1 year | Delete older rows (masked data only) |
| Backups | 14 days | `BACKUP_RETENTION_DAYS` |

### 8.5 Rights of data principals
Access/correction: TA edits candidate records. Erasure: not yet supported for photos and visits (planned with retention). Grievance contact: to be added to the notice.

### 8.6 Residency and processors
Default region `ap-south-1` (Mumbai); S3 backups in the same account. GitHub (code, CI) never receives production data; e2e uses synthetic data; screenshots use generated placeholders.

---

## 9. Error handling, logging and observability

### 9.1 Error handling
- Server: routes throw `HttpError(status, message)`; one Express error handler returns `{error}`. JSON parse errors → 400 "Malformed JSON body"; oversized bodies → 413; any 5xx is logged with the stack and returned as "Internal server error" (no internals leak).
- Check-in is transactional: photos are written first and deleted again if validation or the DB transaction fails.
- Scheduler errors are caught per tick and logged; the timer keeps running.
- Startup errors (bad config, failed migration) exit the process non-zero; Docker restarts it and the health check stays red.
- Client: `api()` throws `Error(data.error)`; pages show the message; 401 clears the session and redirects to `/login`; every fetch has loading, error and empty states.

### 9.2 Audit log vs application logs
| | Audit log | Application logs |
|---|---|---|
| Purpose | Business evidence: who did what to which record | Operations: startup, config warnings, migrations, errors |
| Storage | `audit_log` table (backed up) | Container stdout/stderr → Docker json-file (10 MB × 5 per container) |
| Content | user id, action, entity, id, JSON details (masked ID only) | `[config]`, `[migrate]`, `[seed]`, `[scheduler]`, 5xx stacks, interviewer email stub (`[notify]` with candidate and visit IDs only) |
| Readers | `admin` in the UI | Operator (`docker compose logs`) |
| Must never contain | Full ID numbers, passwords, tokens | Tokens (no query strings in nginx logs; Caddy access log off), full ID numbers, photo data |

Note: the email stub logs only candidate and visit IDs; names and emails are kept out of app logs.

### 9.3 Health and monitoring
- `GET /api/health` → `{ok:true, version}`: public, no DB access; used by the server image health check, Compose `depends_on`, CI and `deploy.sh`.
- nginx `/healthz` for the client container.
- No metrics or alerting service yet. Recommended next: an external uptime check on `https://$DOMAIN/api/health`, and CloudWatch agent or similar for disk usage (photos grow the volume).

---

## 10. Testing strategy
Details: [docs/testing/e2e-strategy.md](testing/e2e-strategy.md) and [.claude/rules/testing.md](../.claude/rules/testing.md).

| Layer | Tool | Runs | Covers |
|---|---|---|---|
| Static | oxlint (`client/src`) | local, CI | Lint errors fail |
| Build | `vite build` | local, CI | Client compiles |
| API end-to-end | `scripts/e2e.sh` (21 checks, curl via Vite proxy, fresh DB) | local, CI | FR-1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 15, 18, 22 |
| Container build | Docker Buildx | CI | FR-28 images build |
| Security | CodeQL, Semgrep, gitleaks, npm audit, Trivy | CI | NFR-3 |
| Manual UI | checklist | before demo/release | FR-7 camera, FR-10 print, FR-14 alerts, NFR-6/7/8 |
| Deploy smoke | `deploy.sh` health wait | release | FR-31 |

Traceability matrix (requirement → test):
| Requirement | e2e | Manual | CI-only |
|---|:-:|:-:|:-:|
| FR-1, FR-2 | ✓ | | |
| FR-3, FR-4, FR-5, FR-6 | ✓ | ✓ (UI) | |
| FR-7 | ✓ (API) | ✓ (camera, gating) | |
| FR-8, FR-9, FR-16, FR-17, FR-19, FR-20, FR-21 | | ✓ | |
| FR-10, FR-11, FR-12, FR-13, FR-15, FR-18, FR-22 | ✓ | ✓ | |
| FR-14 | ✓ (notification row) | ✓ (toast, beep) | |
| FR-23, FR-26, FR-27 | | ✓ | |
| FR-24, FR-25 | planned (002 T6.1) | ✓ | |
| FR-28 … FR-31 | | ✓ | ✓ |
| FR-32, FR-33 | | review | |

Rules: time-based behaviour is tested by moving `expected_out_at` into the past, not by sleeping; every new endpoint gets a happy-path and a negative e2e step; results are reported PASS/FAIL with evidence.

---

## 11. Deployment and operations

### 11.1 Environments
| Environment | How | Data | Config |
|---|---|---|---|
| Local dev | `npm run dev` (API :4000, Vite :5173) | `server/data`, demo seed | none (dev defaults) |
| Local containers | `infra/docker-compose.local.yml` | Docker volume | `.env` |
| CI | GitHub Actions, fresh stack per run | throwaway, demo seed | dev defaults |
| Production | One EC2 VM, `infra/docker-compose.yml` | volume `gatekeeper-data` | `/opt/gatekeeper/.env` |

There is no separate staging; a release tag can be deployed to a second Terraform workspace (`environment` variable) if needed.

### 11.2 Configuration
Server (authoritative: `server/src/config.js`, also [SPEC.md](SPEC.md) "Runtime configuration"):
| Var | Default | Production | Notes |
|---|---|---|---|
| `PORT` | `4000` | `4000` (Compose) | |
| `NODE_ENV` | unset (dev) | `production` | Strict mode |
| `JWT_SECRET` | random dev secret in `DATA_DIR/.dev-jwt-secret` | **required**, ≥ 32 chars | `openssl rand -hex 32`; rotating logs everyone out |
| `CORS_ORIGIN` | `http://localhost:5173` | unset → CORS off | Comma-separated |
| `TRUST_PROXY` | off | `1` | One proxy hop (nginx) |
| `DATA_DIR` | `server/data` | `/data` | DB + `uploads/` |
| `SEED_DEMO` | `true` | `false` | Never true in production |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | unset | set for first start | Admin created only when there are no users; password ≥ 12 in production |
| `LOGIN_RATE_LIMIT` | `10` | `10` | Failures per (IP + email) per 15 min |

Deployment (`infra/.env.example`): `DOMAIN` (required by Caddy), `ACME_EMAIL`, `IMAGE_TAG` (written by `deploy.sh`), `BACKUP_BUCKET`, `BACKUP_DIR`, `BACKUP_RETENTION_DAYS` (14). Client image: `API_UPSTREAM` (default `http://server:4000`). Images: build arg `APP_VERSION`. Terraform variables: `region` (`ap-south-1`), `environment`, `instance_type` (`t3.small`), `root_volume_size_gb` (20), `domain`, `ssh_cidr`, `key_name`, `image_tag`, `deploy_user`, `deploy_ssh_public_key`, `backup_bucket_arn`, `tags`.

### 11.3 Provision and deploy
1. `terraform apply` in `infra/terraform` → VM, Elastic IP, security group, IAM role (SSM, optional S3 put); cloud-init installs Docker and the stack under `/opt/gatekeeper`.
2. Point the `DOMAIN` A record at the Elastic IP.
3. Create `/opt/gatekeeper/.env` from `infra/.env.example` (`chmod 600`): `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DOMAIN`.
4. Push tag `vX.Y.Z` (`release` skill): `release.yml` builds and pushes the images and, after approval, deploys over SSH. Manual alternative on the VM: `infra/scripts/deploy.sh vX.Y.Z`. Caddy obtains the certificate; the server migrates, creates the admin and reports healthy.
5. Sign in as the admin, create real users, then remove `ADMIN_PASSWORD` from `.env`.

### 11.4 Backup and restore
- **Backup:** `infra/scripts/backup.sh` (cron installed by cloud-init, daily 20:30 UTC = 02:00 IST) uses SQLite's online backup API inside the running server container, runs `PRAGMA integrity_check`, copies `uploads/`, writes `backups/gatekeeper-<UTC>.tar.gz` (`chmod 600`), optionally uploads to `s3://$BACKUP_BUCKET/gatekeeper/` with SSE, and deletes local tarballs older than `BACKUP_RETENTION_DAYS`.
- **Restore:** `docker compose stop server` → extract the tarball → copy `gatekeeper.db` and `uploads/` into the `gatekeeper-data` volume (e.g. via a temporary container mounting it), remove stale `-wal`/`-shm` files, fix ownership to uid 1000 → `docker compose start server` → check `/api/health` and the audit log. Rehearse this restore once per release cycle.
- Targets: RPO ≤ 24 h, RTO ≤ 1 h (NFR-2).

### 11.5 Rollback
- **Application:** `deploy.sh <previous tag>` pulls and starts the older images. Fast and safe because images are immutable and tagged.
- **Database:** migrations are forward-only and must be backward-compatible with the previous release (additive first, destructive later). A schema rollback means restoring the last backup taken before the deploy; take one before every release (`release` skill).
- **Config:** `.env` changes are reverted by hand; keep a copy before editing.

### 11.6 Routine operations
| Task | How |
|---|---|
| Logs | `docker compose logs -f server` |
| Shell on VM | AWS SSM Session Manager (SSH only if `ssh_cidr` set) |
| Rotate `JWT_SECRET` | Edit `.env`, `docker compose up -d server` (all users sign in again) |
| Disk usage | Photos grow ~0.5–1 MB per visit; watch the volume until retention ships |
| OS patches | Unattended upgrades (installed by cloud-init); rebuild images on base-image CVEs (Trivy) |

---

## 12. Risks, assumptions and open issues

### 12.1 Assumptions
- One site, one desk, desk-scale load (§NFR-1). Users are internal staff on trusted devices.
- Browsers are current Chrome, Edge or Safari with camera permission over HTTPS.
- The operator can manage DNS for the chosen domain and an AWS account in `ap-south-1`.

### 12.2 Risks
| # | Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|---|
| R1 | Single VM / single process (SQLite file, in-memory SSE and limiter, in-process scheduler) | Outage during VM failure; cannot scale out | Medium | Restart policies, backups, fast redeploy; scaling path = Postgres + object storage + Redis pub/sub + single-leader scheduler (ADR 0001/0002) |
| R2 | `node:sqlite` is experimental in Node | Breaking change on upgrade | Low | Pin Node major in images (24); CI runs e2e on every change |
| R3 | Photos kept indefinitely | DPDP non-compliance, growing breach impact and disk | High | Retention spec next (§8.4) |
| R4 | Token in `localStorage` and URLs | Token theft via XSS or history | Medium | CSP, no query logging, 12 h expiry; future cookie-based auth |
| R5 | Server time zone defines "today" (dashboard, date filters, reports, demo seed use the server's local time) and containers default to UTC | Off-by-hours "today" for IST users (05:30 offset) | Mitigated | `TZ` (default `Asia/Kolkata`) is set on the server container in `infra/docker-compose.yml`. Multi-time-zone offices would need client-supplied date ranges |
| R6 | Notification read state is global | One user's "mark all read" clears everyone's | Medium | Per-user read table (future spec) |
| R7 | All roles can view all photos | Excess access to P0 data | Medium | Restrict ID photo to `security`/`admin` and audit views (future) |
| R8 | In-memory rate limiter resets on restart | Brief brute-force window after restart | Low | Acceptable at this scale |
| R9 | No user deactivation or password change | Ex-staff accounts remain valid | Medium | Admin-only DB fix today; add endpoints (future) |
| R10 | Health version comes from `server/package.json`, not the image tag | Health shows a stale version if a tag is pushed without the `release` skill | Low | The `release` skill bumps `server/package.json` and `client/package.json` with the tag; optionally read `APP_VERSION` instead |

### 12.3 Open issues
1. Retention durations and erasure workflow need sign-off from the data protection owner (§8.4).
2. Multi-time-zone offices would need client-supplied date ranges (R5 is mitigated with `TZ` for a single office).
3. Notice text and language(s) for the consent screen.

---

## 13. Decision log
| ADR | Decision | Status | Affects |
|---|---|---|---|
| [0001](adr/0001-initial-architecture.md) | React SPA + Express API + SSE | accepted | §4 |
| [0002](adr/0002-database-choice.md) | Built-in `node:sqlite` for the MVP | accepted | §4.3, §5, R1, R2 |
| [0003](adr/0003-sse-for-realtime.md) | Server-Sent Events instead of WebSockets; token in query | accepted | §6.2, T4 |
| [0004](adr/0004-contract-first-parallel-agents.md) | Contract-first spec so agents build in parallel | accepted | §4.2, §4.6 |
| [0005](adr/0005-masked-id-storage.md) | Store only masked ID numbers | accepted | §5.5, §8.3 |
| [0006](adr/0006-forward-only-sql-migrations.md) | Forward-only SQL migrations with `schema_migrations` | accepted | §5.2, §11.5 |
| [0007](adr/0007-single-vm-compose-caddy.md) | One EC2 VM with Docker Compose and Caddy (not ECS/ALB) | accepted | §4.4 |
| [0008](adr/0008-in-house-security-middleware.md) | In-house security headers and login limiter (no `helmet`, no `express-rate-limit`) | accepted | §7.3 |
| [0010](adr/0010-github-flow-branching.md) | GitHub Flow branching, protected `main`, tag releases | accepted | §11 |
| [0009](adr/0009-spec-driven-development.md) | Spec-driven development (`specs/`, `/spec`) on top of contract-first | accepted | §4.6 |

New decisions use [docs/adr/template.md](adr/template.md) (or the `write-adr` skill) and are added here.

---

## Appendix A. Glossary
| Term | Definition |
|---|---|
| Active visit | A visit with `status = active`: the candidate is on-site |
| Arrival | Notification sent when a candidate is checked in |
| Caddy | Web server in front of the stack that obtains TLS certificates automatically |
| Contract | `docs/SPEC.md`: the agreed API and data shapes |
| Data fiduciary / principal | DPDP terms for the organisation processing data / the person the data is about |
| Evacuation roster | Printable list of everyone currently on-site |
| Extension | Extra minutes added to an active visit, with a reason; capped by `max_extensions` |
| Forward-only migration | A schema change file that is applied once and never edited or reversed |
| Lead | The main Claude Code session (or human) that owns shared files and integrates agents' work |
| Live board | The TA dashboard at `/ta` |
| No-show | A scheduled candidate who did not arrive |
| Overdue | An active visit past its `expected_out_at` |
| Owner agent | The Claude agent allowed to edit a module's files |
| Quick checkout | Checking out by typing or scanning the badge code on Arrivals |
| Shared shell | Client files used by all modules (`App.jsx`, `api.js`, `auth.jsx`, `useEvents.js`, `components/`) |
| Skill | A packaged Claude procedure in `.claude/skills/<name>/SKILL.md` |
| Spec | A change proposal folder `specs/NNN-title/` with requirements, design and tasks |
| Verhoeff | Checksum algorithm used by Aadhaar numbers |
| Warning | Notification sent `warning_minutes` before a visit's expected end |
