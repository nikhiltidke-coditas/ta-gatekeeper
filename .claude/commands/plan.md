---
description: Design an approved spec — write design.md (contract diff, data, UI, security/privacy, ADRs) and tasks.md (per owner agent), wait for approval, then apply SPEC/ADR changes
argument-hint: <spec folder, e.g. specs/003-photo-retention-purge>
---
Spec: $ARGUMENTS

1. Read `$ARGUMENTS/requirements.md`. If it does not exist, or its status is not `approved`, stop and suggest `/spec <feature>` (or finishing review gate 1). For a one-file fix with no contract change, say a spec isn't needed and suggest editing directly.
2. Use the `architect` agent to write, from `specs/_template/`:
   - `$ARGUMENTS/design.md`: the exact `docs/SPEC.md` diff; data model and the next `server/src/migrations/NNN-*.sql` (forward-only, additive); server design (routes, audit actions, notifications, SSE events); UI per screen and the shared-shell changes the lead makes first; security (STRIDE rows) and privacy (PII class, retention); new env vars; ADR drafts; a test plan mapping every `AC-n.m` to an e2e step or the manual checklist.
   - `$ARGUMENTS/tasks.md`: numbered tasks grouped by owner (`lead`, `backend-developer`, `frontend-developer:security`, `frontend-developer:ta-admin`, `test-engineer`), each with its files, the AC IDs it satisfies and how it is verified. No file may have two owners. Shared-shell tasks come first. All boxes unchecked.
   - Both with `**Status:** draft`.
3. Show the user:
   1. The SPEC.md diff
   2. Data/migration changes
   3. Shared-shell changes the lead will make
   4. Tasks per owner agent, with files and acceptance criteria
   5. Security/privacy notes and any ADR draft
4. **Stop and wait for approval.** Do not write code, SPEC.md or ADRs yet.
5. After approval:
   - Apply the contract diff to `docs/SPEC.md` and write the ADRs in `docs/adr/` (index them in `docs/adr/README.md`).
   - Have the architect add the spec's new `FR-n` rows to `docs/SDD.md` §3.1 (and NFRs to §3.2, threats to §7.2, config to §11.2, decisions to §13 if the design adds them).
   - Set the status of `requirements.md`, `design.md` and `tasks.md` to `approved`; update the Index in `specs/README.md`.
   - Add a heading for the spec to `TASKS.md` (title, link to `tasks.md`, status, task count).
   - Suggest `/implement $ARGUMENTS`.
