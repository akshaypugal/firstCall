import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowUpRight, Building2, Clock, Mic, Radar, UserSearch } from 'lucide-react'
import { api } from '../api/client'
import { STAGES, type Overview as OverviewData } from '../api/types'
import { useAnalysis } from '../components/analysis'
import { CoreStage } from '../components/CoreStage'
import { DemoNotice } from '../components/DemoNotice'
import { NAV_GROUPS } from '../components/nav'
import { QuickAnalyse } from '../components/QuickAnalyse'
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, Stat, Tag } from '../components/ui'
import { useVoice } from '../components/voice'
import { useResource } from '../hooks/useApi'
import { fmtNum, stageLabel, timeAgo } from '../lib/format'

export default function Overview() {
  const { active } = useAnalysis()
  const voice = useVoice()
  const jobDone = active?.job?.status
  const r = useResource<OverviewData>((s) => api.get('/api/overview', s), [jobDone])
  const k = r.data?.kpis
  const running = !!active && (active.starting || active.job?.status === 'running')
  const empty = r.data && r.data.kpis.analyses_run === 0
  const maxStage = Math.max(1, ...STAGES.map((s) => r.data?.pipeline[s] ?? 0))

  return (
    <>
      <PageHeader title="Intelligence overview" subtitle="Everything below is counted from analyses this workspace has run. Nothing is estimated." actions={<QuickAnalyse compact />} />
      <DemoNotice />
      {r.error && <div className="mb-6"><ErrorState error={r.error} onRetry={r.reload} /></div>}

      <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
        <Card hi className="relative overflow-hidden p-0">
          <div className="grid-bg absolute inset-0 opacity-40" aria-hidden />
          <div className="relative flex items-start justify-between p-5">
            <div>
              <div className="text-xs uppercase tracking-[.2em] text-cyan-soft">MirrorFish intelligence core</div>
              <div className="mt-1 text-lg font-semibold">{running ? `Analysing ${active?.label}…` : 'Find the signal. Challenge the evidence. Discover the buyer.'}</div>
            </div>
          </div>
          <div className="relative h-[300px] sm:h-[360px]">
            <CoreStage signals={k?.signals_detected ?? 0} buyers={k?.buyers_identified ?? 0} companies={k?.companies_analysed ?? 0} active={running} />
          </div>
          <div className="relative flex flex-wrap gap-4 border-t border-white/[.06] px-5 py-3 text-xs text-fg-dim">
            <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-cyan" />Signals ({fmtNum(k?.signals_detected)})</span>
            <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-coral-soft" />Buyers ({fmtNum(k?.buyers_identified)})</span>
            <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-violet-soft" />Companies ({fmtNum(k?.companies_analysed)})</span>
            <span className="ml-auto text-fg-mute">Each dot is one stored item (up to 60 per ring).</span>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-4 self-start">
          <Stat label="Companies analysed" value={fmtNum(k?.companies_analysed)} loading={r.loading && !r.data} />
          <Stat label="Signals detected" value={fmtNum(k?.signals_detected)} accent="cyan" hint="Latest analysis per company" loading={r.loading && !r.data} />
          <Stat label="Buyers identified" value={fmtNum(k?.buyers_identified)} accent="coral" hint="SMARTe buying group" loading={r.loading && !r.data} />
          <Stat label="High-priority opportunities" value={fmtNum(k?.high_priority_opportunities)} accent="coral" hint="Companies with a high-priority buyer (AI)" loading={r.loading && !r.data} />
          <Stat label="Analyses run" value={fmtNum(k?.analyses_run)} accent="violet" loading={r.loading && !r.data} />
          <Stat label="Last analysis" value={<span className="text-xl">{k?.last_analysis_at ? timeAgo(k.last_analysis_at) : 'None yet'}</span>} accent="violet" loading={r.loading && !r.data} />
          <Card className="col-span-2 p-4">
            <div className="mb-3 flex items-center justify-between text-xs uppercase tracking-wider text-fg-mute">Pipeline <Link to="/pipeline" className="normal-case text-cyan">Open</Link></div>
            <div className="space-y-2">
              {STAGES.map((s) => (
                <div key={s} className="flex items-center gap-3 text-xs">
                  <span className="w-28 shrink-0 text-fg-dim">{stageLabel(s)}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5"><motion.div className="h-full rounded-full bg-gradient-to-r from-cyan to-violet" initial={{ width: 0 }} animate={{ width: `${((r.data?.pipeline[s] ?? 0) / maxStage) * 100}%` }} /></div>
                  <span className="w-6 text-right tabular-nums">{r.data?.pipeline[s] ?? 0}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="text-lg font-semibold">From plan to proof, in one workspace</h2><p className="muted">Pick a step, or just say it: “find US fintech companies”, “brief me on ibm dot com”, “check my pipeline for new signals”.</p></div>
          <button className="btn bg-gradient-to-r from-cyan to-violet text-ink-950 hover:brightness-110" onClick={voice.open}><Mic className="h-4 w-4" />Speak a command</button>
        </div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {NAV_GROUPS.filter((g) => g.stage).map((g, i) => (
            <li key={g.stage} className="rounded-xl border border-white/[.06] bg-white/[.015] p-3">
              <div className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 text-xs font-semibold text-cyan-soft">{i + 1}</span><span className="font-medium">{g.stage}</span></div>
              <p className="mb-2 mt-1 text-xs text-fg-mute">{g.about}</p>
              <ul>{g.items.map((n) => <li key={n.to}><Link to={n.to} title={n.hint} className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm text-fg-dim hover:bg-white/[.05] hover:text-fg"><n.icon className="h-4 w-4 text-fg-mute" aria-hidden />{n.label}</Link></li>)}</ul>
            </li>
          ))}
        </ol>
      </Card>

      {empty ? (
        <div className="mt-6"><EmptyState title="No analyses yet" action={<Link className="btn-cyan" to="/discover"><Building2 className="h-4 w-4" />Find companies</Link>}>
          Enter a company domain above, or find companies that match your ideal customer, then analyse who is likely to buy.</EmptyState></div>
      ) : (
        <div className="mt-6 grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-1">
            <h2 className="mb-4 flex items-center gap-2 font-medium"><Radar className="h-4 w-4 text-cyan" />Recent buying signals</h2>
            {r.loading && !r.data ? <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div> : (
              <ul className="space-y-3">
                {r.data?.recent_signals.map((s) => (
                  <li key={`${s.analysis_id}-${s.ref}`}>
                    <Link to={`/buyers/${s.analysis_id}`} className="block rounded-xl border border-white/[.05] p-3 transition hover:border-cyan/30 hover:bg-white/[.02]">
                      <div className="flex items-center gap-2 text-xs text-fg-mute"><span className="truncate text-fg-dim">{s.company}</span>·<span>{timeAgo(s.found_at)}</span>{s.category && <Tag tone="cyan">{s.category}</Tag>}</div>
                      <div className="mt-1 line-clamp-2 text-sm">{s.title}</div>
                      {s.ai_linked && <div className="mt-1 text-xs text-fg-mute">{s.linked_buyers ? `Linked to ${s.linked_buyers} buyer${s.linked_buyers > 1 ? 's' : ''} by the AI evaluation` : 'Not linked to a buyer'}</div>}
                    </Link>
                  </li>
                ))}
                {r.data?.recent_signals.length === 0 && <li className="text-sm text-fg-mute">No signals in stored analyses.</li>}
              </ul>
            )}
          </Card>
          <Card className="xl:col-span-1">
            <h2 className="mb-4 flex items-center gap-2 font-medium"><UserSearch className="h-4 w-4 text-coral" />Top opportunities</h2>
            {r.loading && !r.data ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div> : (
              <ul className="space-y-3">
                {r.data?.top_opportunities.map((o) => (
                  <li key={o.analysis_id}>
                    <Link to={`/buyers/${o.analysis_id}`} className="group block rounded-xl border border-white/[.05] p-3 transition hover:border-coral/30 hover:bg-white/[.02]">
                      <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{o.company}</span><ArrowUpRight className="h-4 w-4 text-fg-mute group-hover:text-coral" /></div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                        <Tag tone="cyan">{o.signals} signals</Tag><Tag>{o.buyers} buyers</Tag>{o.high_priority_buyers > 0 && <Tag tone="coral">{o.high_priority_buyers} high priority</Tag>}
                      </div>
                      {o.top_buyer_title && <div className="mt-2 text-xs text-fg-dim">Top-ranked buyer: <span className="text-fg">{o.top_buyer_title}</span></div>}
                      {!o.ai_used && <div className="mt-2 text-xs text-fg-mute">No AI evaluation for this analysis.</div>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="xl:col-span-1">
            <h2 className="mb-4 flex items-center gap-2 font-medium"><Clock className="h-4 w-4 text-violet-soft" />Recent activity</h2>
            {r.loading && !r.data ? <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : (
              <ol className="relative space-y-4 border-l border-white/10 pl-4">
                {r.data?.recent_activity.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-ink-900 bg-violet" />
                    <Link to={`/buyers/${a.id}`} className="text-sm hover:text-cyan">{a.company_name || a.domain}</Link>
                    <div className="text-xs text-fg-mute">{timeAgo(a.created_at)} · {a.created_by} · {a.buyer_count} buyers · {a.signal_count} signals{a.ai_used ? '' : ' · no AI'}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
