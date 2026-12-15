const express = require('express')
const { db } = require('../db')
const { requireRole } = require('../auth')

const router = express.Router()

router.get('/', requireRole('admin'), (req, res) => {
  let limit = Number(req.query.limit) || 200
  limit = Math.max(1, Math.min(1000, Math.floor(limit)))
  const rows = db.prepare(`SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC LIMIT ?`).all(limit)
  res.json(rows)
})

module.exports = router
