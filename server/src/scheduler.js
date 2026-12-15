const { db, nowIso, getSettings } = require('./db')
const { notify, emitVisit } = require('./services')

const INTERVAL_MS = 30000

function tick(now = Date.now()) {
  const { warning_minutes } = getSettings()
  const warnMs = Number(warning_minutes || 0) * 60000
  const rows = db.prepare(`
    SELECT v.id, v.candidate_id, v.expected_out_at, v.warned_at, v.overdue_notified_at, c.name AS candidate_name
    FROM visits v JOIN candidates c ON c.id = v.candidate_id
    WHERE v.status = 'active'`).all()
  const result = { warned: 0, overdue: 0 }
  for (const v of rows) {
    const exp = new Date(v.expected_out_at).getTime()
    let changed = false
    if (now >= exp - warnMs && !v.warned_at) {
      // An already-overdue visit only gets the overdue alert below, not a stale "ends in 0 min".
      db.prepare('UPDATE visits SET warned_at = ? WHERE id = ?').run(nowIso(), v.id)
      if (now < exp) {
        const mins = Math.ceil((exp - now) / 60000)
        notify('time_warning', `${v.candidate_name}'s visit ends in ${mins} min`, { visitId: v.id, candidateId: v.candidate_id })
        result.warned++
      }
      changed = true
    }
    if (now >= exp && !v.overdue_notified_at) {
      const over = Math.floor((now - exp) / 60000)
      db.prepare('UPDATE visits SET overdue_notified_at = ? WHERE id = ?').run(nowIso(), v.id)
      notify('overdue', `${v.candidate_name}'s visit is overdue${over > 0 ? ` by ${over} min` : ''} — please check out or extend`, { visitId: v.id, candidateId: v.candidate_id })
      result.overdue++
      changed = true
    }
    if (changed) emitVisit(v.id)
  }
  return result
}

let timer = null
function start() {
  if (timer) return
  timer = setInterval(() => {
    try { tick() } catch (e) { console.error('[scheduler] tick failed', e) }
  }, INTERVAL_MS)
  timer.unref?.()
  try { tick() } catch (e) { console.error('[scheduler] tick failed', e) }
}
function stop() {
  clearInterval(timer)
  timer = null
}

module.exports = { tick, start, stop, INTERVAL_MS }
