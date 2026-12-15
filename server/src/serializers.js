const { db } = require('./db')

const VISIT_SELECT = `
  SELECT v.*, c.name AS candidate_name, c.position AS position, c.interviewer_name AS interviewer_name
  FROM visits v JOIN candidates c ON c.id = v.candidate_id`

function serializeVisit(row, now = Date.now()) {
  if (!row) return null
  const exp = new Date(row.expected_out_at).getTime()
  const end = row.status === 'active' ? now : new Date(row.check_out_at || row.expected_out_at).getTime()
  const remaining_seconds = Math.round((exp - end) / 1000)
  return {
    id: row.id,
    candidate_id: row.candidate_id,
    candidate_name: row.candidate_name,
    position: row.position,
    interviewer_name: row.interviewer_name,
    badge_code: row.badge_code,
    check_in_at: row.check_in_at,
    expected_out_at: row.expected_out_at,
    check_out_at: row.check_out_at,
    id_type: row.id_type,
    id_number_masked: row.id_number_masked,
    extensions_count: row.extensions_count,
    status: row.status,
    photo_url: `/api/visits/${row.id}/photo`,
    id_photo_url: `/api/visits/${row.id}/id-photo`,
    remaining_seconds,
    is_overdue: row.status === 'active' && remaining_seconds < 0,
  }
}

function getVisitRow(id) {
  return db.prepare(`${VISIT_SELECT} WHERE v.id = ?`).get(id)
}

function getVisit(id) {
  return serializeVisit(getVisitRow(id))
}

function getActiveVisitForCandidate(candidateId) {
  const row = db.prepare(`${VISIT_SELECT} WHERE v.candidate_id = ? AND v.status = 'active' ORDER BY v.id DESC LIMIT 1`).get(candidateId)
  return serializeVisit(row)
}

function serializeCandidate(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    position: row.position,
    interviewer_name: row.interviewer_name,
    interviewer_email: row.interviewer_email,
    scheduled_at: row.scheduled_at,
    duration_minutes: row.duration_minutes,
    status: row.status,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    active_visit: getActiveVisitForCandidate(row.id),
  }
}

function getCandidate(id) {
  return serializeCandidate(db.prepare('SELECT * FROM candidates WHERE id = ?').get(id))
}

function serializeNotification(row) {
  if (!row) return null
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    visit_id: row.visit_id,
    candidate_id: row.candidate_id,
    is_read: row.is_read ? 1 : 0,
    created_at: row.created_at,
  }
}

module.exports = {
  VISIT_SELECT, serializeVisit, getVisitRow, getVisit, serializeCandidate, getCandidate,
  getActiveVisitForCandidate, serializeNotification,
}
