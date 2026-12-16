import { useState } from 'react'
import { Download, Target } from 'lucide-react'
import { api } from '../api/client'
import type { Audience } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Outcome, PipelinePicker, Warnings, readMarket, useProduct, useRun } from '../components/studio'
import { Card, EmptyState, PageHeader, Segmented, Spinner, Tag } from '../components/ui'
import { VoiceArea, VoiceInput } from '../components/voice'
import { download } from '../lib/format'

export default function Audiences() {
  const [from, setFrom] = useState<'pipeline' | 'market'>('pipeline')
  const [picked, setPicked] = useState<string[]>([])
  const [market, setMarket] = useState('')
  const [product, setProduct] = useProduct()
  const r = useRun<Audience>()
  const run = () => r.run(async () => api.post<Audience>('/api/audiences', { product, ...(from === 'pipeline' ? { domains: picked } : { filters: await readMarket(market) }) }))

  return (
    <>
      <PageHeader title="Ad audiences" subtitle="Execute: turn target companies into a company list for LinkedIn matched audiences, with the job titles to aim at and three ads to start from." />
      <DemoNotice />
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_1.4fr]">
        <Card hi>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run() }}>
            <Segmented value={from} onChange={setFrom} options={[{ value: 'pipeline', label: 'From the pipeline' }, { value: 'market', label: 'From a description' }]} />
            {from === 'pipeline' ? <PipelinePicker max={25} picked={picked} onChange={setPicked} />
              : <div><label htmlFor="am" className="label">Who should see the ads?</label><VoiceArea id="am" rows={3} maxLength={600} className="input resize-none" placeholder="e.g. US fintech companies with 200 to 1,000 employees" value={market} onChange={(e) => setMarket(e.target.value)} /></div>}
            <div><label htmlFor="ap" className="label">What you sell</label><VoiceInput id="ap" className="input" maxLength={120} placeholder="one line" value={product} onChange={(e) => setProduct(e.target.value)} /></div>
            <button className="btn-primary" disabled={r.busy || (from === 'pipeline' ? !picked.length : market.trim().length < 3)}>{r.busy ? <Spinner /> : <Target className="h-4 w-4" />}Build audience</button>
          </form>
        </Card>
        <Outcome r={r} title="The audience could not be built" idle={<EmptyState title="Your audience appears here">Up to 25 companies at a time. The file holds company details only, never people.</EmptyState>}>
          {(d) => (
            <div className="space-y-5">
              <Warnings items={d.warnings} />
              <Card>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="font-medium">{d.companies.length} {d.companies.length === 1 ? 'company' : 'companies'}</h2><button className="btn-primary" onClick={() => download('linkedin-company-list.csv', d.csv)}><Download className="h-4 w-4" />Download for LinkedIn</button></div>
                <div className="flex flex-wrap gap-2">{d.companies.map((c) => <Tag key={c.companywebsite ?? c.companyname}>{c.companyname}</Tag>)}</div>
                <p className="mt-3 text-xs text-fg-mute">LinkedIn may need a much larger list before it can show ads. Check the minimum in Campaign Manager.</p>
              </Card>
              {d.titles.length > 0 && <Card><h2 className="mb-3 font-medium">Aim at these people</h2><div className="space-y-3 text-sm">
                <div><div className="label">Job titles</div><div className="flex flex-wrap gap-2">{d.titles.map((t) => <Tag key={t.label} tone="cyan">{t.label}</Tag>)}</div></div>
                <div><div className="label">Functions and seniority</div><div className="flex flex-wrap gap-2">{[...d.functions, ...d.levels].map((t) => <Tag key={t} tone="violet">{t}</Tag>)}</div></div></div></Card>}
              <Card><h2 className="mb-3 flex items-center gap-2 font-medium">Ad copy to start from <Tag tone={d.ads_source === 'ai' ? 'violet' : 'dim'}>{d.ads_source === 'ai' ? 'Written by AI' : 'Template'}</Tag></h2>
                <ul className="grid gap-3 sm:grid-cols-3">{d.ads.map((a) => <li key={a.headline} className="rounded-xl border border-white/[.06] p-3"><div className="text-sm font-medium">{a.headline}</div><p className="mt-1 text-sm text-fg-dim">{a.text}</p>{a.for && <div className="mt-2 text-xs text-fg-mute">For {a.for}</div>}</li>)}</ul></Card>
            </div>
          )}
        </Outcome>
      </div>
    </>
  )
}
