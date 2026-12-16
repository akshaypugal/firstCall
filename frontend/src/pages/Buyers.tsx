import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Bot, ChevronDown, Download, ExternalLink, RefreshCw, ShieldQuestion, Sparkles, Trophy } from 'lucide-react'
import clsx from 'clsx'
import type { Analysis, AnalysisSignal, Buyer } from '../api/types'
import { AnalysisHeaderLinks, AnalysisPicker, useAnalysisById } from '../components/AnalysisPicker'
import { StepList, useAnalysis } from '../components/analysis'
import { DemoNotice } from '../components/DemoNotice'
import { MessagePanel } from '../components/MessagePanel'
import { ContactReveal } from '../components/ContactReveal'
import { Card, EmptyState, ErrorState, Notice, PageHeader, PriorityBadge, Skeleton, Tag } from '../components/ui'
import { download, fmtDate, humanRole, timeAgo, toCsv } from '../lib/format'

function SignalRef({ s }: { s: AnalysisSignal | undefined }) {
  if (!s) return null
  return (
    <span className="group relative inline-flex">
      <Tag tone="cyan">{s.ref} · {s.category ?? 'Signal'}</Tag>
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 hidden w-72 rounded-xl border border-white/10 bg-ink-800 p-3 text-xs text-fg shadow-xl group-hover:block">{s.title}<span className="mt-1 block text-fg-mute">{fmtDate(s.found_at)}</span></span>
    </span>
  )
}

