## Summary
<!-- What changes and why, in a few lines. -->

## Spec
<!-- Link the spec this implements, e.g. specs/003-badge-reprint/ (see specs/README.md).
     Small fixes with no spec: say "no spec" and why. -->
Spec: specs/NNN-…
Closes #

## Type
- [ ] Feature
- [ ] Bug fix
- [ ] Refactor / chore
- [ ] Docs / CI / infra

## Definition of done (CLAUDE.md)
- [ ] Matches `docs/SPEC.md`, or the spec is updated in this PR
- [ ] Client build passes (`npm --prefix client run build`)
- [ ] oxlint passes with no errors (`npx --prefix client oxlint client/src`)
- [ ] `bash scripts/e2e.sh` passes on a fresh DB (new endpoint: happy path + one negative case added)
- [ ] `TASKS.md` updated
- [ ] ADR added in `docs/adr/` if this adds a dependency or changes architecture
- [ ] ID rules changed in **both** `server/src/idValidation.js` and `client/src/idValidation.js` (or not touched)

## Privacy check (required if this touches candidates, IDs, photos, logs or exports)
- [ ] No full government ID number is stored, logged or returned (only `maskId` / `XXXX1234`)
- [ ] Photos are served only through the authenticated photo routes, never statically
- [ ] New routes have the right `requireRole` guard
- [ ] Every mutation writes `audit_log` and broadcasts an SSE event
- [ ] N/A: no personal data touched

## Screenshots (UI changes)
<!-- Before / after. Include 375px width and dark mode where the layout changed. -->

## Notes for reviewers
<!-- Risky areas, follow-ups, anything you want a second look at. -->
