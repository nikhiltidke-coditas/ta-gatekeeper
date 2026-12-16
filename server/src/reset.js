// `npm run reset`: delete the DB (and its WAL files) and uploads in DATA_DIR, then migrate + reseed.
// Removes only GateKeeper's own files so a misconfigured DATA_DIR can't wipe an unrelated folder.
const fs = require('node:fs')
const config = require('./config')

for (const f of [config.dbFile, `${config.dbFile}-wal`, `${config.dbFile}-shm`]) fs.rmSync(f, { force: true })
fs.rmSync(config.uploadDir, { recursive: true, force: true })
require('./db')
console.log(`DB reset and seeded (${config.dbFile})`)
