const express = require('express')
const { db } = require('../db')
const { serializeNotification } = require('../serializers')

const router = express.Router()

router.get('/', (req, res) => {
  const unread = req.query.unread === '1' || req.query.unread === 'true'
  const rows = db.prepare(`SELECT * FROM notifications ${unread ? 'WHERE is_read = 0' : ''} ORDER BY id DESC LIMIT 100`).all()
  res.json(rows.map(serializeNotification))
})

router.post('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run()
  res.json({ ok: true })
})

router.post('/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(Number(req.params.id))
  res.json({ ok: true })
})

module.exports = router
