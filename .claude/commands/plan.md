---
description: Design a feature — contract diff, task split per agent, ADR if needed — and wait for approval
argument-hint: <feature description>
---
Feature request: $ARGUMENTS

Use the `architect` agent to produce the plan for this feature, as described in its definition. Show the user:
1. The SPEC.md diff
2. Shared-shell changes the lead will make
3. Tasks per owner agent, with files and acceptance criteria
4. Any ADR draft

Stop and wait for approval. Do not write code. After approval, apply the SPEC/ADR changes and add the tasks to `TASKS.md` under a new heading.
