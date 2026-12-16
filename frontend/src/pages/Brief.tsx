import { useEffect, useState } from 'react'
import { Copy, FileText, Square, Volume2 } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { BriefResult } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Outcome, Warnings, useProduct, useRun } from '../components/studio'
import { useToast } from '../components/toast'
import { Card, EmptyState, PageHeader, Segmented, Spinner, Tag } from '../components/ui'
import { VoiceInput, speak, stopSpeaking, useHandoff } from '../components/voice'
import { cleanDomain, copyText, timeAgo } from '../lib/format'

const List = ({ title, items }: { title: string; items: string[] }) => items.length ? <Card><h2 className="mb-2 font-medium">{title}</h2><ul className="list-disc space-y-1.5 pl-4 text-sm text-fg-dim">{items.map((x) => <li key={x}>{x}</li>)}</ul></Card> : null

export default function Brief() {
  const [domain, setDomain] = useState('')
  const [product, setProduct] = useProduct()
  const [tone, setTone] = useState<'friendly' | 'direct' | 'formal'>('friendly')
  const [talking, setTalking] = useState(false)
  const r = useRun<BriefResult>()
  const toast = useToast()
  const run = (value: string) => {
    stopSpeaking(); setTalking(false)
    return r.run(async () => {
      const website = cleanDomain(value)
      if (!website) throw new ApiError(422, 'bad_domain', 'Enter a company website such as ibm.com.')
      return api.post<BriefResult>('/api/brief', { account: { website }, seller: { product }, tone })
    })
  }
  useHandoff<{ domain?: string }>((h) => { if (h.domain) { setDomain(h.domain); void run(h.domain) } })
  useEffect(() => stopSpeaking, [])

  const listen = (d: BriefResult) => {
    if (talking) { stopSpeaking(); setTalking(false); return }
    const b = d.brief
    const ok = speak([`Brief for ${d.company.name ?? domain}.`, b.summary, `Why now. ${b.whyNow}`, 'Talking points.', ...b.talkingPoints, 'Questions to ask.', ...b.discoveryQuestions].join(' '), () => setTalking(false))
    setTalking(ok)
    if (!ok) toast.push({ kind: 'error', title: 'This browser cannot read text aloud' })
  }
  const copy = async (d: BriefResult) => {
    const ok = await copyText(`Subject: ${d.brief.firstTouch.subject}\n\n${d.brief.firstTouch.body}`)
    toast.push(ok ? { kind: 'ok', title: 'Message copied' } : { kind: 'error', title: 'Could not copy', message: 'Select the text and copy it by hand.' })
  }

  return (
    <>
      <PageHeader title="Pre-call brief" subtitle="Engage: one page to read, or listen to, before a first conversation. Company facts, signals and job titles come from SMARTe." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(domain) }}>
          <div className="grid gap-4 md:grid-cols-2">
            <div><label htmlFor="bd" className="label">Company website</label><VoiceInput id="bd" spoken="domain" className="input" maxLength={120} placeholder="e.g. ibm.com" value={domain} onChange={(e) => setDomain(e.target.value)} /></div>
            <div><label htmlFor="bp" className="label">What you sell</label><VoiceInput id="bp" className="input" maxLength={300} placeholder="one line" value={product} onChange={(e) => setProduct(e.target.value)} /></div>
          </div>
          <div className="flex flex-wrap items-center gap-3"><Segmented value={tone} onChange={setTone} options={[{ value: 'friendly', label: 'Friendly' }, { value: 'direct', label: 'Direct' }, { value: 'formal', label: 'Formal' }]} />
            <button className="btn-primary" disabled={r.busy || !domain.trim()}>{r.busy ? <Spinner /> : <FileText className="h-4 w-4" />}Prepare brief</button></div>
        </form>
      </Card>
      <Outcome r={r} title="The brief could not be prepared" idle={<EmptyState title="Who are you about to speak to?">Enter or say the company's website.</EmptyState>}>
        {(d) => (
          <div className="space-y-5">
            <Warnings items={d.warnings} />
            <Card hi>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-xl font-semibold">{d.company.name ?? domain}</h2>
                  <div className="mt-2 flex flex-wrap gap-2">{[d.company.industry, d.company.employee_range && `${d.company.employee_range} staff`, d.company.revenue_range, d.company.country, d.company.last_funding_round].filter(Boolean).map((x) => <Tag key={x}>{x}</Tag>)}<Tag tone={d.brief_source === 'ai' ? 'violet' : 'dim'}>{d.brief_source === 'ai' ? 'Written by AI' : 'Template'}</Tag></div></div>
                <button className="btn-cyan" onClick={() => listen(d)}>{talking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}{talking ? 'Stop' : 'Listen'}</button>
              </div>
              <p className="mt-4 text-sm text-fg-dim">{d.brief.summary}</p>
              <div className="mt-4 rounded-xl border border-coral/20 bg-coral/5 p-3 text-sm"><span className="font-medium text-coral-soft">Why now: </span>{d.brief.whyNow}</div>
            </Card>
            <div className="grid gap-5 lg:grid-cols-2">
              <List title="Talking points" items={d.brief.talkingPoints} />
              <List title="Questions to ask" items={d.brief.discoveryQuestions} />
              {d.brief.objections.length > 0 && <Card><h2 className="mb-2 font-medium">If they object</h2><dl className="space-y-3 text-sm">{d.brief.objections.map((o) => <div key={o.objection}><dt>“{o.objection}”</dt><dd className="mt-1 text-fg-dim">{o.response}</dd></div>)}</dl></Card>}
              <Card><h2 className="mb-2 font-medium">Likely people in the decision</h2>{d.committee.length ? <div className="flex flex-wrap gap-2">{d.committee.map((c) => <Tag key={c.title} tone="cyan">{c.title}</Tag>)}</div> : <p className="muted">SMARTe returned no job titles.</p>}<p className="mt-3 text-xs text-fg-mute">The brief uses job titles only, never names or contact details.</p></Card>
              <Card><div className="mb-2 flex items-center justify-between"><h2 className="font-medium">First message</h2><button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => void copy(d)}><Copy className="h-3.5 w-3.5" />Copy</button></div><div className="text-sm font-medium">{d.brief.firstTouch.subject}</div><p className="mt-2 whitespace-pre-wrap text-sm text-fg-dim">{d.brief.firstTouch.body}</p></Card>
              <Card><h2 className="mb-2 font-medium">Recent signals</h2>{d.signals.length ? <ul className="space-y-2 text-sm">{d.signals.map((s, i) => <li key={i}><div>{s.title}</div><div className="text-xs text-fg-mute">{s.category} · {timeAgo(s.timestamp)}</div></li>)}</ul> : <p className="muted">No recent signals.</p>}</Card>
            </div>
            <p className="text-xs text-fg-mute">Sources: {d.sources.join(', ') || 'your input only'}.</p>
          </div>
        )}
      </Outcome>
    </>
  )
}
