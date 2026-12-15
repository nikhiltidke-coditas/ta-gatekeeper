# Architecture Decision Records

Short records of decisions that are not obvious from the code. Copy `template.md` when choosing a dependency or changing architecture.

| # | Decision |
|---|---|
| [0001](0001-initial-architecture.md) | React SPA + Express API + SSE |
| [0002](0002-database-choice.md) | Built-in `node:sqlite` for the MVP |
| [0003](0003-sse-for-realtime.md) | Server-Sent Events instead of WebSockets |
| [0004](0004-contract-first-parallel-agents.md) | Contract-first spec so agents can build in parallel |
| [0005](0005-masked-id-storage.md) | Store only the last 4 digits of an ID number |
