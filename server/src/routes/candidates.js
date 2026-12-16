const express = require('express')
const { db, nowIso, getSettings } = require('../db')
const { requireRole } = require('../auth')
const { serializeCandidate, getCandidate, VISIT_SELECT, serializeVisit } = require('../serializers')
const { audit, notify, emitCandidate, HttpError } = require('../services')
const { dayBounds, parseDateIso, parseCsv, toInt } = require('../utils')

const router = express.Router()

const STATUSES = ['scheduled', 'checked_in', 'checked_out', 'denied', 'no_show', 'cancelled']
const TEXT_FIELDS = ['name', 'email', 'phone', 'position', 'interviewer_name', 'interviewer_email', 'notes']
// Columns PATCH may update. The UPDATE statement is built only from this constant list.
const UPDATABLE_COLUMNS = [...TEXT_FIELDS, 'scheduled_at', 'duration_minutes', 'status']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Validate & normalise candidate input. `partial` = PATCH semantics.
function cleanCandidate(body, partial) {
  const out = {}
  for (const f of TEXT_FIELDS) {
    if (body[f] !== undefined) out[f] = body[f] === null ? null : String(body[f]).trim()
  }
  if (!partial || out.name !== undefined) {
    if (!out.name) throw new HttpError(400, 'Name is required')
  }
  for (const f of ['email', 'interviewer_email']) {
    if (out[f]) {
      out[f] = out[f].toLowerCase()
      if (!EMAIL_RE.test(out[f])) throw new HttpError(400, `Invalid ${f.replace('_', ' ')}`)
    }
  }
  if (!partial || body.scheduled_at !== undefined) {
    const iso = parseDateIso(body.scheduled_at)
    if (!iso) throw new HttpError(400, 'scheduled_at must be a valid date/time')
    out.scheduled_at = iso
  }
  if (body.duration_minutes !== undefined && body.duration_minutes !== null && body.duration_minutes !== '') {
    const d = toInt(body.duration_minutes)
    if (!Number.isInteger(d) || d < 5 || d > 480) throw new HttpError(400, 'duration_minutes must be 5..480')
    out.duration_minutes = d
  } else if (!partial) {
    out.duration_minutes = getSettings().default_duration
  }
  return out
}

function insertCandidate(data, userId) {
  const ts = nowIso()
  const r = db.prepare(`INSERT INTO candidates (name, email, phone, position, interviewer_name, interviewer_email,
      scheduled_at, duration_minutes, status, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)`).run(
    data.name, data.email ?? null, data.phone ?? null, data.position ?? null, data.interviewer_name ?? null,
    data.interviewer_email ?? null, data.scheduled_at, data.duration_minutes, data.notes ?? null, userId, ts, ts)
  return Number(r.lastInsertRowid)
}

function loadCandidate(id) {
  const row = db.prepare('SELECT * FROM candidates WHERE id = ?').get(Number(id))
  if (!row) throw new HttpError(404, 'Candidate not found')
  return row
}

function setStatus(id, status) {
  db.prepare('UPDATE candidates SET status = ?, updated_at = ? WHERE id = ?').run(status, nowIso(), id)
}

router.get('/', (req, res) => {
  const where = []
  const params = []
  if (req.query.date) {
    const [s, e] = dayBounds(req.query.date)
    where.push('scheduled_at >= ? AND scheduled_at < ?')
    params.push(s, e)
  }
  if (req.query.status) {
    const sts = String(req.query.status).split(',').map((x) => x.trim()).filter(Boolean)
    if (sts.length) {
      where.push(`status IN (${sts.map(() => '?').join(',')})`)
      params.push(...sts)
    }
  }
  if (req.query.q) {
    const q = `%${String(req.query.q).trim().toLowerCase()}%`
    where.push(`(LOWER(name) LIKE ? OR LOWER(IFNULL(email,'')) LIKE ? OR LOWER(IFNULL(phone,'')) LIKE ?
      OR LOWER(IFNULL(position,'')) LIKE ? OR LOWER(IFNULL(interviewer_name,'')) LIKE ?)`)
    params.push(q, q, q, q, q)
  }
  const sql = `SELECT * FROM candidates ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY scheduled_at ASC, id ASC`
  res.json(db.prepare(sql).all(...params).map(serializeCandidate))
})

