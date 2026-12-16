const fs = require('node:fs')
const path = require('node:path')
const express = require('express')
const { db, nowIso, getSettings, UPLOAD_DIR } = require('../db')
const { requireRole } = require('../auth')
const { VISIT_SELECT, serializeVisit, getVisitRow } = require('../serializers')
const { audit, notify, emitVisit, emitCandidate, HttpError } = require('../services')
const { validateId } = require('../idValidation')
const { dayBounds, saveDataUrlImage, removeUpload, randomBadge, toInt } = require('../utils')

const router = express.Router()

function loadVisit(id) {
  const row = getVisitRow(Number(id))
  if (!row) throw new HttpError(404, 'Visit not found')
  return row
}

function uniqueBadge() {
  const exists = db.prepare('SELECT 1 FROM visits WHERE badge_code = ?')
  for (let i = 0; i < 50; i++) {
    const code = randomBadge()
    if (!exists.get(code)) return code
  }
  throw new HttpError(500, 'Could not generate a unique badge code')
}

router.post('/check-in', requireRole('security'), (req, res) => {
  const b = req.body || {}
  const candidateId = Number(b.candidateId)
  const cand = db.prepare('SELECT * FROM candidates WHERE id = ?').get(candidateId)
  if (!cand) throw new HttpError(404, 'Candidate not found')
  if (['checked_in', 'denied', 'cancelled'].includes(cand.status)) {
    throw new HttpError(409, `Candidate is ${cand.status.replace('_', ' ')} and cannot be checked in`)
  }
  if (db.prepare("SELECT 1 FROM visits WHERE candidate_id = ? AND status = 'active'").get(candidateId)) {
    throw new HttpError(409, 'Candidate already has an active visit')
  }
  if (b.nameMatchConfirmed !== true) throw new HttpError(400, 'Confirm that the name on the ID matches the candidate')
  if (b.consent !== true) throw new HttpError(400, 'Candidate consent is required')
  const idv = validateId(b.idType, b.idNumber)
  if (!idv.valid) throw new HttpError(400, `Invalid ID: ${idv.message}`)

  const settings = getSettings()
  let duration = toInt(b.durationMinutes)
  if (duration === null) duration = cand.duration_minutes || settings.default_duration
  if (!Number.isInteger(duration) || duration < 5 || duration > 480) throw new HttpError(400, 'durationMinutes must be 5..480')

  if (!b.photo) throw new HttpError(400, 'Candidate photo is required')
  if (!b.idPhoto) throw new HttpError(400, 'ID photo is required')
  const photoFile = saveDataUrlImage(b.photo, 'Candidate photo')
  let idPhotoFile
  try {
    idPhotoFile = saveDataUrlImage(b.idPhoto, 'ID photo')
  } catch (e) {
    removeUpload(photoFile)
    throw e
  }

  const now = new Date()
  const expected = new Date(now.getTime() + duration * 60000)
  let visitId
  try {
    db.exec('BEGIN')
    const r = db.prepare(`INSERT INTO visits (candidate_id, badge_code, check_in_at, expected_out_at, check_out_at,
        photo_file, id_photo_file, id_type, id_number_masked, checked_in_by, checked_out_by, extensions_count,
        warned_at, overdue_notified_at, status)
        VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, NULL, 0, NULL, NULL, 'active')`).run(
      candidateId, uniqueBadge(), now.toISOString(), expected.toISOString(), photoFile, idPhotoFile,
      b.idType, idv.masked, req.user.id)
    visitId = Number(r.lastInsertRowid)
    db.prepare("UPDATE candidates SET status = 'checked_in', updated_at = ? WHERE id = ?").run(nowIso(), candidateId)
    audit(req.user.id, 'check_in', 'visit', visitId, {
      candidate_id: candidateId, id_type: b.idType, id_number_masked: idv.masked, duration_minutes: duration,
    })
    db.exec('COMMIT')
  } catch (e) {
    try { db.exec('ROLLBACK') } catch { /* ignore */ }
    removeUpload(photoFile)
    removeUpload(idPhotoFile)
    throw e
  }

  const who = cand.interviewer_name || 'the interviewer'
  notify('arrival', `${cand.name} arrived for ${cand.position || 'an interview'} — interviewer ${who} notified`, { visitId, candidateId })
  // Interviewer email is not built yet (PLAN.md Phase 3). Log IDs only — no names or emails in app logs.
  console.log(`[notify] (email stub) arrival: candidate #${candidateId}, visit #${visitId}`)
  const visit = emitVisit(visitId)
  emitCandidate(candidateId)
  res.status(201).json(visit)
})

router.get('/active', (req, res) => {
  const rows = db.prepare(`${VISIT_SELECT} WHERE v.status = 'active' ORDER BY v.expected_out_at ASC`).all()
  const now = Date.now()
  res.json(rows.map((r) => serializeVisit(r, now)))
})

