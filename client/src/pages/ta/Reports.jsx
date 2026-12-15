import { useMemo, useState } from 'react'
import { tokenUrl, fmtDateTime, todayStr } from '../../api.js'
import StatusPill from '../../components/StatusPill.jsx'
import { dateStrOffset, fmtMinutes, visitMinutes } from './helpers.js'
import { Loading, Empty } from './ui.jsx'
import { useFetch } from './useFetch.js'

const wasOverdue = (v) => {
  if (!v.expected_out_at) return false
  if (v.check_out_at) return new Date(v.check_out_at) > new Date(v.expected_out_at)
  return !!v.is_overdue
}

export default function Reports() {
  const [from, setFrom] = useState(dateStrOffset(-6))
  const [to, setTo] = useState(todayStr())
  const invalid = !!(from && to && from > to)
  const { data: visits, error, loading } = useFetch(from && to && !invalid ? `/api/visits?from=${from}&to=${to}` : null)

  const summary = useMemo(() => {
    const list = visits || []
    const durations = list.map(visitMinutes).filter((m) => m != null)
    return {
      total: list.length,
      avg: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
      extensions: list.reduce((a, v) => a + (Number(v.extensions_count) || 0), 0),
      overdue: list.filter(wasOverdue).length,
    }
  }, [visits])

  const csvHref = tokenUrl(`/api/reports/visits.csv?from=${from}&to=${to}`)

  return (
    <div className="ta-page">
      <div className="row between">
        <h2>Reports</h2>
        <a className={`btn primary no-print ${invalid ? 'ta-disabled' : ''}`} href={invalid ? undefined : csvHref} download>
          Export CSV
        </a>
      </div>

      <div className="card ta-filters no-print">
        <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <div className="chips ta-chips-inline">
          {[['Today', 0], ['7 days', -6], ['30 days', -29]].map(([label, off]) => (
            <button key={label} type="button" className="chip" onClick={() => { setFrom(dateStrOffset(off)); setTo(todayStr()) }}>{label}</button>
          ))}
        </div>
      </div>

      {invalid && <div className="error">“From” date must be on or before “To” date.</div>}
      {error && <div className="error">{error}</div>}

      <div className="ta-stats">
        <div className="card ta-stat"><div className="stat">{visits ? summary.total : '…'}</div><div className="stat-label">Total visits</div></div>
        <div className="card ta-stat"><div className="stat">{visits ? fmtMinutes(summary.avg) : '…'}</div><div className="stat-label">Avg duration</div></div>
        <div className="card ta-stat"><div className="stat">{visits ? summary.extensions : '…'}</div><div className="stat-label">Total extensions</div></div>
        <div className={`card ta-stat ${summary.overdue > 0 ? 'tone-danger' : ''}`}><div className="stat">{visits ? summary.overdue : '…'}</div><div className="stat-label">Overdue visits</div></div>
      </div>

      {!visits ? (loading ? <Loading /> : null) : visits.length === 0 ? (
        <Empty>No visits in this date range.</Empty>
      ) : (
        <div className={`table-wrap ${loading ? 'ta-dim' : ''}`}>
          <table className="ta-table">
            <thead>
              <tr>
                <th>Candidate</th><th>Position</th><th>Interviewer</th><th>Check-in</th><th>Check-out</th>
                <th>Duration</th><th>Ext.</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visits.map((v) => (
                <tr key={v.id} className={wasOverdue(v) ? 'ta-row-overdue' : ''}>
                  <td><strong>{v.candidate_name}</strong><div className="muted small">{v.badge_code}</div></td>
                  <td>{v.position || '—'}</td>
                  <td>{v.interviewer_name || '—'}</td>
                  <td className="ta-nowrap">{fmtDateTime(v.check_in_at)}</td>
                  <td className="ta-nowrap">{fmtDateTime(v.check_out_at)}</td>
                  <td className="ta-nowrap">{fmtMinutes(visitMinutes(v))}</td>
                  <td>{v.extensions_count}</td>
                  <td>
                    <StatusPill status={v.status} />{' '}
                    {wasOverdue(v) && <StatusPill status="overdue" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
