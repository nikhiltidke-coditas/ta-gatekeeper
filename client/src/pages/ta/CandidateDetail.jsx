import { useEffect, useState } from 'react'
import { api, tokenUrl, fmtDateTime } from '../../api.js'
import StatusPill from '../../components/StatusPill.jsx'
import { fmtMinutes, visitMinutes } from './helpers.js'
import { Modal, Loading } from './ui.jsx'

export default function CandidateDetail({ id, onClose, onEdit }) {
  const [data, setData] = useState(null)
  const [extensions, setExtensions] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api(`/api/candidates/${id}`)
      .then(async (c) => {
        if (!alive) return
        setData(c)
        // Load extension details per visit (best effort)
        const entries = await Promise.all(
          (c.visits || []).filter((v) => v.extensions_count > 0).map((v) =>
            api(`/api/visits/${v.id}`).then((full) => [v.id, full.extensions || []]).catch(() => [v.id, []]),
          ),
        )
        if (alive) setExtensions(Object.fromEntries(entries))
      })
      .catch((err) => alive && setError(err.message))
    return () => { alive = false }
  }, [id])

  return (
    <Modal title={data ? data.name : 'Candidate'} onClose={onClose} wide>
      {error && <div className="error">{error}</div>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <div className="row between">
            <StatusPill status={data.status} />
            {data.status === 'scheduled' && onEdit && <button className="btn sm" onClick={() => onEdit(data)}>Edit</button>}
          </div>
          <dl className="ta-dl">
            <dt>Email</dt><dd>{data.email || '—'}</dd>
            <dt>Phone</dt><dd>{data.phone || '—'}</dd>
            <dt>Position</dt><dd>{data.position || '—'}</dd>
            <dt>Interviewer</dt><dd>{data.interviewer_name || '—'}{data.interviewer_email ? ` (${data.interviewer_email})` : ''}</dd>
            <dt>Scheduled</dt><dd>{fmtDateTime(data.scheduled_at)} · {data.duration_minutes} min</dd>
            {data.notes && (<><dt>Notes</dt><dd className="ta-pre">{data.notes}</dd></>)}
          </dl>

          <h4>Visit history</h4>
          {(data.visits || []).length === 0 ? (
            <p className="muted">No visits yet.</p>
          ) : (
            data.visits.map((v) => (
              <div key={v.id} className="ta-visit-hist">
                <div className="row">
                  {v.photo_url && <img className="ta-thumb" src={tokenUrl(v.photo_url)} alt="Visitor" />}
                  {v.id_photo_url && <img className="ta-thumb" src={tokenUrl(v.id_photo_url)} alt="ID document" />}
                  <div className="small">
                    <div><StatusPill status={v.is_overdue ? 'overdue' : v.status} /> Badge <code>{v.badge_code}</code></div>
                    <div>In: {fmtDateTime(v.check_in_at)}</div>
                    <div>Expected out: {fmtDateTime(v.expected_out_at)}</div>
                    <div>Out: {fmtDateTime(v.check_out_at)} {visitMinutes(v) != null && `(${fmtMinutes(visitMinutes(v))})`}</div>
                    <div className="muted">ID: {v.id_type || '—'} {v.id_number_masked || ''} · Extensions: {v.extensions_count}</div>
                  </div>
                </div>
                {(extensions[v.id] || []).length > 0 && (
                  <ul className="small ta-ext-list">
                    {extensions[v.id].map((x) => (
                      <li key={x.id}>+{x.minutes} min — {x.reason || 'no reason'} <span className="muted">({fmtDateTime(x.created_at)})</span></li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </>
      )}
    </Modal>
  )
}
