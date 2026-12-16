---
description: Execute an approved spec's tasks.md with module agents in parallel, tick tasks, roll up into TASKS.md, then test, review and close the spec
argument-hint: [spec folder, e.g. specs/003-photo-retention-purge — defaults to the first approved or in-progress spec]
---
Target: $ARGUMENTS

1. Resolve the spec: `$ARGUMENTS`, or else the first spec in the `specs/README.md` Index with status `approved` or `in-progress`. Read its `tasks.md`, `design.md` and `requirements.md`. If the status is `draft` (no approved design), stop and suggest `/plan <spec>`.
2. **Branch (GitHub Flow, `.claude/rules/git-workflow.md`):** `git fetch && git switch -c spec/NNN-title origin/main`, or switch to the branch if it already exists. Never work on `main`. For large specs, give each agent its own worktree on `spec/NNN-title-<module>` and merge those into the spec branch before the PR.
   Then set the status line of all three files (and the Index row) to `in-progress`.
3. Do the open `lead` shared-shell tasks yourself first (routes, stubs, shared components, `api.js`), so feature agents never touch shared files. Tick each one in `tasks.md` once it builds.
4. Launch the owning agents **in parallel in a single message**: `backend-developer`; `frontend-developer` once per module ("security", "ta-admin"); any other owner named in `tasks.md`. Give each agent only its open tasks (IDs and text), its file list, the AC IDs with their EARS text, and the relevant `design.md` and SPEC sections. Tell each to report per task ID: files changed and verification output.
5. As agents report, tick (`[x]`) only the tasks whose verification passed, and update the Progress table in `tasks.md`. Send failures back to the owning agent with the evidence.
6. Run `/test` (the `test-engineer` adds the e2e steps listed in the design's test plan), then `/review`. Route failures and blocking findings to the owning agent; repeat until clean.
7. Close out:
   - Confirm `docs/SPEC.md`, `docs/SDD.md` §3 and the ADRs match what was built (tick the lead's review tasks).
   - Roll up into `TASKS.md`: under the spec's heading, the status and done/total, plus any follow-ups left open.
   - When every task is ticked, set the status of the three spec files and the Index row to `done`.
8. **Commit and open the PR:** Conventional Commits grouped by concern (e.g. `feat(server): …`, `feat(ta): …`, `test(e2e): …`, `docs(spec-NNN): …`), push the branch, then `gh pr create --base main` with the PR template filled in, linking the spec. Don't merge; a human squash-merges after the checks and the review pass.
9. Summarise: what changed per owner, verification results (PASS/FAIL with evidence), the PR URL, and anything left open.
