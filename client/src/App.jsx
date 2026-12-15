import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { homeFor } from './api.js'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Arrivals from './pages/security/Arrivals.jsx'
import CheckIn from './pages/security/CheckIn.jsx'
import OnSite from './pages/security/OnSite.jsx'
import Badge from './pages/security/Badge.jsx'
import Dashboard from './pages/ta/Dashboard.jsx'
import Candidates from './pages/ta/Candidates.jsx'
import Reports from './pages/ta/Reports.jsx'
import Users from './pages/admin/Users.jsx'
import Settings from './pages/admin/Settings.jsx'
import Audit from './pages/admin/Audit.jsx'

function Guard({ roles, children }) {
  const { user, hasRole } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !hasRole(...roles)) return <Navigate to={homeFor(user.role)} replace />
  return children
}

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/badge/:visitId" element={<Guard><Badge /></Guard>} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route path="/security" element={<Guard roles={['security']}><Arrivals /></Guard>} />
        <Route path="/security/check-in/:candidateId" element={<Guard roles={['security']}><CheckIn /></Guard>} />
        <Route path="/security/on-site" element={<Guard roles={['security']}><OnSite /></Guard>} />
        <Route path="/ta" element={<Guard roles={['ta']}><Dashboard /></Guard>} />
        <Route path="/ta/candidates" element={<Guard roles={['ta']}><Candidates /></Guard>} />
        <Route path="/ta/reports" element={<Guard roles={['ta']}><Reports /></Guard>} />
        <Route path="/admin/users" element={<Guard roles={[]}><Users /></Guard>} />
        <Route path="/admin/settings" element={<Guard roles={[]}><Settings /></Guard>} />
        <Route path="/admin/audit" element={<Guard roles={[]}><Audit /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />} />
    </Routes>
  )
}
