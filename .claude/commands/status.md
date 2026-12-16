---
description: Project status — specs and their statuses, task progress, open phases, and whether the app is running and healthy
---
1. Read the Index in `specs/README.md`, then the `**Status:**` line and the unchecked `[ ]` tasks of each spec's `tasks.md`. List every spec as `NNN title — status — done/total tasks`, and for each `in-progress` spec, its open tasks with their owners. Flag drift: a spec whose three files disagree on status, or an Index row that doesn't match the files.
2. Read `TASKS.md`: count done and open tasks per phase, and list open items that no spec covers.
3. Check whether the stack is up: `curl -s localhost:5173/api/health`. If it is, mention the URL and the reported `version`; if not, say `npm run dev` starts it.
4. List the latest ADRs from `docs/adr/README.md`, plus any ADR a spec's design still marks as `proposed`.
Output a short status table (specs first, then phases) and the recommended next command: `/spec <feature>` (nothing in flight), `/plan <spec>` (requirements approved), `/implement <spec>` (approved or in-progress), or `/test` (all tasks ticked but not yet verified).
