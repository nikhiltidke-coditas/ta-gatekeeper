const express = require('express')
const { db, nowIso } = require('../db')
const { dayBounds, todayStr } = require('../utils')

const router = express.Router()

router.get('/stats', (req, res) => {
  const [s, e] = dayBounds(req.query.date || todayStr())
  const now = nowIso()
  const one = (sql, ...p) => db.prepare(sql).get(...p)
  const candStatus = (st) => one('SELECT COUNT(*) AS n FROM candidates WHERE scheduled_at >= ? AND scheduled_at < ? AND status = ?', s, e, st).n
  const avg = one(`SELECT AVG((julianday(check_out_at) - julianday(check_in_at)) * 1440) AS m FROM visits
    WHERE status = 'completed' AND check_out_at >= ? AND check_out_at < ?`, s, e).m
  res.json({
    scheduled_today: one("SELECT COUNT(*) AS n FROM candidates WHERE scheduled_at >= ? AND scheduled_at < ? AND status != 'cancelled'", s, e).n,
    checked_in_now: one("SELECT COUNT(*) AS n FROM visits WHERE status = 'active'").n,
    completed_today: one("SELECT COUNT(*) AS n FROM visits WHERE status = 'completed' AND check_out_at >= ? AND check_out_at < ?", s, e).n,
    overdue_now: one("SELECT COUNT(*) AS n FROM visits WHERE status = 'active' AND expected_out_at < ?", now).n,
    denied_today: candStatus('denied'),
    no_show_today: candStatus('no_show'),
    avg_visit_minutes_today: avg == null ? 0 : Math.round(avg * 10) / 10,
  })
})

module.exports = router
