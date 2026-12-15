import { useEffect, useState } from 'react'
import { api } from '../../api.js'
import { Loading } from '../ta/ui.jsx'

const FIELDS = [
  {
    key: 'warning_minutes', label: 'Warning before end (minutes)', min: 1, max: 120,
    help: 'A "time warning" notification is sent this many minutes before a visitor\'s expected check-out time. Countdowns also turn amber.',
  },
  {
    key: 'default_duration', label: 'Default visit duration (minutes)', min: 5, max: 600,
    help: 'Pre-filled duration for new candidates and check-ins. Expected check-out = check-in time + duration.',
  },
  {
    key: 'max_extensions', label: 'Maximum extensions per visit', min: 0, max: 20,
    help: 'How many times security or TA can extend a single visit. Set 0 to disable extensions.',
  },
]

export default function Settings() {
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('/api/settings')
      .then((s) => setForm(Object.fromEntries(FIELDS.map((f) => [f.key, s?.[f.key] ?? '']))))
      .catch((err) => setError(err.message))
  }, [])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMsg('')
    try {
      const body = Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key])]))
      const saved = await api('/api/settings', { method: 'PUT', body })
      if (saved && typeof saved === 'object') {
        setForm((prev) => ({ ...prev, ...Object.fromEntries(FIELDS.filter((f) => saved[f.key] != null).map((f) => [f.key, saved[f.key]])) }))
      }
      setMsg('Settings saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ta-page">
      <h2>Settings</h2>
      {!form && !error && <Loading />}
      {!form && error && <div className="error">{error}</div>}
      {form && (
        <form className="card ta-settings" onSubmit={submit}>
          {FIELDS.map((f) => (
            <label key={f.key}>
              <span className="ta-label-strong">{f.label}</span>
              <input
                type="number" min={f.min} max={f.max} required value={form[f.key]}
                onChange={(e) => { setMsg(''); setForm((p) => ({ ...p, [f.key]: e.target.value })) }}
              />
              <span className="small muted">{f.help}</span>
            </label>
          ))}
          {error && <div className="error">{error}</div>}
          {msg && <div className="success-msg">{msg}</div>}
          <div className="row end">
            <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
          </div>
        </form>
      )}
    </div>
  )
}
