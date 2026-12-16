import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, CopyPlus } from 'lucide-react'
import { api } from '../api/client'
import type { Lookalikes as Result } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { CompanyTable, Outcome, Warnings, useRun } from '../components/studio'
import { Card, EmptyState, PageHeader, Spinner, Tag } from '../components/ui'
import { VoiceArea, useHandoff } from '../components/voice'
import { fmtNum } from '../lib/format'

export default function Lookalikes() {
  const [domains, setDomains] = useState('')
  const r = useRun<Result>()
  const nav = useNavigate()
  const run = (value: string) => r.run(() => api.post<Result>('/api/plan/lookalikes', { domains: value }))
  useHandoff<{ domain?: string; domains?: string[] }>((h) => { const v = h.domains?.join(', ') ?? h.domain ?? ''; setDomains(v); void run(v) })

  return (
    <>
      <PageHeader title="Lookalike accounts" subtitle="Plan: name up to 10 of your best customers. SMARTe finds what they share, then finds new companies with the same pattern." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(domains) }}>
          <label htmlFor="seeds" className="label">Websites of your best customers</label>
          <VoiceArea id="seeds" spoken="domains" rows={2} maxLength={2000} className="input resize-none text-base" placeholder="e.g. ibm.com, siemens.com" value={domains} onChange={(e) => setDomains(e.target.value)} />
          <button className="btn-primary" disabled={r.busy || !domains.trim()}>{r.busy ? <Spinner /> : <CopyPlus className="h-4 w-4" />}Find lookalikes</button>
        </form>
      </Card>
      <Outcome r={r} title="Lookalikes could not be found" idle={<EmptyState title="Start with customers you already have">Two or more give a clearer pattern than one. Each company uses SMARTe Enrich once.</EmptyState>}>
        {(d) => (
          <div className="space-y-5">
            <Warnings items={d.warnings} />
            <Card>
              <h2 className="mb-3 font-medium">What {d.seeds.length === 1 ? d.seeds[0].name : `your ${d.seeds.length} customers`} {d.seeds.length === 1 ? 'looks like' : 'have in common'}</h2>
              <div className="flex flex-wrap gap-2">
                {d.pattern.industries.map((x) => <Tag key={x.label} tone="cyan">{x.label} · {Math.round(x.share * 100)}%</Tag>)}
                {d.pattern.countries.map((x) => <Tag key={x.label} tone="violet">{x.label} · {Math.round(x.share * 100)}%</Tag>)}
                {d.pattern.size && <Tag>{d.pattern.size.min === d.pattern.size.max ? fmtNum(d.pattern.size.min) : `${fmtNum(d.pattern.size.min)} to ${fmtNum(d.pattern.size.max)}`} staff</Tag>}
                {d.pattern.technologies.map((x) => <Tag key={x.label} tone="coral">Uses {x.label} · {Math.round(x.share * 100)}%</Tag>)}
              </div>
            </Card>
            <Card className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-4">
                <div className="text-sm"><span className="text-lg font-semibold text-cyan-soft">{fmtNum(d.total)}</span> <span className="text-fg-dim">{d.total === 1 ? 'company matches' : 'companies match'}{d.items.length > 1 && `. The first ${d.items.length} are ranked by similarity`}.</span></div>
                <button className="btn-ghost" onClick={() => nav('/discover', { state: { handoff: { filters: d.filters } } })}><Building2 className="h-4 w-4" />See all in Discover</button>
              </div>
              <CompanyTable rows={d.items} extra={{ head: 'Similarity', cell: (c) => (
                <div className="w-52"><div className="flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-cyan to-coral" style={{ width: `${c.similarity}%` }} /></div><span className="w-8 text-right tabular-nums">{c.similarity}</span></div>
                  <div className="mt-1 text-xs text-fg-mute">{c.reasons.join(' · ')}</div></div>) }} />
            </Card>
          </div>
        )}
      </Outcome>
    </>
  )
}
