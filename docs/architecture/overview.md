# Architecture overview

**GateKeeper** is interview visitor management. Security verifies a candidate's identity (face photo, ID photo, validated ID number) before entry; each visit is time-boxed with warning and overdue alerts; TA staff watch a live board and can extend visits.

## Users and roles
| Role | Main screens | Can |
|---|---|---|
| `security` | Arrivals, Check-in wizard, On-site, Badge | check in, deny, check out, extend, mark no-show |
| `ta` | Live board, Candidates, Reports | schedule/import candidates, extend, check out, export |
| `admin` | everything + Users, Settings, Audit | manage users and settings, read the audit log |

## Core flow
```
TA schedules ─▶ candidate arrives ─▶ Security: face photo → ID (validate) → review
                                                     │allow                 │deny
                                                     ▼                      ▼
                              visit active + QR badge + "arrival" alert   denied + alert
                                                     │
                     scheduler: "ends in N min" ─▶ "overdue" ─▶ extend (capped) or check out
```

## Modules
| Module | Path | Owner agent |
|---|---|---|
| API | `server/` | `backend-developer` |
| Web shell | `client/src/*`, `client/src/components/` | lead / `architect` |
| Security UI | `client/src/pages/security/` | `frontend-developer` (security) |
| TA + Admin UI | `client/src/pages/ta/`, `pages/admin/` | `frontend-developer` (ta-admin) |
| E2E | `scripts/e2e.sh` | `test-engineer` |

More detail: [system-design.md](system-design.md) · contract: [../SPEC.md](../SPEC.md) · decisions: [../adr/](../adr/README.md)
