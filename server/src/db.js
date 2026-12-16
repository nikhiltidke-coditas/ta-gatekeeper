const fs = require('node:fs')
const { DatabaseSync } = require('node:sqlite')
const bcrypt = require('bcryptjs')
const config = require('./config')
const { runMigrations } = require('./migrate')

const DATA_DIR = config.dataDir
const UPLOAD_DIR = config.uploadDir
const DB_FILE = config.dbFile

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const db = new DatabaseSync(DB_FILE)
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

// Schema lives in src/migrations/*.sql (forward-only). Seeding stays in code, after migrations.
runMigrations(db)

const DEFAULT_SETTINGS = { warning_minutes: 10, default_duration: 60, max_extensions: 3 }

function nowIso() {
  return new Date().toISOString()
}

function seed() {
  const ins = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, String(v))

  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n
  if (!config.seedDemo) {
    // Production path: no demo data; optionally bootstrap one admin on an empty DB.
    if (userCount === 0 && config.adminEmail && config.adminPassword) {
      db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
        .run('Administrator', config.adminEmail, bcrypt.hashSync(config.adminPassword, 10), 'admin', nowIso())
      console.log(`[seed] created admin user ${config.adminEmail}`)
    } else if (userCount === 0) {
      console.warn('[seed] no users exist; set ADMIN_EMAIL and ADMIN_PASSWORD to create the first admin')
    }
    return
  }

  if (userCount === 0) {
    const hash = bcrypt.hashSync('password123', 10)
    const u = db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    u.run('Admin User', 'admin@corp.test', hash, 'admin', nowIso())
    u.run('Ananya Iyer (TA)', 'ta@corp.test', hash, 'ta', nowIso())
    u.run('Ramesh Yadav (Security)', 'security@corp.test', hash, 'security', nowIso())
  }

  const candCount = db.prepare('SELECT COUNT(*) AS n FROM candidates').get().n
  if (candCount === 0) {
    const taId = db.prepare("SELECT id FROM users WHERE email = 'ta@corp.test'").get()?.id || null
    const today = new Date()
    const at = (h, m) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m, 0).toISOString()
    const demo = [
      ['Priya Sharma', 'priya.sharma@example.com', '+91 98200 11223', 'Backend Engineer', 'Rahul Mehta', 'rahul.mehta@corp.test', at(9, 30), 60],
      ['Arjun Reddy', 'arjun.reddy@example.com', '+91 99860 44551', 'Frontend Engineer', 'Sneha Kulkarni', 'sneha.kulkarni@corp.test', at(10, 30), 45],
      ['Kavya Nair', 'kavya.nair@example.com', '+91 97450 22339', 'Product Designer', 'Vikram Singh', 'vikram.singh@corp.test', at(11, 30), 60],
      ['Rohan Gupta', 'rohan.gupta@example.com', '+91 98110 77881', 'Data Analyst', 'Neha Joshi', 'neha.joshi@corp.test', at(13, 0), 90],
      ['Aditi Deshpande', 'aditi.deshpande@example.com', '+91 90040 55662', 'QA Engineer', 'Rahul Mehta', 'rahul.mehta@corp.test', at(14, 30), 60],
      ['Mohammed Faizan', 'faizan.m@example.com', '+91 93230 88774', 'DevOps Engineer', 'Sanjay Patil', 'sanjay.patil@corp.test', at(16, 0), 60],
    ]
    const c = db.prepare(`INSERT INTO candidates (name, email, phone, position, interviewer_name, interviewer_email,
      scheduled_at, duration_minutes, status, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', NULL, ?, ?, ?)`)
    for (const d of demo) c.run(...d, taId, nowIso(), nowIso())
  }
}

seed()

function getSettings() {
  const out = { ...DEFAULT_SETTINGS }
  for (const r of db.prepare('SELECT key, value FROM settings').all()) {
    const n = Number(r.value)
    out[r.key] = Number.isFinite(n) ? n : r.value
  }
  return out
}

module.exports = { db, DATA_DIR, UPLOAD_DIR, DB_FILE, nowIso, getSettings, DEFAULT_SETTINGS }
