import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, Gauge, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../api/client'
import type { CompanyRow, Filters, MarketSize, RankResponse } from '../api/types'
import { fmtNum } from '../lib/format'
import { useAnalysis } from './analysis'
import { Card, ErrorState, Notice, Skeleton, Spinner, Tag } from './ui'

const BREAKDOWNS = [
  { v: 'companyCountry', l: 'Country' }, { v: 'industry', l: 'Industry' }, { v: 'globalHeadcount', l: 'Headcount' },
  { v: 'globalRevenue', l: 'Revenue' }, { v: 'seniorityLevel', l: 'Seniority (people)' }, { v: 'department', l: 'Department (people)' },
]

/** Plan: market size from SMARTe Discover stats, for the current filters. */
export function MarketSizeCard({ filters }: { filters: Filters | null }) {
  const [by, setBy] = useState('companyCountry')
  const [data, setData] = useState<MarketSize | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const key = JSON.stringify(filters)
  useEffect(() => {
    if (!filters || !Object.keys(filters.company).length) { setData(null); return }
    setLoading(true); setError(null)
    api.post<MarketSize>('/api/icp/size', { filters, aggregateBy: by }).then(setData).catch((e) => setError(e as ApiError)).finally(() => setLoading(false))
  }, [key, by]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!filters || !Object.keys(filters.company).length) return null
  const rows = data?.stats.breakdown ?? []
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <Card className="mb-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-medium"><BarChart3 className="h-4 w-4 text-cyan" />Market size <span className="text-xs font-normal text-fg-mute">SMARTe Discover stats</span></h2>
        <div className="flex items-center gap-2 text-sm"><label htmlFor="mbd" className="text-fg-mute">Break down by</label>
          <select id="mbd" className="input w-48 py-1.5" value={by} onChange={(e) => setBy(e.target.value)}>{BREAKDOWNS.map((b) => <option key={b.v} value={b.v}>{b.l}</option>)}</select></div>
      </div>
      {error && <ErrorState error={error} title="Market size could not be loaded" />}
      {loading && !data && <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>}
      {data && (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div className="rounded-xl border border-white/[.06] p-3"><div className="text-xs uppercase tracking-wider text-fg-mute">Companies</div><div className="text-3xl font-semibold tabular-nums text-cyan-soft">{fmtNum(data.stats.companies)}</div></div>
            <div className="rounded-xl border border-white/[.06] p-3"><div className="text-xs uppercase tracking-wider text-fg-mute">People</div><div className="text-3xl font-semibold tabular-nums text-coral-soft">{fmtNum(data.stats.persons)}</div><div className="text-[11px] text-fg-mute">counts only, no records</div></div>
          </div>
          <div className={clsx('space-y-2', loading && 'opacity-60')}>
            {rows.length === 0 && <p className="text-sm text-fg-mute">SMARTe returned no breakdown for these filters.</p>}
            {rows.slice(0, 10).map((r) => (
              <div key={r.label} className="flex items-center gap-3 text-sm">
                <span className="w-44 shrink-0 truncate text-fg-dim" title={r.label}>{r.label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5"><motion.div className="h-full rounded-full bg-gradient-to-r from-cyan to-violet" initial={{ width: 0 }} animate={{ width: `${(r.count / max) * 100}%` }} /></div>
                <span className="w-20 text-right tabular-nums">{fmtNum(r.count)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

const TIER: Record<string, string> = { Hot: 'border-coral/40 bg-coral/10 text-coral-soft', Warm: 'border-warn/40 bg-warn/10 text-warn', Cold: 'border-cyan/30 bg-cyan/10 text-cyan-soft' }

/** Target: score up to 10 selected accounts on ICP fit (SMARTe Enrich) and signal heat (SMARTe Signals). */
export function AccountScores({ selected, filters, onClear }: { selected: CompanyRow[]; filters: Filters | null; onClear: () => void }) {
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<RankResponse | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const { start, busy: analysing } = useAnalysis()
  const run = async () => {
    setBusy(true); setError(null)
    try { setOut(await api.post<RankResponse>('/api/target/rank', { accounts: selected, filters })) } catch (e) { setError(e as ApiError) } finally { setBusy(false) }
  }
  return (
    <Card hi className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-medium"><Gauge className="h-4 w-4 text-coral" />Account scoring</h2>
          <p className="muted mt-1">Select up to 10 companies below, then score them: 60% ICP fit (from SMARTe Enrich) and 40% signal heat (from SMARTe Signals, weighted by recency).</p>
        </div>
        <div className="flex items-center gap-2"><span className="text-sm text-fg-dim">{selected.length} of 10 selected</span>
          {selected.length > 0 && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={onClear}>Clear</button>}
          <button className="btn-primary" disabled={busy || !selected.length} onClick={() => void run()}>{busy ? <Spinner /> : <Gauge className="h-4 w-4" />}Score accounts</button></div>
      </div>
      {error && <div className="mt-4"><ErrorState error={error} title="Scoring failed" /></div>}
      {out && (
        <div className="mt-5 space-y-3 border-t border-white/[.06] pt-4">
          {out.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
          {out.accounts.map((a, i) => (
            <motion.div key={a.company_id ?? a.name} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="grid gap-3 rounded-xl border border-white/[.06] p-4 lg:grid-cols-[auto_1fr_auto] lg:items-center">
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-white/5 text-lg font-semibold tabular-nums">{a.score}</div>
                <span className={clsx('rounded-full border px-2 py-0.5 text-xs', TIER[a.tier] ?? TIER.Cold)}>{a.tier}</span>
              </div>
              <div className="min-w-0">
                <div className="font-medium">{a.name} <span className="text-xs font-normal text-fg-mute">{[a.industry, a.country, a.employee_range].filter(Boolean).join(' · ')}</span></div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  <Tag tone="violet">Fit {a.fit.score}</Tag>
                  <Tag tone="cyan">{a.signal.score === null ? `Signals: ${a.signal.state.replace(/_/g, ' ')}` : `Heat ${a.signal.score} · ${a.signal.recent_30d} in 30 days`}</Tag>
                  {a.fit.reasons.slice(0, 2).map((r) => <Tag key={r}>{r}</Tag>)}
                </div>
                {a.why_now && <p className="mt-1.5 text-sm text-fg-dim">{a.why_now}</p>}
              </div>
              <button className="btn-cyan px-3 py-1.5 text-xs" disabled={analysing} onClick={() => void start({ company_id: a.company_id, name: a.name, domain: a.website })}><Sparkles className="h-3.5 w-3.5" />Analyse buyers</button>
            </motion.div>
          ))}
          <p className="text-[11px] text-fg-mute">Scores come from this app's fixed formula over SMARTe data; they are not SMARTe scores. "Why now" notes are {out.why_source === 'ai' ? 'AI-written from the signals' : 'templates'}.</p>
        </div>
      )}
    </Card>
  )
}
