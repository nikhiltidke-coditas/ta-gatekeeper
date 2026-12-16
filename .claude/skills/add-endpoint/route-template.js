// Template for a GateKeeper router. Copy into server/src/routes/<resource>.js (or copy just the
// handler into an existing router), rename `things`, and delete what you don't need.
// Conventions: .claude/rules/coding-standards.md · server/CLAUDE.md · docs/SPEC.md
const express = require('express')
const { db, nowIso } = require('../db')
const { requireRole } = require('../auth')
const { getVisit } = require('../serializers') // or a new serializeThing() exported from serializers.js
const { audit, notify, emitVisit, emitCandidate, HttpError } = require('../services')
const { toInt } = require('../utils')

const router = express.Router()

function loadVisit(id) {
  const row = db.prepare('SELECT * FROM visits WHERE id = ?').get(Number(id))
  if (!row) throw new HttpError(404, 'Visit not found')
  return row
}

// GET — "any" role in SPEC: requireAuth from index.js is enough. Literal paths before '/:id'.
router.get('/:id/thing', (req, res) => {
  const row = loadVisit(req.params.id)
  res.json(getVisit(row.id))
})

// POST — mutation: role guard, validate → write → audit → notify → emit → respond.
router.post('/:id/thing', requireRole('security', 'ta'), (req, res) => {
  const b = req.body || {}
  const row = loadVisit(req.params.id)
  if (row.status !== 'active') throw new HttpError(409, 'Only active visits can do the thing')
  const minutes = toInt(b.minutes)
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new HttpError(400, 'minutes must be between 5 and 120')
  const reason = String(b.reason || '').trim() || null

  // Prepared statements only; wrap multi-table writes in BEGIN/COMMIT (see POST /check-in).
  db.prepare('UPDATE visits SET expected_out_at = ? WHERE id = ?').run(nowIso(), row.id)

  // Masked or non-personal values only in audit details.
  audit(req.user.id, 'thing', 'visit', row.id, { minutes, reason })
  notify('extended', `Visit ${row.badge_code} did the thing (${minutes} min)`, { visitId: row.id, candidateId: row.candidate_id })
  const visit = emitVisit(row.id)
  emitCandidate(row.candidate_id)
  res.json(visit)
})

module.exports = router
// Mount (new router only) in server/src/index.js, after `app.use('/api', requireAuth)`:
//   app.use('/api/things', require('./routes/things'))
