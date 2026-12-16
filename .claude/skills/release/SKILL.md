---
name: release
description: Cuts a GateKeeper release - semantic version bump kept in sync across server/package.json and client/package.json, CHANGELOG.md entry generated from git log since the last tag (Security/Features/Fixes/Docs/Chore), full verification (oxlint, build, e2e), a "chore(release): vX.Y.Z" PR into protected main, then an annotated vX.Y.Z tag on main pushed only after the user confirms. Use when asked to "release", "cut a release", "bump the version", "tag vX.Y.Z" or "ship to production".
---

# Release

Pushing a `v*.*.*` tag triggers `.github/workflows/release.yml` → builds and pushes the images to
GHCR → **deploys to production**. Everything before the push is local and reversible; the push is not.
Run the `security-audit` skill first for any release that touches auth, routes, uploads or dependencies.

## 1. Preconditions
```bash
git status --porcelain          # must be empty
git switch main && git pull --ff-only   # release from an up-to-date main (GitHub Flow, ADR 0010)
git fetch --tags && git describe --tags --abbrev=0   # last tag, e.g. v1.2.0 (none yet → first release)
```

## 2. Pick the version (SemVer)
From `git log --oneline <last-tag>..HEAD` (or the full log for the first release):
- **major** - breaking API/contract change in `docs/SPEC.md`, removed env var, migration that needs manual steps;
- **minor** - new endpoint, page, ID type, setting or migration that is additive;
- **patch** - fixes, security patches, docs, chore only.
Tell the user the proposed `X.Y.Z` and why before editing anything.

## 3. Bump both packages (keep them identical)
```bash
npm --prefix server version X.Y.Z --no-git-tag-version
npm --prefix client version X.Y.Z --no-git-tag-version
grep '"version"' server/package.json client/package.json    # both X.Y.Z
```
This also updates each `package-lock.json`; commit those too.

## 4. CHANGELOG.md
Create it at the repo root if missing (`# Changelog` + one line on the format). Insert the new entry
**above** the previous one using [changelog-template.md](changelog-template.md). Source:
```bash
git log --no-merges --pretty='%h %s' <last-tag>..HEAD
```
Group by subject prefix/keywords: `feat`/add → Features · `fix` → Fixes · `sec`/security/CVE/auth/
privacy → Security · `docs`/ADR/spec → Docs · everything else (`chore`, `ci`, `refactor`, `test`,
`build`, deps) → Chore. Rewrite each subject as one user-facing line with its short hash; drop noise
(typos, merge fixups). Fill **Upgrade notes** from new migrations (`server/src/migrations/`), new
env vars (`server/src/config.js`, `infra/`) and SPEC changes.

## 5. Verify (all must pass on a fresh DB before committing)
```bash
npx --prefix client oxlint client/src
npm --prefix client run build
npm --prefix server run reset        # with the app stopped
npm run dev                          # in the background
bash scripts/e2e.sh                  # "All N checks passed."
node .claude/skills/add-id-type/scripts/check-id-sync.mjs
```
Stop the dev server afterwards. Any FAIL → stop the release and report.

## 6. Release PR (main is protected, so the bump goes through a PR)
```bash
git switch -c chore/release-vX.Y.Z
git add server/package.json server/package-lock.json client/package.json client/package-lock.json CHANGELOG.md
git commit -m "chore(release): vX.Y.Z"
git push -u origin chore/release-vX.Y.Z
gh pr create --base main --title "chore(release): vX.Y.Z" --body "<CHANGELOG entry>"
```
Wait for the required checks and an approval. A human squash-merges it.

## 7. Tag - only after explicit user confirmation
Show the user: version, CHANGELOG entry, verification results, and that the tag push **deploys to production**.
Ask "Tag `vX.Y.Z` on main and push it now?" and wait. On **yes**:
```bash
git switch main && git pull --ff-only          # now contains the squash-merged release commit
git tag -a vX.Y.Z -m "GateKeeper vX.Y.Z" -m "<paste the CHANGELOG entry body>"
git push origin vX.Y.Z
gh run list --workflow release.yml --limit 1   # watch it; report the run URL and result
```
On **no**, leave the tag unpushed (`git tag -d vX.Y.Z` to drop it). Never move or delete a tag that has been pushed; release a new patch instead.
**Hotfix:** branch `hotfix/vX.Y.Z-title` from the deployed tag, open a PR into main, then tag the patch from main (CONTRIBUTING.md).

## Checklist
- [ ] Clean tree, correct branch, last tag found
- [ ] Version chosen with SemVer reason; server and client `version` identical
- [ ] CHANGELOG entry grouped, with upgrade notes
- [ ] oxlint, build, e2e on fresh DB, ID sync - all PASS
- [ ] `chore(release): vX.Y.Z` PR merged; annotated tag on main
- [ ] User confirmed before push; release workflow result reported
