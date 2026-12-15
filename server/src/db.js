const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const bcrypt = require('bcryptjs')

const DATA_DIR = path.join(__dirname, '..', 'data')
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
const DB_FILE = path.join(DATA_DIR, 'gatekeeper.db')

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const db = new DatabaseSync(DB_FILE)
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','ta','security')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS candidates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  position TEXT,
  interviewer_name TEXT,
  interviewer_email TEXT,
  scheduled_at TEXT NOT NULL,
  duration_minutes INTEGER DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'scheduled',
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_candidates_sched ON candidates(scheduled_at);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id),
  badge_code TEXT NOT NULL UNIQUE,
  check_in_at TEXT NOT NULL,
  expected_out_at TEXT NOT NULL,
  check_out_at TEXT,
  photo_file TEXT,
  id_photo_file TEXT,
  id_type TEXT,
  id_number_masked TEXT,
  checked_in_by INTEGER,
  checked_out_by INTEGER,
  extensions_count INTEGER DEFAULT 0,
  warned_at TEXT,
  overdue_notified_at TEXT,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_visits_status ON visits(status);
CREATE TABLE IF NOT EXISTS extensions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id INTEGER NOT NULL REFERENCES visits(id),
  minutes INTEGER NOT NULL,
  reason TEXT,
  by_user INTEGER,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  visit_id INTEGER,
  candidate_id INTEGER,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`)

const DEFAULT_SETTINGS = { warning_minutes: 10, default_duration: 60, max_extensions: 3 }

function nowIso() {
  return new Date().toISOString()
}

function seed() {
  const ins = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, String(v))

  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n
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
