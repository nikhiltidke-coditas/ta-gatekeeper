# GateKeeper — Interview Visitor Management

A system for the Talent Acquisition team and front-desk security to manage interview candidates on-site.
The full contract is in [docs/SPEC.md](docs/SPEC.md).

## Run
```bash
npm run install:all   # first time only
npm run dev           # API on :4000, web app on http://localhost:5173
```
Demo logins (password `password123`): `security@corp.test`, `ta@corp.test`, `admin@corp.test`.
The database (`server/data/`) is created and seeded with today's demo candidates on first start. Delete that folder to reset.

> The webcam requires `localhost` or HTTPS. A tablet on the network needs the app served over HTTPS.

## Flows
- **Security**: Arrivals → Check in → face photo → ID type/number (format + checksum validated) and ID photo → side-by-side review → Allow entry or Deny → printable badge with QR. Check out by badge code / QR, or from On-site.
- **TA**: Live board with countdowns, time-up warnings, overdue alerts and extend; candidate scheduling and CSV upload; reports with CSV export.
- **Admin**: users, settings (warning minutes, default duration, max extensions), audit log.

## Project structure (Claude Code)
```
CLAUDE.md  PLAN.md  TASKS.md          # project guide · roadmap · task board
.claude/agents/    architect, backend-developer, frontend-developer, test-engineer, code-reviewer
.claude/commands/  /plan  /implement  /test  /review  /status
.claude/rules/     coding-standards, testing, architecture
docs/SPEC.md                           # API + data contract (source of truth)
docs/architecture/ docs/adr/ docs/testing/
scripts/e2e.sh                         # 17-check end-to-end runner
server/  client/                       # code, each with its own CLAUDE.md
```
Feature loop: `/plan <feature>` → approve → `/implement` → `/test` → `/review`.
