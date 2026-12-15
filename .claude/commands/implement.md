---
description: Implement approved TASKS.md items with module agents in parallel, then test and review
argument-hint: [task heading in TASKS.md — defaults to the first one with open items]
---
Target: $ARGUMENTS

1. Read `TASKS.md` and pick the open `[ ]` items under the target heading. If there is no approved plan, stop and suggest `/plan`.
2. Make the shared-shell changes yourself first (routes, stubs, shared components), so feature agents never touch shared files.
3. Launch the owning agents **in parallel in a single message**: `backend-developer`; `frontend-developer` once per module ("security", "ta-admin"). Give each only its tasks, its file scope and the relevant SPEC sections.
4. When all have reported, run `/test`, then `/review`. Send failures back to the owning agent.
5. Tick off the finished tasks in `TASKS.md` and summarise what changed, verification results and anything left open.
