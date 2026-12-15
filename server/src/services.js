// Shared side-effect helpers: audit log, notifications (+SSE), entity broadcasts.
const { db, nowIso } = require('./db')
const { broadcast } = require('./events')
const { getVisit, getCandidate, serializeNotification } = require('./serializers')

function audit(userId, action, entity, entityId, details) {
  db.prepare('INSERT INTO audit_log (user_id, action, entity, entity_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId ?? null, action, entity ?? null, entityId ?? null, details === undefined ? null : JSON.stringify(details), nowIso())
}

function notify(type, message, { visitId = null, candidateId = null } = {}) {
  const r = db.prepare('INSERT INTO notifications (type, message, visit_id, candidate_id, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)')
    .run(type, message, visitId, candidateId, nowIso())
  const n = serializeNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(r.lastInsertRowid))
  broadcast('notification', n)
  return n
}

function emitVisit(id) {
  const v = getVisit(id)
  if (v) broadcast('visit', v)
  return v
}

function emitCandidate(id) {
  const c = getCandidate(id)
  if (c) broadcast('candidate', c)
  return c
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

module.exports = { audit, notify, emitVisit, emitCandidate, HttpError }
