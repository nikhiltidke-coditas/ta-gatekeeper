// Template for a GateKeeper page (TA/admin flavour). Copy to client/src/pages/<module>/<Name>.jsx.
// Security pages: replace useFetch/ui.jsx with local useState + useEffect (see security/Arrivals.jsx)
// and use the `sec-` class prefix. Admin pages import from '../ta/...'.
import { useState } from 'react'
import { api, tokenUrl, fmtDateTime } from '../../api.js'
import { useEvents } from '../../useEvents.js'
import StatusPill from '../../components/StatusPill.jsx'
import { Loading, Empty } from './ui.jsx'
import { useFetch } from './useFetch.js'

export default function Things() {
  const { data: items, error, loading, reload } = useFetch('/api/visits/active')
  const [busy, setBusy] = useState(null) // id of the row being mutated
  const [actionError, setActionError] = useState('')

  // Live updates over SSE; re-fetch instead of polling.
  useEvents((type) => {
    if (type === 'visit' || type === 'candidate') reload()
  })

  async function checkOut(id) {
    setBusy(id)
    setActionError('')
    try {
      await api(`/api/visits/${id}/check-out`, { method: 'POST' })
      reload()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="ta-page">
      <div className="row between">
        <h2>Things</h2>
      </div>

      {error && <div className="error">{error}</div>}
      {actionError && <div className="error">{actionError}</div>}

      {!items ? (loading ? <Loading /> : null) : items.length === 0 ? (
        <Empty>Nothing here yet.</Empty>
      ) : (
        <div className={`table-wrap ${loading ? 'ta-dim' : ''}`}>
          <table className="ta-table">
            <thead>
              <tr><th>Photo</th><th>Candidate</th><th>ID</th><th>Expected out</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {items.map((v) => (
                <tr key={v.id}>
                  {/* Images always via tokenUrl(): photos are served only by auth'd routes. */}
                  <td><img src={tokenUrl(v.photo_url)} alt="" width="40" height="40" /></td>
                  <td><strong>{v.candidate_name}</strong><div className="muted small">{v.badge_code}</div></td>
                  <td>{v.id_number_masked}</td>
                  <td className="ta-nowrap">{fmtDateTime(v.expected_out_at)}</td>
                  <td><StatusPill status={v.status} /></td>
                  <td>
                    <button type="button" className="btn sm" disabled={busy === v.id} onClick={() => checkOut(v.id)}>
                      {busy === v.id ? 'Checking out…' : 'Check out'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
