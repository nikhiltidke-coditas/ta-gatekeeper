import { useState } from 'react'

// Generic "enter a reason" modal. onSubmit(reason) may be async; errors are shown inline.
export default function ReasonDialog({ title, description, confirmLabel = 'Confirm', danger = true, required = true, onSubmit, onClose }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSubmit(reason.trim())
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>{title}</h3>
        {description && <p className="muted">{description}</p>}
        {required !== null && (
          <label>Reason
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required={required} autoFocus
              placeholder="e.g. ID mismatch, no valid ID, behaviour" />
          </label>
        )}
        {error && <div className="error">{error}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy || (required && !reason.trim())}>
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
