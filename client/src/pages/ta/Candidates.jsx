import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, fmtTime, fmtDateTime, todayStr } from '../../api.js'
import { useEvents } from '../../useEvents.js'
import StatusPill from '../../components/StatusPill.jsx'
import CandidateForm from './CandidateForm.jsx'
import CandidateDetail from './CandidateDetail.jsx'
import ImportCsv from './ImportCsv.jsx'
import { Loading, Empty } from './ui.jsx'
import { useFetch } from './useFetch.js'

const STATUSES = ['scheduled', 'checked_in', 'checked_out', 'denied', 'no_show', 'cancelled']
const STATUS_LABEL = {
  scheduled: 'Scheduled', checked_in: 'On-site', checked_out: 'Checked out',
  denied: 'Denied', no_show: 'No-show', cancelled: 'Cancelled',
}

export default function Candidates() {
  const [date, setDate] = useState(todayStr())
  const [upcoming, setUpcoming] = useState(false)
  const [q, setQ] = useState('')
  const [qDebounced, setQDebounced] = useState('')
  const [status, setStatus] = useState('')
  const [actionError, setActionError] = useState('')
  const [modal, setModal] = useState(null) // {type:'add'|'edit'|'detail'|'import', candidate?, id?}
  const [busyId, setBusyId] = useState(null)
  const [defaultDuration, setDefaultDuration] = useState(60)
  const evTimer = useRef(null)

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    api('/api/settings').then((s) => s?.default_duration && setDefaultDuration(Number(s.default_duration))).catch(() => {})
    return () => clearTimeout(evTimer.current)
  }, [])

  const params = new URLSearchParams()
  if (!upcoming && date) params.set('date', date)
  if (status) params.set('status', status)
  if (qDebounced) params.set('q', qDebounced)
  const { data, error: loadError, loading, reload: load } = useFetch(`/api/candidates?${params}`)
  const error = actionError || loadError
  const rows = useMemo(() => {
    if (!data || !upcoming) return data
    const today = todayStr()
    return data.filter((c) => new Date(c.scheduled_at).toLocaleDateString('en-CA') >= today)
  }, [data, upcoming])

  useEvents((type) => {
    if (type !== 'candidate' && type !== 'visit') return
    clearTimeout(evTimer.current)
    evTimer.current = setTimeout(load, 400)
  })

  async function cancel(c) {
    if (!window.confirm(`Cancel interview for ${c.name}?`)) return
    setBusyId(c.id)
    try {
      await api(`/api/candidates/${c.id}`, { method: 'DELETE' })
      setActionError('')
      load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const close = useCallback(() => setModal(null), [])
  const stop = (e) => e.stopPropagation()

  return (
    <div className="ta-page">
      <div className="row between">
        <h2>Candidates</h2>
        <div className="row">
          <button className="btn" onClick={() => setModal({ type: 'import' })}>Import CSV</button>
          <button className="btn primary" onClick={() => setModal({ type: 'add' })}>+ Add candidate</button>
        </div>
      </div>

      <div className="card ta-filters">
        <label>Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={upcoming} />
        </label>
        <label className="ta-check">
          <input type="checkbox" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} /> All upcoming
        </label>
        <label className="ta-grow">Search
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, position…" />
        </label>
        <label>Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>

      {error && <div className="error">{error}</div>}

      {!rows ? (loadError ? null : <Loading />) : rows.length === 0 ? (
        <Empty>No candidates match these filters.{!upcoming && ' Try "All upcoming" or another date.'}</Empty>
      ) : (
        <div className={`table-wrap ${loading ? 'ta-dim' : ''}`}>
          <table className="ta-table">
            <thead>
              <tr>
                <th>Name</th><th>Contact</th><th>Position</th><th>Interviewer</th>
                <th>Scheduled</th><th>Duration</th><th>Status</th><th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="ta-click" onClick={() => setModal({ type: 'detail', id: c.id })}>
                  <td><strong>{c.name}</strong></td>
                  <td className="small">{c.email || '—'}<br /><span className="muted">{c.phone || ''}</span></td>
                  <td>{c.position || '—'}</td>
                  <td>{c.interviewer_name || '—'}</td>
                  <td className="ta-nowrap">{upcoming ? fmtDateTime(c.scheduled_at) : fmtTime(c.scheduled_at)}</td>
                  <td className="ta-nowrap">{c.duration_minutes} min</td>
                  <td><StatusPill status={c.status} /></td>
                  <td className="no-print ta-nowrap" onClick={stop}>
                    {c.status === 'scheduled' ? (
                      <div className="row">
                        <button className="btn sm" onClick={() => setModal({ type: 'edit', candidate: c })}>Edit</button>
                        <button className="btn sm danger" onClick={() => cancel(c)} disabled={busyId === c.id}>
                          {busyId === c.id ? '…' : 'Cancel'}
                        </button>
                      </div>
                    ) : <span className="muted small">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal?.type === 'add' && <CandidateForm defaultDuration={defaultDuration} onClose={close} onSaved={load} />}
      {modal?.type === 'edit' && <CandidateForm candidate={modal.candidate} defaultDuration={defaultDuration} onClose={close} onSaved={load} />}
      {modal?.type === 'detail' && (
        <CandidateDetail id={modal.id} onClose={close} onEdit={(c) => setModal({ type: 'edit', candidate: c })} />
      )}
      {modal?.type === 'import' && <ImportCsv onClose={close} onImported={load} />}
    </div>
  )
}
