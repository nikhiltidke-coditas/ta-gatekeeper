# Contributing

We use **GitHub Flow** (trunk-based): `main` is always deployable, all work happens on short-lived branches merged by pull request, and releases are tags on `main` ([ADR 0010](docs/adr/0010-github-flow-branching.md)).

```
main ─────●─────────●───────────●─────────●──────▶   protected, always deployable
           \       / \         /    tag v1.1.0 → release.yml → production
            ●──●──●   ●──●──●─●
     spec/003-…        fix/badge-qr-size
```

## Branches
| Type | Name | From → into |
|---|---|---|
| Feature (has a spec) | `spec/NNN-short-title` (matches `specs/NNN-…/`) | `main` → `main` |
| Bug fix | `fix/short-title` | `main` → `main` |
| Docs / chore | `docs/short-title`, `chore/short-title` | `main` → `main` |
| Dependencies | `deps/…` (Dependabot uses `dependabot/…`) | `main` → `main` |
| Hotfix | `hotfix/vX.Y.Z-short-title` | **deployed tag** → `main` |

Keep branches short-lived (days, not weeks). Rebase on `main` rather than merging `main` into your branch.

## Commits — Conventional Commits
```
<type>(<scope>): <imperative summary, ≤ 72 chars>

<why, not what — optional body>
```
- **Types:** `feat`, `fix`, `security`, `perf`, `refactor`, `docs`, `test`, `ci`, `build`, `chore`
- **Scopes:** `server`, `security`, `ta`, `admin`, `client`, `infra`, `ci`, `claude`, `sdd`, `spec-NNN`, `deps`

Examples: `feat(security): add ration card ID type`, `fix(ta): sort overdue visits first`, `security(server): rate-limit login`.
The `release` skill builds `CHANGELOG.md` from these types.

## Pull requests
1. Open a PR into `main`. The template links the spec and has the Definition of done checklist.
2. Required to merge:
   - CI: lint and build, E2E, Docker builds
   - Security: CodeQL, Semgrep, gitleaks, npm audit, dependency review
   - One approval from a code owner
   - The branch is up to date with `main`
3. Claude reviews automatically (`claude-review.yml`); comment `@claude` to ask it something.
4. **Squash merge** with a Conventional Commit title. The branch is deleted on merge.

## Releases
- Releases are semver tags on `main`: `vMAJOR.MINOR.PATCH`. Use the `release` skill, or tag manually after updating `CHANGELOG.md` and the package versions.
- Pushing a tag runs `release.yml`: images go to GHCR, then deploy to `production` after approval.
- **Rollback:** `infra/scripts/deploy.sh <previous-tag>` on the VM.

## Hotfix
```bash
git switch -c hotfix/v1.2.1-overdue-alert v1.2.0   # branch from the deployed tag
# fix + test, then open a PR into main (all checks still required)
# after merge: tag v1.2.1 on main → release.yml deploys it
```

## With Claude Code
Claude follows the same rules (`.claude/rules/git-workflow.md`):
- `/implement` works on `spec/NNN-…` and opens a PR. It never pushes to `main`.
- Large specs can give each agent its own git worktree.
- Commits use Conventional Commits and carry a `Co-Authored-By: Claude` trailer.
- Tags are pushed only after you confirm.
