import { useEffect, useRef } from 'react'
import { tokenUrl, getToken } from './api.js'

const TYPES = ['notification', 'visit', 'candidate']

// One EventSource per tab, shared by every subscriber. Browsers allow only ~6
// HTTP/1.1 connections per origin, so a stream per component (bell + page,
// across several tabs) can starve normal API requests.
const subscribers = new Set()
let source = null

function connect() {
  source = new EventSource(tokenUrl('/api/events'))
  for (const type of TYPES) {
    source.addEventListener(type, (e) => {
      let data
      try { data = JSON.parse(e.data) } catch { return }
      subscribers.forEach((fn) => fn(type, data))
    })
  }
}

// Subscribe to server-sent events. handler(type, data) where type is
// 'notification' | 'visit' | 'candidate'.
export function useEvents(handler) {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })

  useEffect(() => {
    if (!getToken()) return
    const fn = (type, data) => ref.current(type, data)
    subscribers.add(fn)
    if (!source) connect()
    return () => {
      subscribers.delete(fn)
      if (subscribers.size === 0 && source) {
        source.close()
        source = null
      }
    }
  }, [])
}
