import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Users, FileText, Database, ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../api/client'
import type { AudienceSim } from '../api/types'
import { Card, EmptyState, ErrorState, Notice, PageHeader, Skeleton, Tag } from '../components/ui'
import { useResource } from '../hooks/useApi'
import { fmtNum, timeAgo } from '../lib/format'

function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return (
    <div className="space-y-2">
      {rows.map(([label, n]) => (
        <div key={label} className="flex items-center gap-3 text-sm">
          <span className="w-44 shrink-0 truncate capitalize text-fg-dim" title={label}>{label}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5"><motion.div className="h-full rounded-full bg-gradient-to-r from-cyan to-violet" initial={{ width: 0 }} animate={{ width: `${(n / max) * 100}%` }} /></div>
          <span className="w-24 text-right tabular-nums">{fmtNum(n)}</span>
        </div>
      ))}
    </div>
  )
}

/** Render the report's markdown as plain text blocks: headings, bullets and paragraphs. No HTML is injected. */
function ReportText({ md }: { md: string }) {
  const blocks = md.split(/\n{2,}/).map((b) => b.trim()).filter((b) => b && !/^-{3,}$/.test(b))
  return (
    <div className="space-y-3 text-sm leading-relaxed text-fg-dim">
      {blocks.map((b, i) => {
        const h = b.match(/^(#{1,4})\s+(.*)$/s)
        if (h) return <h3 key={i} className={clsx('font-medium text-fg', h[1].length <= 2 ? 'pt-2 text-base' : 'text-sm')}>{h[2].replace(/\*\*/g, '')}</h3>
        return <p key={i} className="whitespace-pre-line">{b.replace(/\*\*/g, '').replace(/^>\s?/gm, '')}</p>
      })}
    </div>
  )
}

export default function Audience() {
  const r = useResource<{ simulation: AudienceSim }>((s) => api.get('/api/audience', s), [])
  const [showAll, setShowAll] = useState(false)
  const sim = r.data?.simulation
  const mix = useMemo(() => {
    const m = new Map<string, number>()
    sim?.seed_personas.forEach((p) => m.set(p.group, (m.get(p.group) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [sim])

  return (
    <>
      <PageHeader title="Audience simulation" subtitle="Who MirrorFish AI is for, and how they react. SMARTe Discover counts set the role mix; a local MiroFish swarm (50 AI personas, OpenAI + Zep) simulates their reactions." />
      {r.loading && <div className="space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>}
      {r.error && (r.error.status === 404 ? <EmptyState title="No simulation yet">{r.error.message}</EmptyState> : <ErrorState error={r.error} onRetry={r.reload} />)}
      {sim && (
        <div className="space-y-5">
          <Notice tone="info">The personas are fictional AI agents built from SMARTe counts (no real people, no contact data). Only the counts summary and persona roles were sent to MiroFish, OpenAI and Zep. Simulated reactions are a judgment aid, not market research. Run {timeAgo(sim.generated_at)}, {sim.rounds} rounds, {sim.minutes} min.</Notice>
          {sim.smarte_summary.assumptions?.map((a) => <Notice key={a}>{a}</Notice>)}
          <div className="grid gap-5 xl:grid-cols-3">
            <Card>
              <h2 className="mb-1 flex items-center gap-2 font-medium"><Database className="h-4 w-4 text-cyan" />SMARTe market summary</h2>
              <p className="mb-4 text-xs text-fg-mute">{sim.smarte_summary.source} · {sim.smarte_summary.country}: {fmtNum(sim.smarte_summary.companies)} companies, {fmtNum(sim.smarte_summary.persons)} people</p>
              <div className="label">By department</div>
              <Bars rows={Object.entries(sim.smarte_summary.by_department)} />
              <div className="label mt-4">By seniority</div>
              <Bars rows={Object.entries(sim.smarte_summary.by_seniority)} />
            </Card>
            <Card>
              <h2 className="mb-4 flex items-center gap-2 font-medium"><Users className="h-4 w-4 text-coral" />The 50 personas</h2>
              <Bars rows={mix} />
              <ul className="mt-4 max-h-80 space-y-1.5 overflow-y-auto pr-1 text-sm">
                {(showAll ? sim.seed_personas : sim.seed_personas.slice(0, 12)).map((p, i) => (
                  <li key={i} className="rounded-lg border border-white/[.05] px-3 py-2"><div className="font-medium">{p.role}</div><div className="text-xs text-fg-mute">{p.cares}</div></li>
                ))}
              </ul>
              {sim.seed_personas.length > 12 && <button className="btn-ghost mt-2 px-3 py-1.5 text-xs" onClick={() => setShowAll((v) => !v)}><ChevronDown className={clsx('h-3.5 w-3.5 transition', showAll && 'rotate-180')} />{showAll ? 'Show fewer' : `Show all ${sim.seed_personas.length}`}</button>}
            </Card>
            <Card>
              <h2 className="mb-4 font-medium">Agent profiles (MiroFish)</h2>
              {sim.profiles.length === 0 && <p className="text-sm text-fg-mute">No profiles returned.</p>}
              <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1 text-sm">
                {sim.profiles.slice(0, 50).map((p, i) => (
                  <li key={i} className="rounded-lg border border-white/[.05] px-3 py-2">
                    <div className="font-medium">{p.name || p.profession || p.username || `Agent ${i + 1}`}</div>
                    <p className="line-clamp-3 text-xs text-fg-mute">{p.bio || p.persona || [p.mbti && `MBTI ${p.mbti}`, p.age && `age ${p.age}`].filter(Boolean).join(' · ')}</p>
                    {p.interested_topics && p.interested_topics.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{p.interested_topics.slice(0, 3).map((t) => <Tag key={t}>{t}</Tag>)}</div>}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Card hi>
            <h2 className="mb-1 flex items-center gap-2 font-medium"><FileText className="h-4 w-4 text-violet" />{sim.report.title || 'MiroFish simulation report'}</h2>
            <p className="mb-4 text-xs text-fg-mute">Question: {sim.requirement}</p>
            {sim.report.markdown ? <ReportText md={sim.report.markdown} /> : <p className="text-sm text-fg-mute">The report is empty.</p>}
          </Card>
        </div>
      )}
    </>
  )
}
