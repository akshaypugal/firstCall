import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Info, ShieldQuestion, ThumbsDown, ThumbsUp } from 'lucide-react'
import clsx from 'clsx'
import type { Analysis, Assessment, Buyer, LensKey } from '../api/types'
import { AnalysisHeaderLinks, AnalysisPicker, useAnalysisById } from '../components/AnalysisPicker'
import { DemoNotice } from '../components/DemoNotice'
import { AssessBadge, Card, ErrorState, Notice, PageHeader, PriorityBadge, Skeleton, Tag } from '../components/ui'
import { humanRole } from '../lib/format'

const LENSES: { key: LensKey; label: string; q: string }[] = [
  { key: 'economic', label: 'Economic buyer', q: 'Do they likely control budget?' },
  { key: 'technical', label: 'Technical fit', q: 'Would they evaluate the solution?' },
  { key: 'champion', label: 'Champion potential', q: 'Would they push for it internally?' },
  { key: 'signal_fit', label: 'Signal fit', q: 'Do recent events point to them?' },
]
// Position on the bar only shows the model's word (strong/moderate/weak); it is not a score.
const LEVEL: Record<Assessment, number> = { strong: 3, moderate: 2, weak: 1, unclear: 0 }

function Side({ b, tone }: { b: Buyer; tone: 'cyan' | 'coral' }) {
  return (
    <div className={clsx('rounded-2xl border p-4', tone === 'cyan' ? 'border-cyan/30 bg-cyan/[.04]' : 'border-coral/30 bg-coral/[.04]')}>
      <div className="flex items-start justify-between gap-2">
        <div><div className="text-xs text-fg-mute">{b.ai ? `Rank #${b.ai.rank}` : b.ref}</div><div className="font-medium">{b.title ?? 'Title not provided'}</div></div>
        <PriorityBadge value={b.ai?.priority} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">{b.level && <Tag>{b.level}</Tag>}{b.function && <Tag>{b.function}</Tag>}{b.ai && <Tag tone="violet">{humanRole(b.ai.role)}</Tag>}</div>
    </div>
  )
}

function Case({ b }: { b: Buyer }) {
  const ai = b.ai!
  return (
    <div className="space-y-4 text-sm">
      <div><div className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ok"><ThumbsUp className="h-3.5 w-3.5" />Case for</div>
        <p className="text-fg-dim">{ai.why}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-fg-dim">{ai.evidence.map((e) => <li key={e}>{e}</li>)}</ul></div>
      <div><div className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-warn"><ThumbsDown className="h-3.5 w-3.5" />Case against</div>
        <ul className="list-disc space-y-1 pl-4 text-fg-dim">{[...ai.counterpoints, ...ai.uncertainty].map((e) => <li key={e}>{e}</li>)}{!ai.counterpoints.length && !ai.uncertainty.length && <li className="list-none text-fg-mute">None given.</li>}</ul></div>
    </div>
  )
}

