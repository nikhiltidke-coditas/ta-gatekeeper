import { useState } from 'react'
import { api, fmtDateTime } from '../../api.js'
import { Loading, Empty } from '../ta/ui.jsx'
import { useFetch } from '../ta/useFetch.js'

const ROLES = [
  ['ta', 'Talent Acquisition'],
  ['security', 'Security desk'],
  ['admin', 'Admin'],
]
const EMPTY = { name: '', email: '', password: '', role: 'ta' }

export default function Users() {
  const { data: users, error, reload: load } = useFetch('/api/users')
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [msg, setMsg] = useState('')

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    if (form.password.length < 6) return setFormError('Password must be at least 6 characters')
    setBusy(true)
    setFormError('')
    setMsg('')
    try {
      const u = await api('/api/users', { method: 'POST', body: { ...form, name: form.name.trim(), email: form.email.trim() } })
      setMsg(`Created ${u?.name || form.name} (${u?.role || form.role}).`)
      setForm(EMPTY)
      load()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ta-page">
      <h2>Users</h2>
      <div className="ta-split">
        <section>
          {error && <div className="error">{error}</div>}
          {!users && !error ? <Loading /> : users && users.length === 0 ? <Empty>No users.</Empty> : users && (
            <div className="table-wrap">
              <table className="ta-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th></tr></thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong></td>
                      <td className="ta-break">{u.email}</td>
                      <td><span className={`pill ta-role-${u.role}`}>{u.role}</span></td>
                      <td className="ta-nowrap small">{fmtDateTime(u.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <form className="card" onSubmit={submit}>
          <h3>Add user</h3>
          <label>Name<input value={form.name} onChange={set('name')} required /></label>
          <label>Email<input type="email" value={form.email} onChange={set('email')} required autoComplete="off" /></label>
          <label>Password<input type="password" value={form.password} onChange={set('password')} required minLength={6} autoComplete="new-password" /></label>
          <label>Role
            <select value={form.role} onChange={set('role')}>
              {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {formError && <div className="error">{formError}</div>}
          {msg && <div className="success-msg">{msg}</div>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Creating…' : 'Create user'}</button>
        </form>
      </div>
    </div>
  )
}