router.post('/', requireRole('ta'), (req, res) => {
  const data = cleanCandidate(req.body || {}, false)
  const id = insertCandidate(data, req.user.id)
  audit(req.user.id, 'candidate_create', 'candidate', id, { name: data.name, scheduled_at: data.scheduled_at })
  res.status(201).json(emitCandidate(id))
})

router.post('/import', requireRole('ta'), (req, res) => {
  const csv = req.body && req.body.csv
  if (typeof csv !== 'string' || !csv.trim()) throw new HttpError(400, 'csv is required')
  const rows = parseCsv(csv)
  if (rows.length < 1) throw new HttpError(400, 'CSV is empty')
  const header = rows[0].fields.map((h) => h.trim().toLowerCase())
  for (const req_ of ['name', 'scheduled_at']) {
    if (!header.includes(req_)) throw new HttpError(400, `CSV header must include "${req_}"`)
  }
  let created = 0
  const errors = []
  const ids = []
  for (const row of rows.slice(1)) {
    try {
      const obj = {}
      header.forEach((h, i) => { obj[h] = row.fields[i] !== undefined ? row.fields[i].trim() : undefined })
      for (const k of Object.keys(obj)) if (obj[k] === '') obj[k] = undefined
      const data = cleanCandidate(obj, false)
      ids.push(insertCandidate(data, req.user.id))
      created++
    } catch (e) {
      errors.push({ line: row.line, error: e.message })
    }
  }
  audit(req.user.id, 'candidate_import', 'candidate', null, { created, errors: errors.length, ids })
  for (const id of ids) emitCandidate(id)
  res.json({ created, errors })
})

router.get('/:id', (req, res) => {
  const row = loadCandidate(req.params.id)
  const visits = db.prepare(`${VISIT_SELECT} WHERE v.candidate_id = ? ORDER BY v.check_in_at DESC`).all(row.id).map((v) => serializeVisit(v))
  res.json({ ...serializeCandidate(row), visits })
})

router.patch('/:id', requireRole('ta'), (req, res) => {
  const row = loadCandidate(req.params.id)
  const body = req.body || {}
  const data = cleanCandidate(body, true)
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new HttpError(400, 'Invalid status')
    if (body.status !== row.status) {
      if (!['scheduled', 'cancelled'].includes(body.status)) {
        throw new HttpError(400, 'Status can only be set to scheduled or cancelled here; use check-in/out, deny or no-show actions')
      }
      if (row.status === 'checked_in') throw new HttpError(409, 'Candidate is currently checked in')
      data.status = body.status
    }
  }
  const cols = UPDATABLE_COLUMNS.filter((c) => data[c] !== undefined)
  if (cols.length) {
    db.prepare(`UPDATE candidates SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
      .run(...cols.map((c) => data[c]), nowIso(), row.id)
  }
  audit(req.user.id, 'candidate_update', 'candidate', row.id, data)
  res.json(emitCandidate(row.id))
})

router.delete('/:id', requireRole('ta'), (req, res) => {
  const row = loadCandidate(req.params.id)
  if (row.status === 'checked_in') throw new HttpError(409, 'Candidate is checked in; check them out first')
  setStatus(row.id, 'cancelled')
  audit(req.user.id, 'candidate_cancel', 'candidate', row.id, { previous_status: row.status })
  emitCandidate(row.id)
  res.json({ ok: true })
})

router.post('/:id/deny', requireRole('security'), (req, res) => {
  const row = loadCandidate(req.params.id)
  if (!['scheduled', 'no_show'].includes(row.status)) {
    throw new HttpError(409, `Cannot deny a candidate who is ${row.status.replace('_', ' ')}`)
  }
  const reason = String((req.body && req.body.reason) || '').trim() || 'No reason given'
  setStatus(row.id, 'denied')
  audit(req.user.id, 'deny', 'candidate', row.id, { reason })
  notify('denied', `${row.name} was denied entry${row.position ? ` (${row.position})` : ''}: ${reason}`, { candidateId: row.id })
  res.json(emitCandidate(row.id))
})

router.post('/:id/no-show', requireRole('ta', 'security'), (req, res) => {
  const row = loadCandidate(req.params.id)
  if (row.status !== 'scheduled') throw new HttpError(409, `Only scheduled candidates can be marked no-show (current: ${row.status})`)
  setStatus(row.id, 'no_show')
  audit(req.user.id, 'no_show', 'candidate', row.id, {})
  res.json(emitCandidate(row.id))
})

module.exports = router