function ArenaView({ a }: { a: Analysis }) {
  const evaluated = a.buyers.filter((b) => b.ai)
  const pool = evaluated.length ? evaluated : a.buyers
  const [left, setLeft] = useState(pool[0]?.ref)
  const [right, setRight] = useState(pool[1]?.ref ?? pool[0]?.ref)
  useEffect(() => { setLeft(pool[0]?.ref); setRight(pool[1]?.ref ?? pool[0]?.ref) }, [a.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const L = pool.find((b) => b.ref === left)
  const R = pool.find((b) => b.ref === right)
  const signalRows = useMemo(() => a.signals.map((s) => ({ s, cited: new Set(evaluated.filter((b) => b.ai!.supporting_signals.includes(s.ref)).map((b) => b.ref)) })), [a, evaluated])

  const picker = (value: string | undefined, set: (v: string) => void, id: string) => (
    <select id={id} aria-label="Choose buyer" className="input" value={value} onChange={(e) => set(e.target.value)}>
      {pool.map((b) => <option key={b.ref} value={b.ref}>{b.ai ? `#${b.ai.rank} ` : ''}{b.title ?? b.ref}</option>)}
    </select>
  )

  return (
    <>
      <PageHeader title="Evidence arena" subtitle={<>{a.company.name || a.domain}: compare two candidate buyers on the same evidence.</>} actions={<AnalysisHeaderLinks id={a.id} current="arena" />} />
      <DemoNotice />
      <div className="mb-5"><Notice tone="info"><Info className="mr-2 inline h-4 w-4" />This is not a live debate between agents. It sets out the single AI evaluation stored with this analysis, its four lens assessments, its case for and its counterpoints, so you can challenge the recommendation yourself.</Notice></div>
      {pool.length === 0 && <Card><p className="text-sm text-fg-mute">This analysis has no buyers to compare.</p></Card>}
      {!evaluated.length && pool.length > 0 && <div className="mb-5"><Notice>This analysis has no AI evaluation, so only SMARTe's facts can be compared. Re-run it with AI configured to see lens assessments.</Notice></div>}
      {L && R && (
        <>
          <div className="mb-4 grid gap-4 md:grid-cols-2">
            <div className="space-y-2">{picker(left, setLeft, 'left')}<Side b={L} tone="cyan" /></div>
            <div className="space-y-2">{picker(right, setRight, 'right')}<Side b={R} tone="coral" /></div>
          </div>
          {evaluated.length > 0 && L.ai && R.ai && (
            <>
              <Card className="mb-5">
                <h2 className="mb-4 font-medium">Lens by lens</h2>
                <div className="space-y-5">
                  {LENSES.map((lens) => {
                    const l = L.ai!.lenses[lens.key], r = R.ai!.lenses[lens.key]
                    return (
                      <div key={lens.key} className="grid items-center gap-3 md:grid-cols-[1fr_180px_1fr]">
                        <div className="md:text-right">
                          <div className="flex items-center gap-2 md:justify-end"><AssessBadge value={l.assessment} /></div>
                          <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-white/5 md:ml-auto md:w-2/3 md:flex-row-reverse"><motion.div className="h-full bg-cyan" initial={{ width: 0 }} animate={{ width: `${(LEVEL[l.assessment] / 3) * 100}%` }} /></div>
                          <p className="mt-1 text-xs text-fg-dim">{l.note || '—'}</p>
                        </div>
                        <div className="text-center"><div className="text-sm font-medium">{lens.label}</div><div className="text-xs text-fg-mute">{lens.q}</div></div>
                        <div>
                          <AssessBadge value={r.assessment} />
                          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/5 md:w-2/3"><motion.div className="h-full bg-coral" initial={{ width: 0 }} animate={{ width: `${(LEVEL[r.assessment] / 3) * 100}%` }} /></div>
                          <p className="mt-1 text-xs text-fg-dim">{r.note || '—'}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-4 text-[11px] text-fg-mute">Bars only show the AI's word (strong, moderate, weak, unclear). They are not scores.</p>
              </Card>
              <div className="mb-5 grid gap-5 md:grid-cols-2"><Card><Case b={L} /></Card><Card><Case b={R} /></Card></div>
            </>
          )}
          {evaluated.length === 0 && (
            <Card className="mb-5">
              <table className="w-full text-sm"><tbody>
                {(['level', 'function', 'sub_function', 'country'] as const).map((k) => (
                  <tr key={k} className="border-t border-white/[.05] first:border-0"><td className="py-2 pr-4 text-fg-mute">{k.replace('_', '-')}</td><td className="py-2">{L[k] ?? '—'}</td><td className="py-2">{R[k] ?? '—'}</td></tr>
                ))}
              </tbody></table>
            </Card>
          )}
        </>
      )}
      {a.ai.skeptic_summary && <Card className="mb-5 border-warn/25"><h2 className="mb-2 flex items-center gap-2 font-medium text-warn"><ShieldQuestion className="h-4 w-4" />Skeptic's view of the recommendation</h2><p className="text-sm text-fg-dim">{a.ai.skeptic_summary}</p></Card>}
      {evaluated.length > 0 && a.signals.length > 0 && (
        <Card className="p-0">
          <h2 className="p-4 pb-2 font-medium">Evidence ledger <span className="text-sm font-normal text-fg-mute">which signals each buyer's case cites</span></h2>
          <div className="overflow-x-auto p-4 pt-0">
            <table className="w-full min-w-[640px] text-xs">
              <thead><tr className="text-left text-fg-mute"><th className="py-2 pr-3 font-medium">Signal</th>{evaluated.map((b) => <th key={b.ref} className="px-2 py-2 text-center font-medium" title={b.title ?? ''}>#{b.ai!.rank}</th>)}</tr></thead>
              <tbody>{signalRows.map(({ s, cited }) => (
                <tr key={s.ref} className="border-t border-white/[.05]">
                  <td className="max-w-[340px] py-2 pr-3"><span className="font-mono text-cyan-soft">{s.ref}</span> <span className="text-fg-dim">{s.title}</span></td>
                  {evaluated.map((b) => <td key={b.ref} className="px-2 py-2 text-center">{cited.has(b.ref) ? <span className="inline-block h-3 w-3 rounded-full bg-cyan shadow-[0_0_8px_#ffcf3a]" aria-label="cited" /> : <span className="inline-block h-3 w-3 rounded-full border border-white/10" aria-label="not cited" />}</td>)}
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  )
}

export default function Arena() {
  const { id } = useParams()
  const r = useAnalysisById(id)
  if (!id) return (<><PageHeader title="Evidence arena" subtitle="Challenge the AI's buyer recommendation: compare candidates lens by lens, with the case for and against each." /><DemoNotice /><AnalysisPicker base="/arena" intro="Run an analysis first; the arena opens on its result." /></>)
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />
  if (!r.data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-64" /></div>
  return <ArenaView a={r.data.analysis} />
}
