import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtDateTime, fmtTime, tokenUrl } from '../../api.js'
import { useEvents } from '../../useEvents.js'
import Countdown from '../../components/Countdown.jsx'
import ExtendDialog from '../../components/ExtendDialog.jsx'
import ReasonDialog from './ReasonDialog.jsx'

const ENDING_SOON_SECS = 10 * 60

const byExpected = (a, b) => new Date(a.expected_out_at) - new Date(b.expected_out_at)
const remaining = (v, now) => Math.round((new Date(v.expected_out_at).getTime() - now) / 1000)

export default function OnSite() {
  const [visits, setVisits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [extending, setExtending] = useState(null)
  const [checkingOut, setCheckingOut] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    api('/api/visits/active')
      .then((list) => { if (alive) { setVisits(list); setError('') } })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [reloadKey])
  const reload = () => setReloadKey((k) => k + 1)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])

  const upsert = useCallback((v) => {
    setVisits((prev) => (v.status === 'active'
      ? [...prev.filter((x) => x.id !== v.id), v]
      : prev.filter((x) => x.id !== v.id)))
  }, [])

  useEvents((type, data) => { if (type === 'visit') upsert(data) })

  const sorted = useMemo(() => [...visits].sort(byExpected), [visits])
  const summary = useMemo(() => {
    let soon = 0
    let overdue = 0
    for (const v of visits) {
      const r = remaining(v, now)
      if (r < 0) overdue++
      else if (r <= ENDING_SOON_SECS) soon++
    }
    return { total: visits.length, soon, overdue }
  }, [visits, now])

  async function checkOut() {
    const v = await api(`/api/visits/${checkingOut.id}/check-out`, { method: 'POST' })
    upsert(v)
    setCheckingOut(null)
  }

  return (
    <div className="sec-page">
      <div className="row between no-print">
        <h2>On-site visitors</h2>
        <button className="btn" onClick={() => window.print()} disabled={!visits.length}>🖨 Print evacuation list</button>
      </div>

      <div className="sec-stats no-print">
        <div className="card"><div className="stat">{summary.total}</div><div className="stat-label">On-site</div></div>
        <div className="card"><div className="stat sec-warn">{summary.soon}</div><div className="stat-label">Ending ≤10 min</div></div>
        <div className="card"><div className="stat sec-danger">{summary.overdue}</div><div className="stat-label">Overdue</div></div>
      </div>

      {error && <div className="error no-print">{error} <button className="link" onClick={reload}>Retry</button></div>}

      <div className="no-print">
        {loading ? <p className="muted">Loading…</p> : sorted.length === 0 ? (
          <div className="card muted">Nobody is on-site right now. <Link to="/security">Go to arrivals</Link></div>
        ) : (
          <div className="sec-list">
            {sorted.map((v) => {
              const r = remaining(v, now)
              const cls = r < 0 ? 'overdue' : r <= ENDING_SOON_SECS ? 'soon' : ''
              return (
                <div key={v.id} className={`card sec-item sec-onsite ${cls}`}>
                  <img className="sec-thumb" src={tokenUrl(v.photo_url)} alt={v.candidate_name} loading="lazy" />
                  <div className="sec-item-main">
                    <strong>{v.candidate_name}</strong>
                    <div className="muted small">{v.position || '—'} · Interviewer: {v.interviewer_name || '—'}</div>
                    <div className="small">
                      In {fmtTime(v.check_in_at)} · Until {fmtTime(v.expected_out_at)} · Badge <code>{v.badge_code}</code>
                      {v.extensions_count > 0 && <> · Extended ×{v.extensions_count}</>}
                    </div>
                    <Countdown expectedOutAt={v.expected_out_at} />
                  </div>
                  <div className="sec-item-actions">
                    <button className="btn sm" onClick={() => setExtending(v)}>Extend</button>
                    <button className="btn success sm" onClick={() => setCheckingOut(v)}>Check out</button>
                    <Link className="btn ghost sm" to={`/badge/${v.id}`}>Badge</Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <section className="print-only sec-evac">
        <h2>Evacuation roster — visitors on-site</h2>
        <p>Printed {fmtDateTime(new Date(now).toISOString())} · {sorted.length} visitor(s)</p>
        <table>
          <thead><tr><th>#</th><th>Name</th><th>Position</th><th>Interviewer</th><th>Checked in</th><th>Badge</th><th>Accounted</th></tr></thead>
          <tbody>
            {sorted.map((v, i) => (
              <tr key={v.id}>
                <td>{i + 1}</td><td>{v.candidate_name}</td><td>{v.position}</td><td>{v.interviewer_name}</td>
                <td>{fmtTime(v.check_in_at)}</td><td>{v.badge_code}</td><td>☐</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {extending && <ExtendDialog visit={extending} onClose={() => setExtending(null)} onDone={upsert} />}
      {checkingOut && (
        <ReasonDialog title={`Check out ${checkingOut.candidate_name}?`} danger={false} required={null} confirmLabel="Check out"
          description={`Badge ${checkingOut.badge_code} · checked in ${fmtTime(checkingOut.check_in_at)}. Collect the visitor badge.`}
          onSubmit={checkOut} onClose={() => setCheckingOut(null)} />
      )}
    </div>
  )
}
