import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api, fmtTime, tokenUrl } from '../../api.js'

export default function Badge() {
  const { visitId } = useParams()
  const [visit, setVisit] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api(`/api/visits/${visitId}`)
      .then((v) => alive && setVisit(v))
      .catch((err) => alive && setError(err.message))
    return () => { alive = false }
  }, [visitId])

  return (
    <div className="badge-page">
      <div className="row badge-actions no-print">
        <Link to="/security" className="btn ghost">← Back to arrivals</Link>
        <button className="btn primary" onClick={() => window.print()} disabled={!visit}>🖨 Print badge</button>
      </div>

      {error && <div className="error no-print">{error}</div>}
      {!visit && !error && <p className="muted no-print">Loading badge…</p>}

      {visit && (
        <article className="badge-card" aria-label="Visitor pass">
          <header className="badge-head">VISITOR</header>
          <div className="badge-body">
            <img className="badge-photo" src={tokenUrl(visit.photo_url)} alt={visit.candidate_name} />
            <h2 className="badge-name">{visit.candidate_name}</h2>
            <div className="badge-sub">Interview · {visit.position || '—'}</div>
            <dl className="badge-meta">
              <dt>Host</dt><dd>{visit.interviewer_name || '—'}</dd>
              <dt>Date</dt><dd>{new Date(visit.check_in_at).toLocaleDateString([], { dateStyle: 'medium' })}</dd>
              <dt>Checked in</dt><dd>{fmtTime(visit.check_in_at)}</dd>
              <dt>Valid until</dt><dd><strong>{fmtTime(visit.expected_out_at)}</strong></dd>
            </dl>
            <div className="badge-qr">
              <QRCodeSVG value={visit.badge_code} size={112} marginSize={1} />
              <div className="badge-code">{visit.badge_code}</div>
            </div>
            {visit.status !== 'active' && <div className="badge-void">EXPIRED</div>}
          </div>
          <footer className="badge-foot">Must be worn visibly · Return at exit</footer>
        </article>
      )}
    </div>
  )
}
