import { useState } from 'react'
import { ChevronLeft, ChevronRight, Swords } from 'lucide-react'
import { api } from '../api/client'
import type { CompetitorResult, Filters } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Bars, CompanyTable, Outcome, Warnings, readMarket, useProduct, useRun } from '../components/studio'
import { Card, EmptyState, PageHeader, Spinner, Tag } from '../components/ui'
import { VoiceInput, useHandoff } from '../components/voice'
import { fmtNum } from '../lib/format'

export default function Competitors() {
  const [name, setName] = useState('')
  const [market, setMarket] = useState('')
  const [product, setProduct] = useProduct()
  const [filters, setFilters] = useState<Filters | null>(null)
  const r = useRun<CompetitorResult>()

  const run = (competitor: string) => r.run(async () => {
    const f = market.trim() ? await readMarket(market) : null
    setFilters(f)
    return api.post<CompetitorResult>('/api/plan/competitors', { competitor, product, filters: f })
  })
  // Talking points come with page 1 only, so keep them while paging.
  const page = (n: number) => r.run(async () => {
    const next = await api.post<CompetitorResult>('/api/plan/competitors', { competitor: r.data!.competitor, product, filters, page: n })
    return { ...next, plays: r.data!.plays, plays_source: r.data!.plays_source }
  }, true)
  useHandoff<{ text?: string }>((h) => { if (h.text) { setName(h.text); void run(h.text) } })

  return (
    <>
      <PageHeader title="Competitor customers" subtitle="Plan: name a competing product. SMARTe technology data shows which companies use it, and you get talking points for the first conversation." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form className="grid gap-4 md:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void run(name) }}>
          <div><label htmlFor="comp" className="label">Competing product or vendor</label><VoiceInput id="comp" className="input" maxLength={80} placeholder="e.g. HubSpot" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label htmlFor="mkt" className="label">Market (optional)</label><VoiceInput id="mkt" className="input" maxLength={600} placeholder="e.g. US software companies" value={market} onChange={(e) => setMarket(e.target.value)} /></div>
          <div><label htmlFor="prod" className="label">What you sell</label><VoiceInput id="prod" className="input" maxLength={200} placeholder="one line" value={product} onChange={(e) => setProduct(e.target.value)} /></div>
          <div className="md:col-span-3"><button className="btn-primary" disabled={r.busy || name.trim().length < 2}>{r.busy ? <Spinner /> : <Swords className="h-4 w-4" />}Find their customers</button></div>
        </form>
      </Card>
      <Outcome r={r} title="Competitor customers could not be found" idle={<EmptyState title="Which product do you replace?">Results come from SMARTe Discover's technology filter.</EmptyState>}>
        {(d) => d.total === 0 ? <EmptyState title={`SMARTe found no companies using ${d.competitor}`}>Check the spelling, try the vendor's name, or remove the market.</EmptyState> : (
          <div className="space-y-5">
            <Warnings items={d.warnings} />
            <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
              {d.plays && (
                <Card>
                  <h2 className="mb-2 flex items-center gap-2 font-medium">How to open the conversation <Tag tone={d.plays_source === 'ai' ? 'violet' : 'dim'}>{d.plays_source === 'ai' ? 'Written by AI' : 'Template'}</Tag></h2>
                  <p className="text-sm text-fg-dim">{d.plays.angle}</p>
                  <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                    <div><div className="label">Ask</div><ul className="list-disc space-y-1 pl-4 text-fg-dim">{d.plays.questions.map((q) => <li key={q}>{q}</li>)}</ul></div>
                    <div><div className="label">Avoid</div><ul className="list-disc space-y-1 pl-4 text-fg-dim">{d.plays.avoid.map((q) => <li key={q}>{q}</li>)}</ul></div>
                  </div>
                </Card>
              )}
              <Card><h2 className="mb-3 font-medium">Their customers by industry</h2><Bars rows={d.industries} /></Card>
            </div>
            <Card className="p-0">
              <div className="flex items-center justify-between gap-3 border-b border-white/[.06] p-4 text-sm">
                <div><span className="text-lg font-semibold text-cyan-soft">{fmtNum(d.total)}</span> <span className="text-fg-dim">companies use {d.competitor} (matched on {d.matched_on})</span></div>
                {d.pages > 1 && <div className="flex items-center gap-2 text-fg-dim">Page {d.page} of {fmtNum(d.pages)}
                  <button className="btn-ghost px-2.5 py-1.5" aria-label="Previous page" disabled={d.page <= 1 || r.busy} onClick={() => void page(d.page - 1)}><ChevronLeft className="h-4 w-4" /></button>
                  <button className="btn-ghost px-2.5 py-1.5" aria-label="Next page" disabled={d.page >= d.pages || r.busy} onClick={() => void page(d.page + 1)}><ChevronRight className="h-4 w-4" /></button></div>}
              </div>
              <CompanyTable rows={d.items} />
            </Card>
          </div>
        )}
      </Outcome>
    </>
  )
}
