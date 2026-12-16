import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CopyPlus, Trophy } from 'lucide-react'
import { api } from '../api/client'
import type { WinLossResult, WinLossRow } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Outcome, Warnings, useRun } from '../components/studio'
import { Card, EmptyState, PageHeader, Spinner, Stat } from '../components/ui'
import { VoiceArea } from '../components/voice'

function Rows({ title, rows, good }: { title: string; rows: WinLossRow[]; good: boolean }) {
  return (
    <Card>
      <h2 className="mb-3 font-medium">{title}</h2>
      {rows.length === 0 && <p className="muted">No trait stands out.</p>}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={`${r.kind}-${r.value}`} className="text-sm">
            <div className="flex justify-between gap-3"><span><span className="text-fg-mute">{r.kind} </span>{r.value}</span><span className={good ? 'text-ok' : 'text-bad'}>{r.win_rate}% won</span></div>
            <div className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-full"><div className="bg-ok" style={{ flex: r.won }} /><div className="bg-bad/70" style={{ flex: r.lost }} /></div>
            <div className="mt-1 text-xs text-fg-mute">{r.won} won, {r.lost} lost · {Math.abs(r.lift)} points {good ? 'above' : 'below'} your average</div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function WinLoss() {
  const [won, setWon] = useState('')
  const [lost, setLost] = useState('')
  const r = useRun<WinLossResult>()
  const nav = useNavigate()
  return (
    <>
      <PageHeader title="Win/loss patterns" subtitle="Measure: list deals you won and lost. SMARTe adds industry, size, country, funding and technology, and you see which traits go with winning." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void r.run(() => api.post<WinLossResult>('/api/measure/win-loss', { won, lost })) }}>
          <div className="grid gap-4 md:grid-cols-2">
            <div><label htmlFor="w" className="label">Won: company websites (up to 10)</label><VoiceArea id="w" spoken="domains" rows={4} maxLength={2000} className="input resize-none" placeholder="e.g. ibm.com, siemens.com" value={won} onChange={(e) => setWon(e.target.value)} /></div>
            <div><label htmlFor="l" className="label">Lost: company websites (up to 10)</label><VoiceArea id="l" spoken="domains" rows={4} maxLength={2000} className="input resize-none" placeholder="e.g. sap.com, oracle.com" value={lost} onChange={(e) => setLost(e.target.value)} /></div>
          </div>
          <button className="btn-primary" disabled={r.busy || !won.trim() || !lost.trim()}>{r.busy ? <Spinner /> : <Trophy className="h-4 w-4" />}Compare deals</button>
        </form>
      </Card>
      <Outcome r={r} title="The deals could not be compared" idle={<EmptyState title="Why do you win?">Add at least two of each for a useful comparison. Each company uses SMARTe Enrich twice.</EmptyState>}>
        {(d) => (
          <div className="space-y-5">
            <Warnings items={d.warnings} />
            <div className="grid grid-cols-3 gap-4"><Stat label="Won" value={d.won} /><Stat label="Lost" value={d.lost} accent="coral" /><Stat label="Win rate" value={`${d.base_rate}%`} accent="violet" hint="Of the deals you entered" /></div>
            <div className="grid gap-5 lg:grid-cols-2"><Rows title="Goes with winning" rows={d.helps} good /><Rows title="Goes with losing" rows={d.hurts} good={false} /></div>
            <Card className="flex flex-wrap items-center justify-between gap-3"><div><div className="font-medium">Find more companies like the ones you win</div><p className="muted">Uses your {d.won} won {d.won === 1 ? 'deal' : 'deals'} as the pattern.</p></div><button className="btn-primary" onClick={() => nav('/lookalikes', { state: { handoff: { domains: d.winners } } })}><CopyPlus className="h-4 w-4" />Find lookalikes</button></Card>
          </div>
        )}
      </Outcome>
    </>
  )
}
