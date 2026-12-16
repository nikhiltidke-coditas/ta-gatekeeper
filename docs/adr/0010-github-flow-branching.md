# 0010 — GitHub Flow (trunk-based) branching
**Status:** accepted · **Date:** 2026-12-16
**Context:** Until now commits went straight to `main`. With CI, security scanning, Claude PR review and tag-based deploys (ADR 0007), every change needs to pass checks before it reaches `main`. Small team, one production version, continuous delivery.
**Decision:** GitHub Flow.
- `main` is protected and always deployable.
- Short-lived branches: `spec/NNN-…` (tied to `specs/NNN-…`), `fix/…`, `docs/…`, `chore/…`, `hotfix/…`.
- Pull requests only, with required CI and security checks and one code-owner approval.
- Squash merge, Conventional Commits, and releases as semver tags on `main` (`release.yml` deploys).
- Hotfixes branch from the deployed tag and merge back through a PR.
- Claude follows the same rules (`.claude/rules/git-workflow.md`).

**Alternatives considered:**
- Git-flow (`develop`, `release/*`): heavier merges, and it only pays off when several versions are supported at once.
- Direct commits to `main`: no review gate, and CI would only catch problems after they landed.

**Consequences:** Every change gets CI, security scans and a Claude review before merging, and the history is one squashed commit per PR, which feeds the changelog. Merging takes slightly longer. Long-lived branches are discouraged, so big features must be split into specs.
