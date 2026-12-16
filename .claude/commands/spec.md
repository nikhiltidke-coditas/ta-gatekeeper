---
description: Start a spec — write specs/NNN-…/requirements.md (user stories + EARS criteria) with the architect, ask clarifying questions, and wait for approval
argument-hint: <feature description>
---
Feature request: $ARGUMENTS

1. Read `specs/README.md` (workflow, naming, statuses) and its Index table. Pick the next free number `NNN` (never reuse one) and a short kebab-case title, e.g. `specs/003-photo-retention-purge/`.
2. Use the `architect` agent to write `specs/NNN-title/requirements.md` from `specs/_template/requirements.md`, as described in its definition:
   - Context, goals and non-goals, actors.
   - User stories with acceptance criteria in EARS form (`WHEN … THE SYSTEM SHALL …`, `IF … THEN …`, `WHILE …`, `WHERE …`).
   - New requirement IDs continue the global numbering after the highest `FR-n` in `docs/SDD.md` §3.1; criteria are `AC-n.m`. Reference existing `NFR-n` IDs or propose new ones.
   - Privacy and data: any new personal data, its class (SDD §5.5) and retention.
   - Numbered **open questions** for anything ambiguous.
   - Header: `**Status:** draft`.
3. Add the spec to the Index table in `specs/README.md` with status `draft`.
4. Show the user the requirements and the open questions. **Stop and wait.** Do not write `design.md`, `tasks.md`, SPEC.md or code.
5. When the user answers, have the architect update `requirements.md`. When the user approves, set its status line to `approved`, tick its Approval box, and suggest `/plan specs/NNN-title`.
