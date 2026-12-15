import { useEffect, useState } from 'react'
import { api, fmtTime } from '../api.js'
import { useEvents } from '../useEvents.js'

const ALERT_TYPES = new Set(['time_warning', 'overdue', 'arrival'])

function beep() {
  try {
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    o.frequency.value = 880
    o.connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.2)
  } catch { /* audio blocked */ }
}

export default function NotificationBell() {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    api('/api/notifications').then(setItems).catch(() => {})
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()
  }, [])

  useEvents((type, n) => {
    if (type !== 'notification') return
    setItems((prev) => [n, ...prev].slice(0, 100))
    setToast(n)
    setTimeout(() => setToast((t) => (t?.id === n.id ? null : t)), 6000)
    if (ALERT_TYPES.has(n.type)) {
      beep()
      if ('Notification' in window && Notification.permission === 'granted') new Notification('GateKeeper', { body: n.message })
    }
  })

  const unread = items.filter((n) => !n.is_read).length

  async function markAll() {
    await api('/api/notifications/read-all', { method: 'POST' })
    setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })))
  }

  return (
    <div className="bell-wrap">
      <button className="bell" onClick={() => setOpen((o) => !o)} aria-label="Notifications">
        🔔{unread > 0 && <span className="badge-count">{unread}</span>}
      </button>
      {open && (
        <div className="bell-panel">
          <div className="row between"><strong>Notifications</strong><button className="link" onClick={markAll}>Mark all read</button></div>
          {items.length === 0 && <p className="muted">No notifications</p>}
          <ul>
            {items.map((n) => (
              <li key={n.id} className={`notif notif-${n.type} ${n.is_read ? '' : 'unread'}`}>
                <div>{n.message}</div>
                <small className="muted">{fmtTime(n.created_at)}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {toast && <div className={`toast notif-${toast.type}`} onClick={() => setToast(null)}>{toast.message}</div>}
    </div>
  )
}
