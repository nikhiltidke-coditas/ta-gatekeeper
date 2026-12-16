# Git workflow rules (GitHub Flow — ADR 0010, CONTRIBUTING.md)

- **Never commit or push to `main`.** Before the first commit of a task, make sure you're on a branch:
  - `spec/NNN-title` for spec work (same NNN as `specs/NNN-…/`)
  - `fix/…`, `docs/…` or `chore/…` otherwise
  - Branch from an up-to-date `main`: `git fetch && git switch -c <branch> origin/main`.
- **Commits:** Conventional Commits, `type(scope): summary` (see CONTRIBUTING.md for types and scopes). One logical change per commit. End each message with the attribution trailer from the session.
- **Never commit** `.env` files, `server/data/`, Terraform state or `*.tfvars`, keys, or real personal data.
- **Pull requests:** `gh pr create --base main` using `.github/pull_request_template.md`. Link the spec and fill in the Definition of done checklist honestly (unchecked if not verified).
- **Keep up to date:** rebase on `origin/main`. Force-push only your own feature branch, with `--force-with-lease`. Never rewrite `main` or pushed tags.
- **Merging:** squash merge, done by a human after the checks and the review pass. Don't merge your own PR unless the user asks.
- **Tags/releases:** only through the `release` skill and only after explicit user confirmation, because a tag push deploys to production.
- **Parallel agents:** for large specs, give each agent its own worktree (`git worktree add ../gk-<module> -b spec/NNN-title-<module>`), then merge the module branches into the spec branch before the PR.
