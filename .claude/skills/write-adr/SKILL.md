---
name: write-adr
description: Records a GateKeeper architecture decision as docs/adr/NNNN-title.md from docs/adr/template.md - next number, Status/Date, Context/Decision/Alternatives/Consequences filled in, index row in docs/adr/README.md, and links from the relevant spec or design doc. Use when asked to "write/record an ADR", when adding a dependency, changing architecture, storage, auth, infra or data-retention approach, or when a plan or design says "ADR needed".
---

# Write an ADR

When one is required: `.claude/rules/coding-standards.md` ("No new dependency without an ADR") and
`.claude/rules/architecture.md` ("Decisions"). The `architect` agent drafts ADRs during `/plan`; this
skill is the mechanics. Format: `docs/adr/template.md`. Examples: `docs/adr/0002-database-choice.md`,
`docs/adr/0005-masked-id-storage.md`.

## Steps
1. **Check it isn't already decided** - read the index in `docs/adr/README.md`. If an existing ADR
   covers it, either amend that one (only while it is `proposed`) or write a new ADR that supersedes it.
2. **Next number** - four digits, one more than the highest file:
   ```bash
   ls docs/adr/[0-9][0-9][0-9][0-9]-*.md | sed 's|.*/||' | sort | tail -1     # e.g. 0005-… → use 0006
   ```
   Other branches may be adding ADRs at the same time; re-check before merging and renumber yours if it clashes.
3. **File** - `docs/adr/NNNN-short-kebab-title.md`, copied from `template.md`. Keep the template's
   bold-label one-paragraph style (ADRs here are short: roughly 5-15 lines).
   - Title line: `# NNNN — <Decision as a statement>` (e.g. "Forward-only SQL migrations").
   - `**Status:**` `proposed` while under review → `accepted` when approved; old ADR gets
     `superseded by NNNN` and nothing else in it changes. `**Date:**` today, `YYYY-MM-DD`.
   - **Context** - the forces: requirement, constraint, risk (cite SPEC section, task, incident, law such as DPDP).
   - **Decision** - what we chose, specific enough to implement: library + version range, file paths,
     config/env vars, data shape.
   - **Alternatives considered** - each rejected option with the reason (cost, native deps, ops burden, privacy).
   - **Consequences** - what gets easier, what gets harder, follow-ups (tasks in `TASKS.md`,
     Phase 2 items, a future ADR). Be honest about the downsides.
4. **Index** - add a row to the table in `docs/adr/README.md`, in number order:
   `| [NNNN](NNNN-short-kebab-title.md) | <one-line decision> |`. For a supersede, append
   "(superseded by NNNN)" to the old row.
5. **Link it** from where the decision applies:
   - the feature's design doc, `specs/<NNN-feature>/design.md` → `## 8. Decisions` (template:
     `specs/_template/design.md`; workflow: `specs/README.md`, `docs/SDD.md`);
   - `docs/SPEC.md` if it changes the contract (e.g. the ID rules section links ADR 0005 style decisions);
   - `docs/architecture/*` if it changes the system design; the module `CLAUDE.md` if it changes a module rule;
   - the `TASKS.md` item that implements it.

## Checklist
- [ ] Not a duplicate; supersede chain updated if replacing an ADR
- [ ] Next free 4-digit number, kebab-case file name
- [ ] Status and Date set; all four sections filled, alternatives have reasons
- [ ] Index row in `docs/adr/README.md`
- [ ] Linked from the spec/design doc (and SPEC/architecture/CLAUDE.md where relevant)

## Verify
```bash
f=$(ls docs/adr/[0-9]*-*.md | sort | tail -1); echo "$f"
grep -c '^\*\*\(Status\|Context\|Decision\|Alternatives considered\|Consequences\):\*\*' "$f"   # 5 (older ADRs may lack Alternatives)
grep -q "$(basename "$f")" docs/adr/README.md && echo "indexed"
grep -rl "$(basename "$f" .md)" docs specs --include=*.md | grep -v "^docs/adr/"   # at least one linking doc
```
