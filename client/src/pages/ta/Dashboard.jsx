import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, tokenUrl, fmtTime, todayStr } from '../../api.js'
import { useFetch } from './useFetch.js'
import { useEvents } from '../../useEvents.js'
import Countdown from '../../components/Countdown.jsx'
import StatusPill from '../../components/StatusPill.jsx'
import ExtendDialog from '../../components/ExtendDialog.jsx'
import { fmtMinutes } from './helpers.js'
import { Loading, Empty } from './ui.jsx'

const STAT_TILES = [
  ['scheduled_today', 'Scheduled today'],
  ['checked_in_now', 'On-site now'],
  ['completed_today', 'Completed'],
  ['overdue_now', 'Overdue', 'danger'],
  ['denied_today', 'Denied'],
  ['no_show_today', 'No-show'],
  ['avg_visit_minutes_today', 'Avg visit', null, true],
]

const remainingMs = (v, now) => new Date(v.expected_out_at).getTime() - now

export default function Dashboard() {
  const today = todayStr()
  const statsQ = useFetch('/api/dashboard/stats')
  const activeQ = useFetch('/api/visits/active')
  const scheduleQ = useFetch(`/api/candidates?date=${today}`)
  const settingsQ = useFetch('/api/settings')
  const stats = statsQ.data
  const active = activeQ.data
  const schedule = scheduleQ.data
  const settings = settingsQ.data || { warning_minutes: 10, max_extensions: 3 }
  const [actionError, setActionError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [extending, setExtending] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const timer = useRef(null)
  const error = actionError || statsQ.error || activeQ.error || scheduleQ.error

  const { reload: rStats } = statsQ
  const { reload: rActive } = activeQ
  const { reload: rSchedule } = scheduleQ
  const load = useCallback(() => { rStats(); rActive(); rSchedule() }, [rStats, rActive, rSchedule])

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000)
    const poll = setInterval(load, 60000) // safety net if SSE drops
    return () => { clearInterval(tick); clearInterval(poll); clearTimeout(timer.current) }
  }, [load])

  // Debounced refresh on live events
  useEvents((type) => {
    if (type !== 'visit' && type !== 'candidate') return
    clearTimeout(timer.current)
    timer.current = setTimeout(load, 300)
  })

  const warnMs = (Number(settings.warning_minutes) || 10) * 60000

  const sorted = useMemo(() => {
    if (!active) return []
    return [...active].sort((a, b) => remainingMs(a, now) - remainingMs(b, now))
  }, [active, now])

  const alerts = sorted.filter((v) => remainingMs(v, now) <= warnMs)
  const late = (schedule || []).filter((c) => c.status === 'scheduled' && new Date(c.scheduled_at).getTime() < now)

  async function checkOut(v) {
    if (!window.confirm(`Check out ${v.candidate_name}?`)) return
    setBusyId(`out-${v.id}`)
    try {
      await api(`/api/visits/${v.id}/check-out`, { method: 'POST' })
      setActionError('')
      load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function markNoShow(c) {
    if (!window.confirm(`Mark ${c.name} as no-show?`)) return
    setBusyId(`ns-${c.id}`)
    try {
      await api(`/api/candidates/${c.id}/no-show`, { method: 'POST' })
      setActionError('')
      load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="ta-page">
      <div className="row between">
        <h2>Live Board</h2>
        <span className="muted small">{statsQ.loading || activeQ.loading ? 'Refreshing…' : '● Live'}</span>
      </div>
      {error && <div className="error">{error}</div>}

      {alerts.length > 0 && (
        <div className="ta-alert-strip" role="alert">
          <strong>⚠ Ending soon / overdue:</strong>
          {alerts.map((v) => (
            <span key={v.id} className={`ta-alert-item ${remainingMs(v, now) < 0 ? 'overdue' : 'warning'}`}>
              {v.candidate_name} · <Countdown expectedOutAt={v.expected_out_at} warningMinutes={settings.warning_minutes} />
            </span>
          ))}
        </div>
      )}

      <div className="ta-stats">
        {STAT_TILES.map(([key, label, tone, isMinutes]) => (
          <div key={key} className={`card ta-stat ${tone && stats?.[key] > 0 ? `tone-${tone}` : ''}`}>
            <div className="stat">
              {stats ? (isMinutes ? (stats[key] ? fmtMinutes(stats[key]) : '—') : stats[key] ?? 0) : '…'}
            </div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      <section className="ta-section">
        <h3>On-site now {active && <span className="muted">({active.length})</span>}</h3>
        {!active ? <Loading /> : sorted.length === 0 ? (
          <Empty>No visitors on-site right now.</Empty>
        ) : (
          <div className="ta-board">
            {sorted.map((v) => {
              const rem = remainingMs(v, now)
              const cls = rem < 0 ? 'overdue' : rem <= warnMs ? 'warning' : ''
              const maxed = v.extensions_count >= (Number(settings.max_extensions) || 3)
              return (
                <div key={v.id} className={`card ta-visit ${cls}`}>
                  <div className="ta-visit-top">
                    {v.photo_url
                      ? <img className="ta-thumb" src={tokenUrl(v.photo_url)} alt={v.candidate_name} />
                      : <div className="ta-thumb ta-thumb-empty">👤</div>}
                    <div className="ta-visit-info">
                      <strong>{v.candidate_name}</strong>
                      <div className="muted small">{v.position || '—'}</div>
                      <div className="small">Interviewer: {v.interviewer_name || '—'}</div>
                    </div>
                  </div>
                  <div className="ta-visit-meta small">
                    <span>In {fmtTime(v.check_in_at)}</span>
                    <span>Out by {fmtTime(v.expected_out_at)}</span>
                    <span>Ext. {v.extensions_count}/{settings.max_extensions}</span>
                  </div>
                  <div className="ta-visit-timer">
                    <Countdown expectedOutAt={v.expected_out_at} warningMinutes={settings.warning_minutes} />
                  </div>
                  <div className="row">
                    <button className="btn sm" onClick={() => setExtending(v)} disabled={maxed} title={maxed ? 'Max extensions reached' : ''}>
                      Extend
                    </button>
                    <button className="btn sm primary" onClick={() => checkOut(v)} disabled={busyId === `out-${v.id}`}>
                      {busyId === `out-${v.id}` ? 'Checking out…' : 'Check out'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="ta-section">
        <div className="row between">
          <h3>Today&apos;s schedule {late.length > 0 && <span className="pill pill-overdue">{late.length} late</span>}</h3>
          <Link to="/ta/candidates" className="small">Manage candidates →</Link>
        </div>
        {!schedule ? <Loading /> : schedule.length === 0 ? (
          <Empty>No interviews scheduled today.</Empty>
        ) : (
          <ul className="ta-timeline">
            {schedule.map((c) => {
              const isLate = c.status === 'scheduled' && new Date(c.scheduled_at).getTime() < now
              const mins = Math.round((now - new Date(c.scheduled_at).getTime()) / 60000)
              return (
                <li key={c.id} className={`ta-timeline-item ${isLate ? 'late' : ''} status-${c.status}`}>
                  <div className="ta-tl-time">{fmtTime(c.scheduled_at)}</div>
                  <div className="ta-tl-body">
                    <div className="row between">
                      <strong>{c.name}</strong>
                      <StatusPill status={c.status} />
                    </div>
                    <div className="muted small">
                      {c.position || '—'} · {c.interviewer_name || '—'} · {c.duration_minutes} min
                    </div>
                    {isLate && (
                      <div className="row ta-late-row">
                        <span className="ta-late-text small">Late by {fmtMinutes(mins)}</span>
                        <button className="btn sm danger" onClick={() => markNoShow(c)} disabled={busyId === `ns-${c.id}`}>
                          {busyId === `ns-${c.id}` ? 'Marking…' : 'Mark no-show'}
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {extending && (
        <ExtendDialog visit={extending} onClose={() => setExtending(null)} onDone={() => load()} />
      )}
    </div>
  )
}