router.get('/badge/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase()
  const row = db.prepare(`${VISIT_SELECT} WHERE v.badge_code = ?`).get(code)
  if (!row) throw new HttpError(404, 'No visit found for this badge')
  res.json(serializeVisit(row))
})

router.get('/', (req, res) => {
  const where = []
  const params = []
  if (req.query.from) { where.push('v.check_in_at >= ?'); params.push(dayBounds(req.query.from)[0]) }
  if (req.query.to) { where.push('v.check_in_at < ?'); params.push(dayBounds(req.query.to)[1]) }
  const rows = db.prepare(`${VISIT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY v.check_in_at DESC LIMIT 1000`).all(...params)
  const now = Date.now()
  res.json(rows.map((r) => serializeVisit(r, now)))
})

router.get('/:id', (req, res) => {
  const row = loadVisit(req.params.id)
  const extensions = db.prepare(`SELECT e.*, u.name AS by_user_name FROM extensions e LEFT JOIN users u ON u.id = e.by_user
    WHERE e.visit_id = ? ORDER BY e.created_at ASC`).all(row.id)
  res.json({ ...serializeVisit(row), extensions })
})

function sendImage(field) {
  return (req, res) => {
    const row = loadVisit(req.params.id)
    const file = row[field]
    if (!file) throw new HttpError(404, 'Image not found')
    const full = path.join(UPLOAD_DIR, path.basename(file))
    if (!fs.existsSync(full)) throw new HttpError(404, 'Image not found')
    res.setHeader('Content-Type', file.endsWith('.png') ? 'image/png' : 'image/jpeg')
    res.setHeader('Cache-Control', 'no-store') // candidate/ID photos are PII; never cache
    res.send(fs.readFileSync(full))
  }
}
router.get('/:id/photo', sendImage('photo_file'))
router.get('/:id/id-photo', sendImage('id_photo_file'))

router.post('/:id/check-out', requireRole('security', 'ta'), (req, res) => {
  const row = loadVisit(req.params.id)
  if (row.status !== 'active') throw new HttpError(409, 'Visit is already checked out')
  const now = new Date()
  db.prepare("UPDATE visits SET check_out_at = ?, checked_out_by = ?, status = 'completed' WHERE id = ?").run(now.toISOString(), req.user.id, row.id)
  db.prepare("UPDATE candidates SET status = 'checked_out', updated_at = ? WHERE id = ?").run(nowIso(), row.candidate_id)
  const mins = Math.round((now.getTime() - new Date(row.check_in_at).getTime()) / 60000)
  audit(req.user.id, 'check_out', 'visit', row.id, { candidate_id: row.candidate_id, duration_minutes: mins })
  notify('checked_out', `${row.candidate_name} checked out after ${mins} min (badge ${row.badge_code})`, { visitId: row.id, candidateId: row.candidate_id })
  const visit = emitVisit(row.id)
  emitCandidate(row.candidate_id)
  res.json(visit)
})

router.post('/:id/extend', requireRole('security', 'ta'), (req, res) => {
  const row = loadVisit(req.params.id)
  if (row.status !== 'active') throw new HttpError(409, 'Only active visits can be extended')
  const minutes = toInt((req.body || {}).minutes)
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new HttpError(400, 'minutes must be between 5 and 120')
  const reason = String((req.body || {}).reason || '').trim() || null
  const { max_extensions } = getSettings()
  if (row.extensions_count >= max_extensions) throw new HttpError(409, `Maximum of ${max_extensions} extensions reached`)
  // Extend from the later of the current expected end or now (so overdue visits get real time back).
  const base = Math.max(new Date(row.expected_out_at).getTime(), Date.now())
  const newExpected = new Date(base + minutes * 60000).toISOString()
  db.prepare(`UPDATE visits SET expected_out_at = ?, extensions_count = extensions_count + 1,
    warned_at = NULL, overdue_notified_at = NULL WHERE id = ?`).run(newExpected, row.id)
  db.prepare('INSERT INTO extensions (visit_id, minutes, reason, by_user, created_at) VALUES (?, ?, ?, ?, ?)').run(row.id, minutes, reason, req.user.id, nowIso())
  audit(req.user.id, 'extend', 'visit', row.id, { minutes, reason, new_expected_out_at: newExpected })
  notify('extended', `${row.candidate_name}'s visit extended by ${minutes} min by ${req.user.name}${reason ? ` — ${reason}` : ''}`, { visitId: row.id, candidateId: row.candidate_id })
  const visit = emitVisit(row.id)
  emitCandidate(row.candidate_id)
  res.json(visit)
})

module.exports = router
