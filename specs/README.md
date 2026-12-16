# Specs — spec-driven development

Every change bigger than a bug fix starts as a **spec folder** here. A spec is a change proposal with three documents, written in order and approved one at a time:

```
specs/NNN-kebab-title/
  requirements.md   1. WHAT and WHY: user stories + EARS acceptance criteria
  design.md         2. HOW: contract diff to docs/SPEC.md, data/migrations, UI, security/privacy, ADRs
  tasks.md          3. WHO and WHEN: numbered tasks per owner agent, with files and verification
```

## How it relates to the other documents

| Document | Role | Changes when |
|---|---|---|
| [`docs/SPEC.md`](../docs/SPEC.md) | The **current** API and data contract. Client and server are built against it | A spec's `design.md` is approved; `/plan` applies the contract diff |
| `specs/NNN-*/` | **Change proposals**. Each one says how SPEC.md, the schema and the UI will change, and why | Written by `/spec` and `/plan`; executed by `/implement` |
| [`docs/SDD.md`](../docs/SDD.md) | The **design of the whole system** (architecture, data, security, privacy, ops) and the requirements traceability table (§3) | A spec adds requirements (new FR IDs) or changes the architecture |
| [`docs/adr/`](../docs/adr/README.md) | Individual decisions (dependency, architecture) with context and alternatives | A spec's design makes a decision that isn't obvious from the code |
| `TASKS.md` | The roll-up board: one heading per spec, its status and a task count | `/implement` finishes tasks |
| `PLAN.md` | Roadmap: which specs belong to which phase | A spec is created or done |

Rule of thumb: **SPEC.md is the truth about now; `specs/` is the record of how we got here and what comes next.** Never let `design.md` and SPEC.md disagree once a spec is `done`.

## Workflow

```mermaid
flowchart LR
  A["/spec feature"] --> R["requirements.md<br/>status: draft"]
  R --> G1{"Review gate 1<br/>user approves"}
  G1 -->|changes| R
  G1 -->|approved| P["/plan specs/NNN-…"]
  P --> D["design.md + tasks.md"]
  D --> G2{"Review gate 2<br/>user approves"}
  G2 -->|changes| D
  G2 -->|approved| S["Apply SPEC.md / ADR diff<br/>status: approved"]
  S --> I["/implement specs/NNN-…<br/>status: in-progress"]
  I --> T["/test + /review"]
  T -->|failures| I
  T -->|pass| Done["tick tasks, roll up TASKS.md<br/>status: done"]
```

1. **Requirements** (`/spec <feature>` → `architect`). Copy [`_template/requirements.md`](_template/requirements.md). Write user stories ("As a … I want … so that …") and acceptance criteria in **EARS** form:
   - Event-driven: `WHEN <trigger> THE SYSTEM SHALL <response>`
   - State-driven: `WHILE <state> THE SYSTEM SHALL <response>`
   - Unwanted behaviour: `IF <condition> THEN THE SYSTEM SHALL <response>`
   - Ubiquitous: `THE SYSTEM SHALL <response>`
   - Optional feature: `WHERE <feature is enabled> THE SYSTEM SHALL <response>`

   Each requirement gets an ID `FR-n` (continuing the numbering in [SDD §3](../docs/SDD.md#3-requirements-traceability)) and each criterion an ID `AC-n.m`. Non-functional requirements reference the `NFR-n` IDs in the SDD or add new ones. The architect lists open questions and **stops**.
2. **Review gate 1.** The user answers the questions and approves the requirements (or asks for changes). Nothing else is written before this.
3. **Design** (`/plan specs/NNN-…` → `architect`). Copy [`_template/design.md`](_template/design.md): exact contract diff to `docs/SPEC.md`, data model and migration (`server/src/migrations/`), UI changes per screen, SSE events, security and privacy notes (threats, PII class, retention), shared-shell changes the lead makes first, ADR drafts, and the test plan.
4. **Tasks** in the same step: copy [`_template/tasks.md`](_template/tasks.md). Numbered tasks, each with an **owner agent**, the **files** it may touch (no file has two owners), the **AC IDs** it satisfies, and how it is **verified**.
5. **Review gate 2.** The user approves design and tasks. Only then does `/plan` apply the SPEC.md diff, write the ADRs, add FR rows to SDD §3, add the spec heading to `TASKS.md`, and set the status to `approved`.
6. **Implement** (`/implement specs/NNN-…`). Status → `in-progress`. The lead does the shared-shell tasks, then launches one agent per owner in parallel. Agents tick their tasks in `tasks.md` (`[x]`) as they finish.
7. **Verify.** `/test` and `/review` run; failures go back to the owning agent. When every task is ticked and verified, the status becomes `done` and `TASKS.md` gets the roll-up line.

Small fixes (one file, no contract change) don't need a spec; note them in `TASKS.md`.

## Naming

- Folder: `specs/NNN-kebab-title/`. `NNN` is zero-padded and increments (`001`, `002`, …); never reuse a number, even if a spec is abandoned.
- The title is a short noun phrase: `003-photo-retention-purge`, not `003-add-the-purge-job-for-photos`.
- Requirement IDs are global and never reused: `FR-34` belongs to exactly one spec forever.

## Status lifecycle

Every file starts with a front-matter-style header line: `**Status:** draft · **Spec:** NNN · **Updated:** YYYY-MM-DD`.

| Status | Meaning | Set by |
|---|---|---|
| `draft` | Being written; may change freely | `/spec`, `/plan` |
| `approved` | Requirements and design accepted; SPEC.md and ADRs updated; tasks ready | `/plan` after review gate 2 |
| `in-progress` | `/implement` has started; tasks are being ticked | `/implement` |
| `done` | All tasks ticked and verified (`/test` PASS, `/review` no blocking findings) | `/implement` at the end |
| `superseded` | Replaced by a later spec (link to it) | lead |

`requirements.md`, `design.md` and `tasks.md` of one spec always carry the same status, except that `requirements.md` can be `approved` while the others are still `draft`.

## Index

| Spec | Title | Status | FRs |
|---|---|---|---|
| [001](001-mvp-visitor-management/requirements.md) | MVP visitor management (retrospective) | done | FR-1 … FR-22 |
| [002](002-production-readiness/requirements.md) | Production readiness | in-progress | FR-23 … FR-33 |

`/status` reads this table and the header line of each spec.
