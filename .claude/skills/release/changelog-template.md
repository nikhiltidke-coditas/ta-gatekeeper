## [X.Y.Z] - YYYY-MM-DD

<!-- One line per change, user-facing wording, newest first inside each group.
     Drop empty groups. Link spec/ADR/PR where useful. No personal data, no secrets. -->

### Security
- Login is rate-limited per IP and email (`LOGIN_RATE_LIMIT`). (abc1234)

### Features
- TA can export the visit report as CSV for any date range. (abc1234)

### Fixes
- An overdue visit no longer also gets an "ends in 0 min" warning. (abc1234)

### Docs
- ADR 0006: forward-only SQL migrations. (abc1234)

### Chore
- CI: run e2e on every pull request. (abc1234)

**Upgrade notes:** new env vars, migrations applied on start (`server/src/migrations/NNN-*.sql`),
breaking API changes from `docs/SPEC.md`. Write "None." if there are none.

[X.Y.Z]: https://github.com/nikhiltidke-coditas/ta-gatekeeper/compare/vPREV...vX.Y.Z
