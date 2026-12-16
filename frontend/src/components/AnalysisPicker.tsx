import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { api } from '../api/client'
import type { Analysis, AnalysisSummary } from '../api/types'
import { useResource } from '../hooks/useApi'
import { timeAgo } from '../lib/format'
import { QuickAnalyse } from './QuickAnalyse'
import { Card, EmptyState, ErrorState, Skeleton, Tag } from './ui'

export function useAnalysisById(id: string | undefined) {
  return useResource<{ analysis: Analysis }>((s) => api.get(`/api/analyses/${encodeURIComponent(id ?? '')}`, s), [id], !!id)
}

/** Lists stored analyses so the user can open one. Shown when a screen has no analysis selected. */
export function AnalysisPicker({ base, intro }: { base: string; intro: string }) {
  const r = useResource<{ analyses: AnalysisSummary[] }>((s) => api.get('/api/analyses?limit=50', s), [])
  const latest = new Map<string, AnalysisSummary>()
  r.data?.analyses.forEach((a) => { if (!latest.has(a.domain)) latest.set(a.domain, a) })
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <Card hi>
        <h2 className="mb-1 font-medium">Analyse a company</h2>
        <p className="muted mb-4">{intro}</p>
        <QuickAnalyse />
      </Card>
      <Card>
        <h2 className="mb-3 font-medium">Or open an analysis</h2>
        {r.error && <ErrorState error={r.error} onRetry={r.reload} />}
        {r.loading && <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>}
        {r.data && latest.size === 0 && <EmptyState title="No analyses yet">Run your first analysis on the left.</EmptyState>}
        <ul className="space-y-2">
          {[...latest.values()].map((a) => (
            <li key={a.id}>
              <Link to={`${base}/${a.id}`} className="group flex items-center gap-3 rounded-xl border border-white/[.05] p-3 hover:border-cyan/30 hover:bg-white/[.02]">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.company_name || a.domain}</div>
                  <div className="text-xs text-fg-mute">{a.domain} · {timeAgo(a.created_at)}</div>
                </div>
                <Tag tone="cyan">{a.signal_count} signals</Tag><Tag>{a.buyer_count} buyers</Tag>
                <ArrowRight className="h-4 w-4 text-fg-mute group-hover:text-cyan" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

export function AnalysisHeaderLinks({ id, current }: { id: string; current: 'buyers' | 'arena' | 'committee' }) {
  const links = [{ k: 'buyers', to: `/buyers/${id}`, l: 'Buyers' }, { k: 'arena', to: `/arena/${id}`, l: 'Evidence arena' }, { k: 'committee', to: `/committee/${id}`, l: 'Committee map' }]
  return (
    <div className="inline-flex rounded-xl border border-white/10 bg-ink-900/70 p-1">
      {links.map((x) => x.k === current ? <span key={x.k} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm">{x.l}</span> : <Link key={x.k} to={x.to} className="rounded-lg px-3 py-1.5 text-sm text-fg-dim hover:text-fg">{x.l}</Link>)}
    </div>
  )
}
