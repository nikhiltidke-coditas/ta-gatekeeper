import { createContext, useContext, useState } from 'react'
import { api, setSession, clearSession, getStoredUser } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser())

  async function login(email, password) {
    const { token, user } = await api('/api/auth/login', { method: 'POST', body: { email, password } })
    setSession(token, user)
    setUser(user)
    return user
  }

  function logout() {
    clearSession()
    setUser(null)
  }

  const hasRole = (...roles) => !!user && (user.role === 'admin' || roles.includes(user.role))

  return <AuthContext.Provider value={{ user, login, logout, hasRole }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
