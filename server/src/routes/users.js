const express = require('express')
const bcrypt = require('bcryptjs')
const { db, nowIso } = require('../db')
const { requireRole } = require('../auth')
const { audit, HttpError } = require('../services')

const router = express.Router()
router.use(requireRole('admin'))

const ROLES = ['admin', 'ta', 'security']

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY id ASC').all())
})

router.post('/', (req, res) => {
  const { name, email, password, role } = req.body || {}
  const n = String(name || '').trim()
  const e = String(email || '').trim().toLowerCase()
  if (!n) throw new HttpError(400, 'Name is required')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, 'Valid email is required')
  if (!password || String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters')
  if (!ROLES.includes(role)) throw new HttpError(400, 'Role must be admin, ta or security')
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(e)) throw new HttpError(409, 'A user with this email already exists')
  const r = db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(n, e, bcrypt.hashSync(String(password), 10), role, nowIso())
  const id = Number(r.lastInsertRowid)
  audit(req.user.id, 'user_create', 'user', id, { email: e, role })
  res.status(201).json(db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(id))
})

module.exports = router
