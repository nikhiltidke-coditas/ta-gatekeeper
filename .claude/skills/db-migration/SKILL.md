---
name: db-migration
description: Makes a GateKeeper SQLite schema change through the forward-only migrations convention - new server/src/migrations/NNN-description.sql with the next number, serializer and SPEC data-model updates, seed changes, a dry run of `npm --prefix server run migrate` on a copy of the DB, and e2e on a fresh DB. Use when asked to "add a column/table/index", "change the schema", "write a migration", or when a feature needs new stored fields.
---

# Database migration

Context: `server/src/migrate.js` (runner), `server/src/db.js` (connection, `seed()`, `getSettings()`),
`server/src/config.js` (`DATA_DIR` → `dbFile`), `docs/adr/0002-database-choice.md`,
`.claude/rules/coding-standards.md`. The runner applies `server/src/migrations/NNN-*.sql` in numeric
order, **each file in its own transaction**, records it in `schema_migrations`, and runs on every
server start (`db.js`) as well as via `npm --prefix server run migrate`. It rejects bad names
(`^\d{3}-[a-z0-9-]+\.sql$`) and duplicate numbers. Baseline schema: `001-initial-schema.sql`.

## Rules
- **Forward-only.** Never edit, rename or delete a migration that has been merged or applied
  anywhere. Fix a mistake with a new migration.
- **Next number.** `ls server/src/migrations/*.sql | tail -1` → use the next three-digit number;
  name it `NNN-short-kebab-description.sql` (e.g. `004-visit-retention.sql`). Check open branches/PRs
  for a clash before merging.
- **Idempotent where SQLite allows:** `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`,
  `INSERT OR IGNORE` for settings rows. `ALTER TABLE … ADD COLUMN` has no `IF NOT EXISTS`;
  `schema_migrations` guarantees it runs once, and the per-file transaction rolls back a partial file.
- No `BEGIN`/`COMMIT` inside the file (the runner already wraps it), and no data that depends on
  the clock or environment; demo data belongs in `seed()`.
- **Additive first.** Add nullable columns or columns with a `DEFAULT`. Dropping or renaming a
  column means: new column → backfill → switch code → drop in a later release (table rebuild in SQLite).
- **Privacy.** No column for a full ID number, raw biometric template or unmasked document data
  (`docs/adr/0005-masked-id-storage.md`). New personal-data columns → run the `privacy-check` skill.
- Timestamps are `TEXT` ISO-8601 UTC; status enums are `TEXT` documented in SPEC (add a `CHECK` only on new tables).

## Steps
1. **SPEC** - update the table in `docs/SPEC.md` → **Data model (SQLite)**; if a spec folder exists,
   also `specs/<NNN-feature>/design.md` → `## 3. Data model and migration`. New fields exposed over the API also go in **Object shapes**.
2. **Migration file** - `server/src/migrations/NNN-description.sql`:
   ```sql
   -- NNN: why this change exists (feature / task link)
   CREATE TABLE IF NOT EXISTS visit_purges (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     visit_id INTEGER NOT NULL REFERENCES visits(id),
     purged_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_visit_purges_visit ON visit_purges(visit_id);
   INSERT OR IGNORE INTO settings (key, value) VALUES ('photo_retention_days', '30');
   ALTER TABLE visits ADD COLUMN purged_at TEXT;
   ```
3. **Serializers** - add new fields explicitly in `server/src/serializers.js`
   (`serializeVisit`, `serializeCandidate`, `serializeNotification`). Internal columns (file paths,
   hashes) are never added to output. If `VISIT_SELECT` needs a joined column, add it there.
4. **Settings** - a new setting also needs `DEFAULT_SETTINGS` in `db.js`, the `RULES` range in
   `server/src/routes/settings.js` and the GET/PUT response shape.
5. **Seed** - demo data lives in `seed()` in `server/src/db.js` (runs after migrations; skipped
   in production when demo seeding is off). Update it only if the new column needs demo values.
6. **Routes / e2e** - code that reads or writes the column follows the `add-endpoint` skill.

## Checklist
- [ ] Next free number, new file only, no edits to older migrations
- [ ] `IF NOT EXISTS` / `INSERT OR IGNORE` where possible; `ADD COLUMN` isolated
- [ ] SPEC data model (+ `specs/<feature>/design.md`) updated
- [ ] Serializer lists new public fields explicitly
- [ ] Settings defaults/ranges and seed updated if relevant
- [ ] No full ID numbers or unmasked personal data stored

## Verify
1. **On a copy of the existing DB** (`DATA_DIR` points the runner at another folder):
   ```bash
   C="$TMPDIR/gk-migrate"; rm -rf "$C"; mkdir -p "$C"
   node -e "new (require('node:sqlite').DatabaseSync)('server/data/gatekeeper.db').exec(\"VACUUM INTO '$C/gatekeeper.db'\")"
   DATA_DIR="$C" npm --prefix server run migrate   # "[migrate] applied NNN-…"
   DATA_DIR="$C" npm --prefix server run migrate   # "[migrate] up to date" (second run is a no-op)
   node -e "const d=new (require('node:sqlite').DatabaseSync)('$C/gatekeeper.db');console.log(d.prepare('SELECT version,name FROM schema_migrations').all(),d.prepare('PRAGMA table_info(visits)').all().map(c=>c.name).join(','))"
   ```
   A failure rolls the file back; fix it (it was never applied) and rerun on a fresh copy.
2. **Fresh DB**: stop `npm run dev`, `npm --prefix server run reset`, start `npm run dev`,
   `bash scripts/e2e.sh` - all PASS.
3. `npm --prefix client run build` if client code changed. `rm -rf "$TMPDIR/gk-migrate"` when done.
