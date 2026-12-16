import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import type { CoreProps } from '../three/IntelligenceCore'

const Core = lazy(() => import('../three/IntelligenceCore'))

export const prefs = {
  get3d: () => localStorage.getItem('mf.3d') !== 'off',
  set3d: (on: boolean) => localStorage.setItem('mf.3d', on ? 'on' : 'off'),
}

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function StaticCore({ signals, buyers }: CoreProps) {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden>
      <defs><radialGradient id="cg"><stop offset="0" stopColor="#ff8a7a" stopOpacity=".9" /><stop offset="1" stopColor="#ff4d3d" stopOpacity="0" /></radialGradient></defs>
      <circle cx="100" cy="100" r="80" fill="none" stroke="#ffcf3a" strokeOpacity=".3" />
      <circle cx="100" cy="100" r="58" fill="none" stroke="#ff4d3d" strokeOpacity=".3" />
      <circle cx="100" cy="100" r="30" fill="url(#cg)" />
      {Array.from({ length: Math.min(signals, 40) }).map((_, i, a) => { const t = (i / a.length) * Math.PI * 2; return <circle key={`s${i}`} cx={100 + Math.cos(t) * 80} cy={100 + Math.sin(t) * 80} r="2.2" fill="#ffcf3a" /> })}
      {Array.from({ length: Math.min(buyers, 40) }).map((_, i, a) => { const t = (i / a.length) * Math.PI * 2 + 0.4; return <circle key={`b${i}`} cx={100 + Math.cos(t) * 58} cy={100 + Math.sin(t) * 58} r="2.6" fill="#ff8a7a" /> })}
    </svg>
  )
}

/** The First Call Intelligence Core. Node counts are the real numbers passed in; it never shows invented data. */
export function CoreStage(props: CoreProps) {
  const [mode, setMode] = useState<'pending' | '3d' | 'static'>('pending')
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setMode(!reduced && prefs.get3d() && webglOk() ? '3d' : 'static')
  }, [])
  const fallback = <StaticCore {...props} />
  if (mode === 'pending') return null
  if (mode === 'static') return fallback
  return <Boundary fallback={fallback}><Suspense fallback={fallback}><Core {...props} /></Suspense></Boundary>
}
