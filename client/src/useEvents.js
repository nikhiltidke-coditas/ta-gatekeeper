import { useEffect, useRef } from 'react'
import { tokenUrl, getToken } from './api.js'

// Subscribe to server-sent events. handler(type, data) where type is
// 'notification' | 'visit' | 'candidate'. One EventSource per hook instance.
export function useEvents(handler) {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })

  useEffect(() => {
    if (!getToken()) return
    const es = new EventSource(tokenUrl('/api/events'))
    const types = ['notification', 'visit', 'candidate']
    const listeners = types.map((type) => {
      const fn = (e) => {
        try { ref.current(type, JSON.parse(e.data)) } catch { /* ignore bad payload */ }
      }
      es.addEventListener(type, fn)
      return [type, fn]
    })
    return () => {
      listeners.forEach(([t, fn]) => es.removeEventListener(t, fn))
      es.close()
    }
  }, [])
}
