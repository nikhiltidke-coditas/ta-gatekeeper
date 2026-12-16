# NNN — <Feature title>: Tasks

**Status:** draft · **Spec:** NNN · **Updated:** YYYY-MM-DD
**Design:** [design.md](design.md) · **Requirements:** [requirements.md](requirements.md)

Rules:
- One owner per task, and one owner per file across all tasks (no two agents edit the same file).
- Owners: `lead` (shared shell, SPEC.md, infra, CI), `architect` (SDD, specs), `backend-developer`, `frontend-developer:security`, `frontend-developer:ta-admin`, `test-engineer`, `code-reviewer` (read-only).
- Shared-shell tasks (`lead`) come first, so feature agents never wait or touch shared files.
- `/implement` ticks `[x]` only after the task's verification passes. The lead ticks review/verification tasks.

## Tasks

### 0. Shared foundation — owner: `lead`
- [ ] **T0.1** <task>
  - Files: `…`
  - Satisfies: AC-n.m
  - Verify: …

### 1. Backend — owner: `backend-developer`
- [ ] **T1.1** <task>
  - Files: `server/src/…`
  - Satisfies: AC-n.m
  - Verify: curl happy path + 400/403/409 case

### 2. Security desk UI — owner: `frontend-developer:security`
- [ ] **T2.1** <task>
  - Files: `client/src/pages/security/…`
  - Satisfies: AC-n.m
  - Verify: `vite build` + `oxlint` + manual check at 375px

### 3. TA + Admin UI — owner: `frontend-developer:ta-admin`
- [ ] **T3.1** <task>
  - Files: `client/src/pages/ta/…`, `client/src/pages/admin/…`
  - Satisfies: AC-n.m
  - Verify: …

### 4. Verification — owner: `test-engineer`
- [ ] **T4.1** Add e2e steps for every AC marked "e2e" in design §9
  - Files: `scripts/e2e.sh`, `docs/testing/e2e-strategy.md`
  - Verify: `bash scripts/e2e.sh` passes on a fresh DB

### 5. Review and close — owner: `lead`
- [ ] **T5.1** `/review` has no blocking findings
- [ ] **T5.2** `docs/SPEC.md`, SDD §3 (FR rows) and ADRs match what was built
- [ ] **T5.3** Roll up into `TASKS.md`; set this spec's status to `done`

## Progress
| Owner | Done / total |
|---|---|
| lead | 0 / n |
