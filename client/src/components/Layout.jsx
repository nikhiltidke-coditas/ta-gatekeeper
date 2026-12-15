import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import NotificationBell from './NotificationBell.jsx'

const NAV = [
  { to: '/security', label: 'Arrivals', roles: ['security'] },
  { to: '/security/on-site', label: 'On-site', roles: ['security'] },
  { to: '/ta', label: 'Live Board', roles: ['ta'] },
  { to: '/ta/candidates', label: 'Candidates', roles: ['ta'] },
  { to: '/ta/reports', label: 'Reports', roles: ['ta'] },
  { to: '/admin/users', label: 'Users', roles: [] },
  { to: '/admin/settings', label: 'Settings', roles: [] },
  { to: '/admin/audit', label: 'Audit Log', roles: [] },
]

export default function Layout() {
  const { user, logout, hasRole } = useAuth()
  return (
    <div className="app">
      <header className="topbar no-print">
        <div className="brand">🛡️ GateKeeper</div>
        <nav>
          {NAV.filter((n) => hasRole(...n.roles)).map((n) => (
            <NavLink key={n.to} to={n.to} end>{n.label}</NavLink>
          ))}
        </nav>
        <div className="row">
          <NotificationBell />
          <span className="muted">{user?.name} · {user?.role}</span>
          <button className="btn ghost sm" onClick={logout}>Logout</button>
        </div>
      </header>
      <main className="content"><Outlet /></main>
    </div>
  )
}
