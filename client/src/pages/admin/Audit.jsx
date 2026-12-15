import { useMemo, useState } from 'react'
import { fmtDateTime } from '../../api.js'
import { Loading, Empty } from '../ta/ui.jsx'
import { useFetch } from '../ta/useFetch.js'

function parseDetails(d) {
  if (d == null || d === '') return null
  if (typeof d === 'object') return d
  try { return JSON.parse(d) } catch { return d }
}

function Details({ value }) {
  const d = parseDetails(value)
  if (d == null) return <span className="muted">—</span>
  if (typeof d !== 'object') return <span className="ta-details">{String(d)}</span>
  const entries = Object.entries(d)
  if (entries.length === 0) return <span className="muted">—</span>
  return (
    <span className="ta-details">
      {entries.map(([k, v]) => (
        <span key={k} className="ta-kv"><span className="muted">{k}:</span> {typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}</span>
      ))}
    </span>
  )
}

export default function Audit() {
  const { data: rows, error, loading, reload: load } = useFetch('/api/audit?limit=200')
  const [action, setAction] = useState('')

  const actions = useMemo(() => [...new Set((rows || []).map((r) => r.action))].sort(), [rows])
  const filtered = useMemo(() => (rows || []).filter((r) => !action || r.action === action), [rows, action])

  return (
    <div className="ta-page">
      <div className="row between">
        <h2>Audit log</h2>
        <div className="row">
          <select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action">
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <button className="btn" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {!rows ? (!error && <Loading />) : filtered.length === 0 ? (
        <Empty>No audit entries{action ? ` for “${action}”` : ''}.</Empty>
      ) : (
        <>
          <p className="small muted">Showing {filtered.length} of {rows.length} most recent entries.</p>
          <div className="table-wrap">
            <table className="ta-table">
              <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="ta-nowrap small">{fmtDateTime(r.created_at)}</td>
                    <td>{r.user_name || <span className="muted">system</span>}</td>
                    <td><code>{r.action}</code></td>
                    <td className="ta-nowrap">{r.entity || '—'}{r.entity_id != null ? ` #${r.entity_id}` : ''}</td>
                    <td><Details value={r.details} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
