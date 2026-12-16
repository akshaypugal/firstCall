import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

export interface Resource<T> { data: T | null; error: ApiError | null; loading: boolean; reload: () => void }

/** Loads data when `deps` change. Never leaves the screen blank: callers get data, an error, or loading. */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[], enabled = true): Resource<T> {
  const [state, setState] = useState<{ data: T | null; error: ApiError | null; loading: boolean }>({ data: null, error: null, loading: enabled })
  const [tick, setTick] = useState(0)
  const loader = useRef(load)
  loader.current = load
  useEffect(() => {
    if (!enabled) { setState({ data: null, error: null, loading: false }); return }
    const ctl = new AbortController()
    setState((s) => ({ ...s, loading: true, error: null }))
    loader.current(ctl.signal)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e) => { if ((e as Error).name !== 'AbortError') setState({ data: null, error: e instanceof ApiError ? e : new ApiError(0, 'error', 'Something went wrong.'), loading: false }) })
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, enabled])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
