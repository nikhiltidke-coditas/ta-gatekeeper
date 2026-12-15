const express = require('express')
const { db } = require('../db')
const { requireRole } = require('../auth')
const { dayBounds, csvEscape } = require('../utils')

const router = express.Router()

const COLUMNS = ['candidate', 'email', 'position', 'interviewer', 'check_in', 'expected_out', 'check_out',
  'duration_minutes', 'extensions', 'id_type', 'id_masked', 'status']

router.get('/visits.csv', requireRole('ta'), (req, res) => {
  const where = []
  const params = []
  if (req.query.from) { where.push('v.check_in_at >= ?'); params.push(dayBounds(req.query.from)[0]) }
  if (req.query.to) { where.push('v.check_in_at < ?'); params.push(dayBounds(req.query.to)[1]) }
  const rows = db.prepare(`SELECT v.*, c.name AS candidate_name, c.email AS candidate_email, c.position, c.interviewer_name
    FROM visits v JOIN candidates c ON c.id = v.candidate_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY v.check_in_at ASC`).all(...params)
  const now = Date.now()
  const lines = [COLUMNS.join(',')]
  for (const r of rows) {
    const end = r.check_out_at ? new Date(r.check_out_at).getTime() : now
    const dur = Math.round((end - new Date(r.check_in_at).getTime()) / 60000)
    lines.push([
      r.candidate_name, r.candidate_email, r.position, r.interviewer_name, r.check_in_at, r.expected_out_at,
      r.check_out_at, dur, r.extensions_count, r.id_type, r.id_number_masked, r.status,
    ].map(csvEscape).join(','))
  }
  const name = `visits${req.query.from ? '-' + req.query.from : ''}${req.query.to ? '-to-' + req.query.to : ''}.csv`
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`)
  res.send(lines.join('\r\n') + '\r\n')
})

module.exports = router
