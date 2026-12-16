# 0006 — Forward-only SQL migrations
**Status:** accepted · **Date:** 2026-12-16
**Context:** The schema lived in `db.js` as `CREATE TABLE IF NOT EXISTS`, which can't evolve a production database (adding columns, indexes, backfills). Spec 002 introduces a real deployment with persistent data.
**Decision:** Numbered SQL files in `server/src/migrations/NNN-description.sql`, applied in order at startup (and by `npm run migrate`), each in its own transaction, recorded in `schema_migrations(version, name, applied_at)`. Forward-only: never edit a merged migration; fix it with a new one. `001-initial-schema.sql` is the MVP schema. Seed data stays in code. The `db-migration` skill encodes the procedure.
**Alternatives considered:** Knex/umzug/Prisma migrations (a new dependency and ORM concepts for ~7 tables); down migrations (rarely safe with real data; restore from backup instead).
**Consequences:** Schema changes are reviewable SQL and reproducible on a fresh DB. Rollback means restoring a backup (`infra/scripts/backup.sh`), so take one before a release with migrations.
