import { useEffect, useState } from 'react'

// Live countdown to expectedOutAt. Shows "overdue +mm:ss" in red when past.
export default function Countdown({ expectedOutAt, warningMinutes = 10 }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!expectedOutAt) return <span>—</span>
  const secs = Math.round((new Date(expectedOutAt).getTime() - now) / 1000)
  const abs = Math.abs(secs)
  const h = Math.floor(abs / 3600)
  const m = Math.floor((abs % 3600) / 60)
  const s = abs % 60
  const txt = `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`
  const cls = secs < 0 ? 'countdown overdue' : secs <= warningMinutes * 60 ? 'countdown warning' : 'countdown ok'
  return <span className={cls}>{secs < 0 ? `Overdue +${txt}` : `${txt} left`}</span>
}
