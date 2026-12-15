import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, fmtTime, todayStr, tokenUrl } from '../../api.js'
import { useEvents } from '../../useEvents.js'
import Countdown from '../../components/Countdown.jsx'
import StatusPill from '../../components/StatusPill.jsx'
import ReasonDialog from './ReasonDialog.jsx'

const FILTERS = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'expected', label: 'Expected', match: (c) => c.status === 'scheduled' },
  { key: 'onsite', label: 'On-site', match: (c) => c.status === 'checked_in' },
  { key: 'done', label: 'Done', match: (c) => c.status === 'checked_out' },
  { key: 'denied', label: 'Denied', match: (c) => c.status === 'denied' },
]

const isLate = (c, now) => c.status === 'scheduled' && new Date(c.scheduled_at).getTime() < now

function BadgeLookup() {
  const [code, setCode] = useState('')
  const [visit, setVisit] = useState(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function lookup(e) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (!c) return
    setBusy(true); setError(''); setMsg(''); setVisit(null)
    try {
      setVisit(await api(`/api/visits/badge/${encodeURIComponent(c)}`))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function checkOut() {
    setBusy(true); setError('')
    try {
      const v = await api(`/api/visits/${visit.id}/check-out`, { method: 'POST' })
      setMsg(`${v.candidate_name} checked out at ${fmtTime(v.check_out_at)}.`)
      setVisit(null)
      setCode('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card sec-lookup">
      <form className="row" onSubmit={lookup}>
        <input className="grow" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scan / enter badge code"
          aria-label="Badge code" autoCapitalize="characters" autoComplete="off" />
        <button className="btn primary" disabled={busy || !code.trim()}>{busy && !visit ? 'Looking up…' : 'Find'}</button>
      </form>
      {error && <div className="error">{error}</div>}
      {msg && <div className="success-msg">{msg}</div>}
      {visit && (
        <div className="sec-visit-card">
          <img className="sec-photo" src={tokenUrl(visit.photo_url)} alt={visit.candidate_name} />
          <div className="sec-visit-info">
            <strong>{visit.candidate_name}</strong>
            <div className="muted small">{visit.position} · host {visit.interviewer_name}</div>
            <div className="small">Badge <code>{visit.badge_code}</code> · in {fmtTime(visit.check_in_at)}</div>
            <div className="row">
              <StatusPill status={visit.status === 'active' && visit.is_overdue ? 'overdue' : visit.status} />
              {visit.status === 'active' && <Countdown expectedOutAt={visit.expected_out_at} />}
            </div>
            <div className="row">
              {visit.status === 'active'
                ? <button className="btn success" onClick={checkOut} disabled={busy}>{busy ? 'Checking out…' : 'Check out'}</button>
                : <span className="muted small">Already checked out {fmtTime(visit.check_out_at)}</span>}
              <button className="btn ghost" onClick={() => { setVisit(null); setCode('') }} disabled={busy}>Clear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Arrivals() {
  const nav = useNavigate()
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [dialog, setDialog] = useState(null) // { kind: 'deny'|'noshow', candidate }
  const [now, setNow] = useState(() => Date.now())
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    api(`/api/candidates?date=${todayStr()}`)
      .then((list) => { if (alive) { setCandidates(list); setError('') } })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [reloadKey])
  const reload = () => setReloadKey((k) => k + 1)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  useEvents((type, data) => {
    if (type === 'candidate') {
      if (!data.scheduled_at || new Date(data.scheduled_at).toLocaleDateString('en-CA') !== todayStr()) {
        // Moved off today: drop it if we had it.
        setCandidates((prev) => prev.filter((c) => c.id !== data.id))
        return
      }
      setCandidates((prev) => {
        const next = prev.some((c) => c.id === data.id)
          ? prev.map((c) => (c.id === data.id ? { ...c, ...data } : c))
          : [...prev, data]
        return next.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
      })
    } else if (type === 'visit') {
      setCandidates((prev) => prev.map((c) => (c.id === data.candidate_id
        ? { ...c, active_visit: data.status === 'active' ? data : null, status: data.status === 'active' ? 'checked_in' : c.status === 'checked_in' ? 'checked_out' : c.status }
        : c)))
    }
  })

  const replace = (updated) => setCandidates((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)))

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, candidates.filter(f.match).length])), [candidates])

  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter) || FILTERS[0]
    const term = q.trim().toLowerCase()
    return candidates.filter(f.match).filter((c) => !term
      || [c.name, c.phone, c.email].some((v) => String(v || '').toLowerCase().includes(term)))
  }, [candidates, filter, q])

  async function deny(reason) {
    replace(await api(`/api/candidates/${dialog.candidate.id}/deny`, { method: 'POST', body: { reason } }))
    setDialog(null)
  }
  async function noShow() {
    replace(await api(`/api/candidates/${dialog.candidate.id}/no-show`, { method: 'POST' }))
    setDialog(null)
  }

  return (
    <div className="sec-page">
      <div className="row between">
        <h2>Today's arrivals</h2>
        <span className="muted small">{new Date(now).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}</span>
      </div>

      <BadgeLookup />

      <div className="sec-toolbar">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or email" aria-label="Search" />
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" className={`chip ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>
              {f.label} <span className="sec-count">{counts[f.key]}</span>
            </button>
          ))}
        </div>
      </div>

      {error && <div className="error">{error} <button className="link" onClick={reload}>Retry</button></div>}
      {loading ? <p className="muted">Loading…</p> : visible.length === 0 ? (
        <div className="card muted">{candidates.length ? 'No candidates match this filter.' : 'No candidates scheduled today.'}</div>
      ) : (
        <div className="sec-list">
          {visible.map((c) => {
            const late = isLate(c, now)
            return (
              <div key={c.id} className={`card sec-item ${late ? 'late' : ''}`}>
                <div className="sec-item-main">
                  <div className="row">
                    <strong>{c.name}</strong>
                    <StatusPill status={c.status} />
                    {late && <span className="pill sec-late">Late</span>}
                  </div>
                  <div className="muted small">{c.position || '—'} · Interviewer: {c.interviewer_name || '—'}</div>
                  <div className="small">
                    Scheduled {fmtTime(c.scheduled_at)} · {c.duration_minutes} min
                    {c.phone && <> · {c.phone}</>}
                  </div>
                  {c.status === 'checked_in' && c.active_visit && (
                    <div className="small">In since {fmtTime(c.active_visit.check_in_at)} · <Countdown expectedOutAt={c.active_visit.expected_out_at} /></div>
                  )}
                </div>
                <div className="sec-item-actions">
                  {c.status === 'scheduled' && (
                    <>
                      <button className="btn primary" onClick={() => nav(`/security/check-in/${c.id}`)}>Check in</button>
                      <button className="btn danger sm" onClick={() => setDialog({ kind: 'deny', candidate: c })}>Deny</button>
                      <button className="btn ghost sm" onClick={() => setDialog({ kind: 'noshow', candidate: c })}>No-show</button>
                    </>
                  )}
                  {c.status === 'checked_in' && c.active_visit && (
                    <Link className="btn" to={`/badge/${c.active_visit.id}`}>View badge</Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {dialog?.kind === 'deny' && (
        <ReasonDialog title={`Deny entry — ${dialog.candidate.name}`} description="The TA team will be notified." confirmLabel="Deny entry"
          onSubmit={deny} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'noshow' && (
        <ReasonDialog title={`Mark ${dialog.candidate.name} as no-show?`} description={`Scheduled at ${fmtTime(dialog.candidate.scheduled_at)}.`}
          confirmLabel="Mark no-show" required={null} onSubmit={noShow} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}
