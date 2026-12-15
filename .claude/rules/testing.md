# Testing rules

- A task is done only when `oxlint`, `vite build` and `bash scripts/e2e.sh` all pass on a fresh DB.
- A new endpoint or behaviour gets a step in `scripts/e2e.sh` covering the happy path, plus one negative case (validation error or wrong role).
- `scripts/e2e.sh` must stay self-contained: it logs in with the seed users, creates its own data, and exits non-zero on the first failure with a clear message.
- Time-based behaviour (scheduler) is tested by moving `expected_out_at` into the past, not by sleeping for real durations.
- UI behaviour that curl can't cover goes on the manual checklist in `docs/testing/e2e-strategy.md`.
- Report results as PASS/FAIL with evidence. Never claim a pass you didn't run.