function BuyerCard({ b, signals, recommended, index, analysisId, demo }: { b: Buyer; signals: Map<string, AnalysisSignal>; recommended: boolean; index: number; analysisId: string; demo: boolean }) {
  const [open, setOpen] = useState(index < 2)
  const ai = b.ai
  return (
    <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.05, 0.4) }}
      className={clsx('glass overflow-hidden', recommended && 'border-coral/40 shadow-coral')}>
      <button className="flex w-full items-start gap-4 p-4 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <div className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-semibold', ai ? 'bg-gradient-to-br from-coral/30 to-violet/30 text-fg' : 'bg-white/5 text-fg-mute')}>{ai ? `#${ai.rank}` : b.ref}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{b.title ?? 'Title not provided'}</span>
            {recommended && <span className="inline-flex items-center gap-1 rounded-full bg-coral/15 px-2 py-0.5 text-xs text-coral-soft"><Trophy className="h-3 w-3" />AI recommendation</span>}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            {b.level && <Tag>{b.level}</Tag>}{b.function && <Tag>{b.function}</Tag>}{b.sub_function && <Tag>{b.sub_function}</Tag>}{b.country && <Tag>{b.country}</Tag>}
            {ai && <Tag tone="violet">{humanRole(ai.role)} (AI-inferred)</Tag>}
            {b.source === 'discover' && <Tag tone="cyan">SMARTe Discover</Tag>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3"><PriorityBadge value={ai?.priority} /><ChevronDown className={clsx('h-4 w-4 text-fg-mute transition', open && 'rotate-180')} /></div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-white/[.06]">
            {ai ? (
              <div className="grid gap-4 p-4 md:grid-cols-2">
                <div className="space-y-3 text-sm">
                  <div><div className="label">Why this buyer</div><p className="text-fg-dim">{ai.why || '—'}</p></div>
                  <div><div className="label">Likely influence</div><p className="text-fg-dim">{ai.influence || '—'}</p></div>
                  <div><div className="label">Link to the signals</div><p className="text-fg-dim">{ai.relationship_to_event || '—'}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">{ai.supporting_signals.length ? ai.supporting_signals.map((r) => <SignalRef key={r} s={signals.get(r)} />) : <span className="text-xs text-fg-mute">No signal supports this buyer.</span>}</div></div>
                </div>
                <div className="space-y-3 text-sm">
                  <div><div className="label">Evidence</div><ul className="list-disc space-y-1 pl-4 text-fg-dim">{ai.evidence.map((x) => <li key={x}>{x}</li>)}{!ai.evidence.length && <li className="list-none text-fg-mute">None given.</li>}</ul></div>
                  <div><div className="label">Not known</div><ul className="list-disc space-y-1 pl-4 text-fg-dim">{ai.uncertainty.map((x) => <li key={x}>{x}</li>)}{!ai.uncertainty.length && <li className="list-none text-fg-mute">None given.</li>}</ul></div>
                  {ai.counterpoints.length > 0 && <div><div className="label">Counterpoints</div><ul className="list-disc space-y-1 pl-4 text-warn/90">{ai.counterpoints.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                </div>
              </div>
            
            ) : <p className="p-4 text-sm text-fg-mute">No AI evaluation for this buyer. The details above come straight from SMARTe{b.source === 'discover' ? ' Discover' : "'s buying group"}.</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {b.contact_ref && <ContactReveal analysisId={analysisId} buyerRef={b.ref} hasEmail={b.has_email} hasMobile={b.has_mobile} demo={demo} />}
    </motion.li>
  )
}

function exportCsv(a: Analysis) {
  const rows: (string | number | null)[][] = [['rank', 'title', 'level', 'function', 'sub_function', 'country', 'priority (AI)', 'role (AI)', 'why (AI)', 'supporting signals']]
  a.buyers.forEach((b) => rows.push([b.ai?.rank ?? '', b.title, b.level, b.function, b.sub_function, b.country, b.ai?.priority ?? '', b.ai ? humanRole(b.ai.role) : '', b.ai?.why ?? '', b.ai?.supporting_signals.join(' ') ?? '']))
  download(`first-call-${a.domain}-${a.created_at.slice(0, 10)}.csv`, toCsv(rows))
}

function AnalysisView({ a }: { a: Analysis }) {
  const { start, busy } = useAnalysis()
  const signals = useMemo(() => new Map(a.signals.map((s) => [s.ref, s])), [a])
  const rec = a.ai.recommendation?.ref
  const c = a.company
  return (
    <>
      <PageHeader title={c.name || a.domain}
        subtitle={<>{a.domain} · analysed {timeAgo(a.created_at)} by {a.created_by} · sources: {a.sources.join(', ') || 'none'}</>}
        actions={<>
          <AnalysisHeaderLinks id={a.id} current="buyers" />
          <button className="btn-ghost" onClick={() => exportCsv(a)}><Download className="h-4 w-4" />CSV</button>
          <button className="btn-cyan" disabled={busy} onClick={() => void start({ domain: a.domain, name: c.name, company_id: c.company_id })}><RefreshCw className="h-4 w-4" />Re-run</button>
        </>} />
      <DemoNotice />
      {a.warnings.length > 0 && <div className="mb-5 space-y-2">{a.warnings.map((w) => <Notice key={w}><AlertTriangle className="mr-2 inline h-4 w-4" />{w}</Notice>)}</div>}

      <div className="mb-5 grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Card>
          <h2 className="mb-3 text-sm font-medium text-fg-dim">Company (SMARTe Enrich)</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            {([['Industry', c.industry], ['Employees', c.employee_range], ['Revenue', c.revenue_range], ['Country', c.country], ['Last funding', c.last_funding_round], ['Website', c.website]] as const).map(([k, v]) => (
              <div key={k}><dt className="text-xs text-fg-mute">{k}</dt><dd className={v ? 'text-fg' : 'text-fg-mute'}>{v ?? 'Not provided'}</dd></div>
            ))}
          </dl>
        </Card>
        <Card hi={a.ai.used}>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-fg-dim"><Bot className="h-4 w-4 text-violet-soft" />AI evaluation {a.ai.model && <span className="font-mono text-xs text-fg-mute">{a.ai.model}</span>}</h2>
          {a.ai.used ? (
            <div className="space-y-3 text-sm">
              <p>{a.ai.summary}</p>
              {a.ai.recommendation?.rationale && <p className="text-fg-dim"><Sparkles className="mr-1 inline h-4 w-4 text-coral" />{a.ai.recommendation.rationale}</p>}
              {a.ai.skeptic_summary && <p className="rounded-lg border border-warn/20 bg-warn/5 p-3 text-warn/90"><ShieldQuestion className="mr-1 inline h-4 w-4" />{a.ai.skeptic_summary}</p>}
              <p className="text-xs text-fg-mute">One structured AI evaluation of the SMARTe facts below. Roles, ranks and priorities are the model's inference, not SMARTe data.</p>
            </div>
          ) : <p className="text-sm text-fg-mute">This analysis has no AI evaluation. Buyers are listed in SMARTe's order.</p>}
        </Card>
      </div>

      <MessagePanel a={a} />

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <section>
          <h2 className="mb-3 font-medium">Buying group <span className="text-sm font-normal text-fg-mute">({a.buyers.length} from SMARTe · job titles; contact details only when you ask for them)</span></h2>
          {a.buyers.length === 0 ? <EmptyState title="No buyers returned">SMARTe's Buying Group agent returned no one for this company.</EmptyState> :
            <ul className="space-y-3">{a.buyers.map((b, i) => <BuyerCard key={b.ref} b={b} signals={signals} recommended={b.ref === rec} index={i} analysisId={a.id} demo={a.data_source === 'demo'} />)}</ul>}
        </section>
        <aside>
          <h2 className="mb-3 font-medium">Signals used <span className="text-sm font-normal text-fg-mute">({a.signals.length})</span></h2>
          <Card className="p-3">
            {a.signals.length === 0 ? <p className="p-2 text-sm text-fg-mute">No signals were available.</p> : (
              <ul className="space-y-2">{a.signals.map((s) => (
                <li key={s.ref} className="rounded-lg border border-white/[.05] p-2.5">
                  <div className="flex items-center gap-2 text-xs text-fg-mute"><span className="font-mono text-cyan-soft">{s.ref}</span>{s.category && <Tag tone="cyan">{s.category}</Tag>}<span>{fmtDate(s.found_at)}</span></div>
                  <div className="mt-1 text-sm">{s.title}</div>
                  {s.url && /^https?:\/\//.test(s.url) && <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-xs text-cyan hover:underline"><ExternalLink className="h-3 w-3" />Source</a>}
                </li>))}</ul>
            )}
            {a.signals_via && <p className="mt-2 px-1 text-[11px] text-fg-mute">Via {a.signals_via}</p>}
          </Card>
        </aside>
      </div>
    </>
  )
}

export default function Buyers() {
  const { id } = useParams()
  const r = useAnalysisById(id)
  const { active, busy } = useAnalysis()
  if (!id) return (
    <>
      <PageHeader title="Buyer discovery" subtitle="For one company: its recent signals, SMARTe's buying group, and an AI evaluation of who is most likely to buy and why." />
      <DemoNotice />
      {busy && active?.job && <Card hi className="mb-5"><h2 className="mb-3 font-medium">Analysing {active.label}</h2><StepList steps={active.job.steps} /></Card>}
      <AnalysisPicker base="/buyers" intro="Enter a domain. The server fetches signals, asks SMARTe for the buying group and runs one AI evaluation, then saves the result." />
    </>
  )
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} title="This analysis could not be opened" />
  if (!r.data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-5 xl:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
  return <AnalysisView a={r.data.analysis} />
}
