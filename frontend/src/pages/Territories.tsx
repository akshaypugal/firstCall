import { useState } from 'react'
import { Download, Map } from 'lucide-react'
import { api } from '../api/client'
import type { TerritoryPlan } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Outcome, Warnings, readMarket, useRun } from '../components/studio'
import { Card, EmptyState, PageHeader, Segmented, Spinner, Stat } from '../components/ui'
import { VoiceInput } from '../components/voice'
import { download, fmtNum, toCsv } from '../lib/format'

const COLORS = ['#22d3ee', '#8b5cf6', '#ff6b4a', '#34d399', '#fbbf24', '#f472b6', '#60a5fa', '#a3e635', '#fb923c', '#2dd4bf', '#c084fc', '#f87171']
const SPLITS = [{ value: 'companyCountry', label: 'Country' }, { value: 'companyRegion', label: 'Region' }, { value: 'industry', label: 'Industry' }, { value: 'globalHeadcount', label: 'Company size' }] as const
const name = (s: TerritoryPlan['plan'][number]['segments'][number]) => (s.part ? `${s.label} (part ${s.part} of ${s.parts})` : s.label)

export default function Territories() {
  const [market, setMarket] = useState('')
  const [reps, setReps] = useState('')
  const [split, setSplit] = useState<(typeof SPLITS)[number]['value']>('companyCountry')
  const r = useRun<TerritoryPlan>()
  const run = () => r.run(async () => api.post<TerritoryPlan>('/api/target/territories', { filters: await readMarket(market), reps, splitBy: split }))

  return (
    <>
      <PageHeader title="Territory planner" subtitle="Target: split a market fairly between your reps. Company counts come from SMARTe Discover, and the split is fixed arithmetic you can check." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run() }}>
          <div className="grid gap-4 md:grid-cols-2">
            <div><label htmlFor="tm" className="label">Market</label><VoiceInput id="tm" className="input" maxLength={600} placeholder="e.g. Software companies with 50 to 1,000 employees" value={market} onChange={(e) => setMarket(e.target.value)} /></div>
            <div><label htmlFor="tr" className="label">Reps or teams, separated by commas</label><VoiceInput id="tr" className="input" maxLength={600} placeholder="e.g. East team, West team, Enterprise" value={reps} onChange={(e) => setReps(e.target.value)} /></div>
          </div>
          <div className="flex flex-wrap items-center gap-3"><span className="label mb-0">Split by</span><Segmented value={split} onChange={setSplit} options={[...SPLITS]} />
            <button className="btn-primary" disabled={r.busy || market.trim().length < 3 || !reps.trim()}>{r.busy ? <Spinner /> : <Map className="h-4 w-4" />}Plan territories</button></div>
        </form>
      </Card>
      <Outcome r={r} title="The territories could not be planned" idle={<EmptyState title="Describe the market and name your reps">SMARTe counts the companies. This uses no Enrich credits.</EmptyState>}>
        {(d) => {
          const labels = [...new Set(d.plan.flatMap((p) => p.segments.map((s) => s.label)))]
          const color = (l: string) => COLORS[labels.indexOf(l) % COLORS.length]
          const max = Math.max(...d.plan.map((p) => p.accounts))
          return (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <Stat label="Companies in this market" value={fmtNum(d.total)} />
                <Stat label="Fair share per rep" value={fmtNum(d.fair_share)} accent="violet" />
                <Stat label="Balance" value={`${d.balance}%`} accent="coral" hint="Smallest territory as a share of the largest" />
              </div>
              <Warnings items={d.warnings} />
              <Card>
                <div className="mb-4 flex items-center justify-between"><h2 className="font-medium">Territories</h2>
                  <button className="btn-ghost" onClick={() => download('territories.csv', toCsv([['Rep', 'Segment', 'Companies'], ...d.plan.flatMap((p) => p.segments.map((s) => [p.rep, name(s), s.count]))]))}><Download className="h-4 w-4" />CSV</button></div>
                <ul className="space-y-5">
                  {d.plan.map((p) => (
                    <li key={p.rep}>
                      <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{p.rep}</span><span className="tabular-nums text-fg-dim">{fmtNum(p.accounts)} companies</span></div>
                      <div className="flex h-4 gap-0.5" style={{ width: `${(100 * p.accounts) / max}%` }}>{p.segments.map((s) => <div key={name(s)} title={`${name(s)}: ${fmtNum(s.count)}`} className="rounded-sm" style={{ flex: s.count, background: color(s.label) }} />)}</div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-dim">{p.segments.map((s) => <span key={name(s)} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: color(s.label) }} />{name(s)} · {fmtNum(s.count)}</span>)}</div>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )
        }}
      </Outcome>
    </>
  )
}
