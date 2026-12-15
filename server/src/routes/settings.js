const express = require('express')
const { db, getSettings } = require('../db')
const { requireRole } = require('../auth')
const { audit, HttpError } = require('../services')

const router = express.Router()

const RULES = {
  warning_minutes: [1, 120],
  default_duration: [5, 480],
  max_extensions: [0, 20],
}

router.get('/', (req, res) => {
  const s = getSettings()
  res.json({ warning_minutes: s.warning_minutes, default_duration: s.default_duration, max_extensions: s.max_extensions })
})

router.put('/', requireRole('admin'), (req, res) => {
  const body = req.body || {}
  const changes = {}
  for (const [k, [min, max]] of Object.entries(RULES)) {
    if (body[k] === undefined || body[k] === null || body[k] === '') continue
    const n = Number(body[k])
    if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${k} must be an integer between ${min} and ${max}`)
    changes[k] = n
  }
  const up = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  for (const [k, v] of Object.entries(changes)) up.run(k, String(v))
  audit(req.user.id, 'settings_update', 'settings', null, changes)
  const s = getSettings()
  res.json({ warning_minutes: s.warning_minutes, default_duration: s.default_duration, max_extensions: s.max_extensions })
})

module.exports = router
