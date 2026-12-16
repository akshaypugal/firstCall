import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Circle, Loader2, MinusCircle, X, XCircle } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { Job, JobStep } from '../api/types'
import { useToast } from './toast'

export interface CompanyRef { domain?: string | null; name?: string | null; company_id?: string | null }
interface Active { label: string; job: Job | null; starting: boolean; error: string | null }
const Ctx = createContext<{ active: Active | null; start: (c: CompanyRef) => Promise<void>; dismiss: () => void; busy: boolean }>({ active: null, start: async () => {}, dismiss: () => {}, busy: false })
export const useAnalysis = () => useContext(Ctx)

export function StepList({ steps }: { steps: JobStep[] }) {
  const icon = (s: JobStep['state']) =>
    s === 'done' ? <CheckCircle2 className="h-4 w-4 text-ok" /> : s === 'running' ? <Loader2 className="h-4 w-4 animate-spin text-cyan" /> :
    s === 'failed' ? <XCircle className="h-4 w-4 text-bad" /> : s === 'skipped' ? <MinusCircle className="h-4 w-4 text-warn" /> : <Circle className="h-4 w-4 text-fg-mute" />
  return (
    <ol className="space-y-2">
      {steps.map((s) => (
        <li key={s.id} className="flex items-start gap-2.5 text-sm">
          <span className="mt-0.5">{icon(s.state)}</span>
          <span className={s.state === 'pending' ? 'text-fg-mute' : 'text-fg'}>{s.label}
            {s.note && <span className="ml-2 text-xs text-fg-dim">{s.note}</span>}
            {s.ms !== null && s.state !== 'running' && <span className="ml-2 font-mono text-[11px] text-fg-mute">{(s.ms / 1000).toFixed(1)}s</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function AnalysisProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<Active | null>(null)
  const toast = useToast()
  const nav = useNavigate()
  const timer = useRef<number | undefined>(undefined)
  const busy = !!active && (active.starting || active.job?.status === 'running')

  const poll = useCallback((jobId: string, label: string) => {
    const tick = async () => {
      try {
        const job = await api.get<Job>(`/api/jobs/${jobId}`)
        setActive({ label, job, starting: false, error: null })
        if (job.status === 'running') { timer.current = window.setTimeout(tick, 800); return }
        if (job.status === 'done' && job.analysis_id) {
          toast.push({ kind: 'ok', title: `Analysis ready: ${label}`, message: 'Buyers and signals were saved.' })
          nav(`/buyers/${job.analysis_id}`)
          timer.current = window.setTimeout(() => setActive(null), 2500)
        } else toast.push({ kind: 'error', title: `Analysis failed: ${label}`, message: job.error ?? undefined })
      } catch (e) {
        setActive({ label, job: null, starting: false, error: (e as Error).message })
      }
    }
    void tick()
  }, [nav, toast])

  const start = useCallback(async (c: CompanyRef) => {
    const label = c.name || c.domain || 'company'
    window.clearTimeout(timer.current)
    setActive({ label, job: null, starting: true, error: null })
    try {
      const r = await api.post<{ job_id: string }>('/api/analyses', { domain: c.domain ?? undefined, name: c.name ?? undefined, company_id: c.company_id ?? undefined })
      poll(r.job_id, label)
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not start the analysis.'
      setActive(null)
      toast.push({ kind: 'error', title: 'Analysis not started', message: msg })
    }
  }, [poll, toast])

  useEffect(() => () => window.clearTimeout(timer.current), [])
  const dismiss = () => { window.clearTimeout(timer.current); setActive(null) }

  return (
    <Ctx.Provider value={{ active, start, dismiss, busy }}>
      {children}
      <AnimatePresence>
        {active && (
          <motion.aside initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} aria-label="Analysis progress"
            className="glass-hi fixed bottom-4 left-4 z-[60] w-80 max-w-[calc(100vw-2rem)] p-4 lg:left-[17.5rem]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0 truncate text-sm font-medium">Analysing {active.label}</div>
              {!busy && <button aria-label="Dismiss" onClick={dismiss} className="text-fg-mute hover:text-fg"><X className="h-4 w-4" /></button>}
            </div>
            {active.job ? <StepList steps={active.job.steps} /> : active.error ? <p className="text-sm text-bad">{active.error}</p> : <p className="text-sm text-fg-dim">Starting…</p>}
            {active.job?.status === 'failed' && <p className="mt-3 text-sm text-bad">{active.job.error}</p>}
          </motion.aside>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  )
}
