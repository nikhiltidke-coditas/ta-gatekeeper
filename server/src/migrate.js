// Forward-only SQL migrations. Files in src/migrations/ named `NNN-description.sql` are applied
// in numeric order, each in its own transaction, and recorded in `schema_migrations`.
// Run on every startup (db.js) and standalone via `npm run migrate`.
const fs = require('node:fs')
const path = require('node:path')

const MIGRATIONS_DIR = path.join(__dirname, 'migrations')
const FILE_RE = /^(\d{3})-[a-z0-9][a-z0-9-]*\.sql$/

function listMigrations() {
  const seen = new Map()
  for (const name of fs.readdirSync(MIGRATIONS_DIR)) {
    if (!name.endsWith('.sql')) continue
    const m = FILE_RE.exec(name)
    if (!m) throw new Error(`Bad migration file name "${name}" (expected NNN-description.sql)`)
    const version = Number(m[1])
    if (seen.has(version)) throw new Error(`Duplicate migration number ${m[1]}: ${seen.get(version)} and ${name}`)
    seen.set(version, name)
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([version, name]) => ({ version, name }))
}

function runMigrations(db, { log = console.log } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`)
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version))
  const record = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
  let count = 0
  for (const { version, name } of listMigrations()) {
    if (applied.has(version)) continue
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8')
    db.exec('BEGIN')
    try {
      db.exec(sql)
      record.run(version, name, new Date().toISOString())
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw new Error(`Migration ${name} failed: ${err.message}`, { cause: err })
    }
    log(`[migrate] applied ${name}`)
    count++
  }
  return count
}

module.exports = { runMigrations, listMigrations, MIGRATIONS_DIR }

if (require.main === module) {
  const { DatabaseSync } = require('node:sqlite')
  const config = require('./config')
  fs.mkdirSync(config.uploadDir, { recursive: true })
  const db = new DatabaseSync(config.dbFile)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  try {
    const n = runMigrations(db)
    console.log(n ? `[migrate] ${n} migration(s) applied to ${config.dbFile}` : `[migrate] up to date (${config.dbFile})`)
  } catch (err) {
    console.error(`[migrate] ${err.message}`)
    process.exitCode = 1
  } finally {
    db.close()
  }
}
