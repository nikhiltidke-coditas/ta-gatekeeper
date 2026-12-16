# 0009 — Spec-driven development with Claude Code
**Status:** accepted · **Date:** 2026-12-16
**Context:** ADR 0004 (contract first) let parallel agents build the MVP without conflicts. As features grow, we need the *why* and the acceptance criteria to be reviewable before code, and traceable afterwards.
**Decision:** Every change starts as `specs/NNN-title/`: `requirements.md` (user stories, EARS acceptance criteria) → approval → `design.md` (SPEC.md diff, data/migrations, UI, security/privacy, ADRs) and `tasks.md` (owner agent, files, verification) → approval → `/implement`. `docs/SPEC.md` stays the current contract; `docs/SDD.md` keeps FR/NFR traceability. Claude commands `/spec`, `/plan` and `/implement` and the `architect` agent follow this flow.
**Alternatives considered:** Issues/PR descriptions only (rationale gets lost); a single growing design doc (hard to review per change).
**Consequences:** A little more writing up front; in return each change gets two review gates, clean task splits for parallel agents, and an audit trail from requirement to code. Small fixes can skip straight to a PR.
