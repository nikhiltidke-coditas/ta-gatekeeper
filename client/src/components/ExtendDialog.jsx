import { useState } from 'react'
import { api } from '../api.js'

// Modal to extend a visit. onDone(updatedVisit) after success.
export default function ExtendDialog({ visit, onClose, onDone }) {
  const [minutes, setMinutes] = useState(15)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const v = await api(`/api/visits/${visit.id}/extend`, { method: 'POST', body: { minutes: Number(minutes), reason } })
      onDone?.(v)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>Extend visit — {visit.candidate_name}</h3>
        <p className="muted">Extensions so far: {visit.extensions_count}</p>
        <div className="chips">
          {[15, 30, 45, 60].map((m) => (
            <button type="button" key={m} className={`chip ${Number(minutes) === m ? 'active' : ''}`} onClick={() => setMinutes(m)}>
              +{m} min
            </button>
          ))}
        </div>
        <label>Minutes<input type="number" min="5" max="120" value={minutes} onChange={(e) => setMinutes(e.target.value)} required /></label>
        <label>Reason<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Extra technical round" required /></label>
        {error && <div className="error">{error}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Extending…' : 'Extend'}</button>
        </div>
      </form>
    </div>
  )
}
