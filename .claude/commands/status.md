---
description: Project status — task progress, open phases, and whether the app is running and healthy
---
1. Read `TASKS.md`: count done and open tasks per phase, and list the open items of the current phase with their owners.
2. Check whether the stack is up: `curl -s localhost:5173/api/health`. If it is, mention the URL; if not, say `npm run dev` starts it.
3. List the latest ADRs from `docs/adr/README.md`.
Output a short status table and the recommended next command (`/plan`, `/implement` or `/test`).
