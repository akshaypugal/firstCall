import { useCallback, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { CompanyRow, Count, Filters, IcpParse, PipelineCard } from '../api/types'
import { useResource } from '../hooks/useApi'
import { fmtNum, stageLabel } from '../lib/format'
import { useAnalysis } from './analysis'
import { EmptyState, ErrorState, Notice, PriorityBadge, Skeleton, Tag } from './ui'

/** One request at a time: keeps the result, the error and the busy state together. Late answers are ignored. */
export function useRun<T>() {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const latest = useRef(0)
  const run = useCallback(async (job: () => Promise<T>, keep = false): Promise<T | null> => {
    const id = ++latest.current
    setBusy(true); setError(null)
    if (!keep) setData(null)
    try {
      const out = await job()
      if (id === latest.current) setData(out)
      return out
    } catch (e) {
      if (id === latest.current) setError(e instanceof ApiError ? e : new ApiError(0, 'error', (e as Error).message || 'Something went wrong.'))
      return null
    } finally { if (id === latest.current) setBusy(false) }
  }, [])
  return { data, error, busy, run, setData }
}

/** "US fintech, 200 to 1,000 staff" -> Discover filters. Throws a clear message if nothing could be read. */
export async function readMarket(text: string): Promise<Filters> {
  const r = await api.post<IcpParse>('/api/icp/parse', { text })
  if (!Object.keys(r.filters.company).length) throw new ApiError(422, 'no_criteria', 'No industry, country or company size could be read from that description. Try "US fintech companies with 200 to 1,000 employees".')
  return r.filters
}

export const useProduct = () => {
  const [product, set] = useState(() => localStorage.getItem('mf.product') ?? '')
  return [product, (v: string) => { localStorage.setItem('mf.product', v); set(v) }] as const
}

export const Warnings = ({ items }: { items: string[] }) => items.length ? <div className="space-y-2">{items.map((w) => <Notice key={w}>{w}</Notice>)}</div> : null

/** Shows the error, a loading placeholder, or the result. */
export function Outcome<T>({ r, title, idle, children }: { r: { data: T | null; error: ApiError | null; busy: boolean }; title: string; idle?: ReactNode; children: (data: T) => ReactNode }) {
  if (r.error) return <ErrorState error={r.error} title={title} />
  if (r.busy && !r.data) return <div className="space-y-3" aria-busy="true"><Skeleton className="h-24" /><Skeleton className="h-56" /></div>
  return <>{r.data ? children(r.data) : idle}</>
}

export function Bars({ rows, unit, color = 'from-cyan to-violet' }: { rows: Count[]; unit?: string; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="mb-1 flex justify-between gap-3"><span className="truncate text-fg-dim">{r.label}</span><span className="tabular-nums">{fmtNum(r.count)}{unit}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><motion.div className={`h-full rounded-full bg-gradient-to-r ${color}`} initial={{ width: 0 }} animate={{ width: `${(100 * r.count) / max}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}

/** Company results with one action: analyse the buyers. `extra` adds a column. */
export function CompanyTable<T extends CompanyRow>({ rows, extra }: { rows: T[]; extra?: { head: string; cell: (row: T) => ReactNode } }) {
  const { start, busy } = useAnalysis()
  if (!rows.length) return <EmptyState title="No companies match">Try different companies or a broader description.</EmptyState>
  const th = 'px-4 py-3 font-medium'
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-fg-mute"><tr><th className={th}>Company</th>{extra && <th className={th}>{extra.head}</th>}<th className={th}>Country</th><th className={th}>Employees</th><th className={th}>Revenue</th><th className={th}><span className="sr-only">Action</span></th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.company_id ?? c.name} className="border-t border-white/[.04] hover:bg-white/[.02]">
              <td className="px-4 py-3 font-medium">{c.name ?? 'Name not provided'}</td>
              {extra && <td className="px-4 py-3">{extra.cell(c)}</td>}
              <td className="px-4 py-3 text-fg-dim">{c.country ?? '—'}</td>
              <td className="px-4 py-3">{c.employee_range ? <Tag>{c.employee_range}</Tag> : '—'}</td>
              <td className="px-4 py-3 text-fg-dim">{c.revenue_range ?? '—'}</td>
              <td className="px-4 py-3 text-right"><button className="btn-cyan whitespace-nowrap px-3 py-1.5 text-xs" disabled={busy || !(c.company_id || c.name)} onClick={() => void start({ company_id: c.company_id, name: c.name })}><Sparkles className="h-3.5 w-3.5" />Analyse buyers</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Pick companies from the pipeline. `single` allows only one. */
export function PipelinePicker({ picked, onChange, max, analysedOnly = false, single = false }: { picked: string[]; onChange: (domains: string[]) => void; max: number; analysedOnly?: boolean; single?: boolean }) {
  const pipe = useResource<{ cards: PipelineCard[] }>((s) => api.get('/api/pipeline', s), [])
  if (pipe.error) return <ErrorState error={pipe.error} onRetry={pipe.reload} />
  if (!pipe.data) return <Skeleton className="h-24" />
  const cards = pipe.data.cards.filter((c) => !analysedOnly || c.analysis_id)
  if (!cards.length) return <EmptyState title="No companies here yet">Analyse a company in Buyer Discovery. It then joins the pipeline and appears here.</EmptyState>
  const toggle = (d: string) => onChange(single ? [d] : picked.includes(d) ? picked.filter((x) => x !== d) : [...picked, d])
  return (
    <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
      {cards.map((c) => {
        const on = picked.includes(c.domain)
        return (
          <li key={c.domain}>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[.06] px-3 py-2 hover:bg-white/[.03]">
              <input type={single ? 'radio' : 'checkbox'} name="pipeline-company" className="h-4 w-4 accent-coral" checked={on} disabled={!single && !on && picked.length >= max} onChange={() => toggle(c.domain)} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm">{c.company_name || c.domain}</span><span className="text-xs text-fg-mute">{c.domain} · {stageLabel(c.stage)}</span></span>
              <PriorityBadge value={c.priority} />
            </label>
          </li>
        )
      })}
    </ul>
  )
}
