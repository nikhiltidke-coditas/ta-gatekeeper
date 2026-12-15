import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api.js'

// GET `url` (skip when falsy). Keeps previous data while reloading.
// reload() re-fetches the same URL (e.g. after a mutation or SSE event).
export function useFetch(url) {
  const [n, setN] = useState(0)
  const [state, setState] = useState({ url: null, n: -1, data: null, error: '' })

  useEffect(() => {
    if (!url) return undefined
    let alive = true
    api(url).then(
      (data) => alive && setState({ url, n, data, error: '' }),
      (err) => alive && setState((s) => ({ ...s, url, n, error: err.message })),
    )
    return () => { alive = false }
  }, [url, n])

  const reload = useCallback(() => setN((x) => x + 1), [])
  const loading = !!url && (state.url !== url || state.n !== n)
  return { data: state.data, error: state.error, loading, reload }
}
