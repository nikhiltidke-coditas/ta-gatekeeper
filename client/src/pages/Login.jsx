import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { homeFor } from '../api.js'



export default function Login() {
  const { login } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setError('')
    try {
      const u = await login(email, password)
      nav(homeFor(u.role))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={submit}>
        <h1>🛡️ GateKeeper</h1>
        <p className="muted">Interview visitor management</p>
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary block">Sign in</button>
        <p className="muted small">Demo: security@corp.test / ta@corp.test / admin@corp.test — password123</p>
      </form>
    </div>
  )
}
