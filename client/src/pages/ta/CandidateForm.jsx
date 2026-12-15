import { useState } from 'react'
import { api } from '../../api.js'
import { toLocalInput, fromLocalInput } from './helpers.js'
import { Modal } from './ui.jsx'

const FIELDS = ['name', 'email', 'phone', 'position', 'interviewer_name', 'interviewer_email', 'notes']

function defaultStart() {
  const d = new Date()
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + 1)
  return d.toISOString()
}

// Add (candidate=null) or edit a candidate. onSaved(candidate).
export default function CandidateForm({ candidate, defaultDuration = 60, onClose, onSaved }) {
  const editing = !!candidate
  const [form, setForm] = useState(() => {
    const f = {}
    FIELDS.forEach((k) => { f[k] = candidate?.[k] ?? '' })
    f.scheduled_at = toLocalInput(candidate?.scheduled_at || defaultStart())
    f.duration_minutes = candidate?.duration_minutes ?? defaultDuration
    return f
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    const scheduled = fromLocalInput(form.scheduled_at)
    if (!scheduled) return setError('Please choose a valid scheduled date & time')
    const body = { ...form, scheduled_at: scheduled, duration_minutes: Number(form.duration_minutes) || defaultDuration }
    FIELDS.forEach((k) => { body[k] = String(body[k] ?? '').trim() })
    setBusy(true)
    setError('')
    try {
      const saved = editing
        ? await api(`/api/candidates/${candidate.id}`, { method: 'PATCH', body })
        : await api('/api/candidates', { method: 'POST', body })
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? `Edit — ${candidate.name}` : 'Add candidate'} onClose={onClose} wide>
      <form onSubmit={submit}>
        <div className="ta-form-grid">
          <label>Full name *<input value={form.name} onChange={set('name')} required autoFocus /></label>
          <label>Email<input type="email" value={form.email} onChange={set('email')} /></label>
          <label>Phone<input type="tel" value={form.phone} onChange={set('phone')} /></label>
          <label>Position<input value={form.position} onChange={set('position')} placeholder="e.g. Backend Engineer" /></label>
          <label>Interviewer name<input value={form.interviewer_name} onChange={set('interviewer_name')} /></label>
          <label>Interviewer email<input type="email" value={form.interviewer_email} onChange={set('interviewer_email')} /></label>
          <label>Scheduled at *<input type="datetime-local" value={form.scheduled_at} onChange={set('scheduled_at')} required /></label>
          <label>Duration (minutes)<input type="number" min="5" max="600" value={form.duration_minutes} onChange={set('duration_minutes')} /></label>
        </div>
        <label>Notes<textarea rows={3} value={form.notes} onChange={set('notes')} /></label>
        {error && <div className="error">{error}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add candidate'}</button>
        </div>
      </form>
    </Modal>
  )
}
