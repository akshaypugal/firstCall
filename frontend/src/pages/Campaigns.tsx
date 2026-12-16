import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, Copy, Download, Mail, Megaphone, MessageSquare, Phone, Plus } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { Campaign, CampaignItem, CampaignSummary, Job, PipelineCard } from '../api/types'
import { StepList } from '../components/analysis'
import { DemoNotice } from '../components/DemoNotice'
import { useToast } from '../components/toast'
import { Card, EmptyState, ErrorState, Notice, PageHeader, PriorityBadge, Segmented, Skeleton, Spinner, Tag } from '../components/ui'
import { useResource } from '../hooks/useApi'
import { copyText, stageLabel, timeAgo } from '../lib/format'
import { VoiceInput } from '../components/voice'

const CH = { email: Mail, linkedin: MessageSquare, call: Phone }

function Step({ s, n }: { s: NonNullable<CampaignItem['steps']>[number]; n: number }) {
  const [copied, setCopied] = useState(false)
  const toast = useToast()
  const Icon = CH[s.channel]
  const copy = async () => {
    if (await copyText(s.subject ? `Subject: ${s.subject}\n\n${s.body}` : s.body)) { setCopied(true); setTimeout(() => setCopied(false), 1500) }
    else toast.push({ kind: 'error', title: 'Could not copy', message: 'Select the text and copy it by hand.' })
  }
  return (
    <li className="rounded-xl border border-white/[.06] p-3">
      <div className="mb-1 flex items-center gap-2 text-xs text-fg-mute"><Icon className="h-3.5 w-3.5 text-cyan" />Step {n} · day {s.day} · {s.channel}
        <button onClick={() => void copy()} className="ml-auto inline-flex items-center gap-1 hover:text-fg" aria-label={`Copy step ${n}`}>{copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}</button></div>
      {s.subject && <div className="text-sm font-medium">{s.subject}</div>}
      <p className="whitespace-pre-line text-sm text-fg-dim">{s.body}</p>
    </li>
  )
}

function CampaignView({ c }: { c: Campaign }) {
  const planned = c.items.filter((i) => !i.skipped)
  return (
    <>
      <PageHeader title={c.name} subtitle={<>{planned.length} compan{planned.length === 1 ? 'y' : 'ies'} · {c.touches} touch{c.touches > 1 ? 'es' : ''} · {c.tone} · built {timeAgo(c.created_at)} by {c.created_by}</>}
        actions={<><Link to="/campaigns" className="btn-ghost"><Plus className="h-4 w-4" />New campaign</Link>
          <a className="btn-primary" href={`/api/campaigns/${c.id}/export`} download><Download className="h-4 w-4" />Export CSV for CRM</a></>} />
      <DemoNotice />
      <div className="mb-5 space-y-2">
        <Notice tone="info">The export has company, job title and draft columns only (no names, emails or phones), ready to import into a CRM or sequencing tool where your team adds the contact. Nothing is sent from this app.</Notice>
        {c.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {c.items.map((it, i) => (
          <motion.div key={it.domain} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Card className="h-full">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div><div className="font-medium">{it.company}</div><div className="text-xs text-fg-mute">{it.domain}</div></div>
                {it.analysis_id && <Link to={`/buyers/${it.analysis_id}`} className="text-xs text-cyan hover:underline">Open analysis</Link>}
              </div>
              {it.skipped ? <p className="text-sm text-warn">{it.skipped}</p> : (<>
                <div className="mb-3 rounded-xl border border-violet/25 bg-violet/[.05] p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-fg-mute">Target</span><span className="font-medium">{it.target?.title}</span><PriorityBadge value={it.target?.priority} /></div>
                  <div className="mt-1 text-xs text-fg-mute">{it.target?.method}</div>
                  {it.signals && it.signals.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{it.signals.map((s) => <Tag key={s.ref} tone="cyan">{s.ref} · {s.title.slice(0, 60)}</Tag>)}</div>}
                </div>
                <ol className="space-y-2">{it.steps?.map((s, n) => <Step key={n} s={s} n={n + 1} />)}</ol>
                <p className="mt-2 text-[11px] text-fg-mute">{it.ai_used ? (c.data_source === 'demo' ? 'Demo stand-in sequence (not AI).' : 'AI-written sequence.') : `Template sequence${it.note ? `: ${it.note}` : '.'}`}</p>
              </>)}
            </Card>
          </motion.div>
        ))}
      </div>
    </>
  )
}

function Builder() {
  const pipe = useResource<{ cards: PipelineCard[] }>((s) => api.get('/api/pipeline', s), [])
  const list = useResource<{ campaigns: CampaignSummary[] }>((s) => api.get('/api/campaigns', s), [])
  const [picked, setPicked] = useState<string[]>([])
  const [name, setName] = useState('')
  const [tone, setTone] = useState<'friendly' | 'direct' | 'formal'>('friendly')
  const [touches, setTouches] = useState<'1' | '2' | '3'>('3')
  const [product, setProduct] = useState(() => localStorage.getItem('mf.product') ?? '')
  const [job, setJob] = useState<Job | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const timer = useRef<number>()
  const nav = useNavigate()
  const toast = useToast()
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const cards = (pipe.data?.cards ?? []).filter((c) => c.analysis_id)
  const toggle = (d: string) => setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : p.length >= 10 ? p : [...p, d]))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null)
    localStorage.setItem('mf.product', product)
    try {
      const r = await api.post<{ job_id: string }>('/api/campaigns', { name, domains: picked, tone, touches: Number(touches), product: product || undefined })
      const poll = async () => {
        const j = await api.get<Job & { result_id: string | null }>(`/api/jobs/${r.job_id}`)
        setJob(j)
        if (j.status === 'running') { timer.current = window.setTimeout(() => void poll(), 800); return }
        if (j.status === 'done' && j.result_id) { toast.push({ kind: 'ok', title: `Campaign ready: ${name}` }); nav(`/campaigns/${j.result_id}`) }
        else toast.push({ kind: 'error', title: 'Campaign failed', message: j.error ?? undefined })
      }
      await poll()
    } catch (err) { setError(err as ApiError) }
  }
  const running = job?.status === 'running'

  return (
    <>
      <PageHeader title="Campaigns" subtitle="Execute: turn analysed pipeline companies into an outreach plan. Each company gets its top buyer, the signals linked to them and a 1 to 3 step sequence, exported as a CSV for your CRM. Nothing is sent." />
      <DemoNotice />
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Card hi>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <span className="label">Companies (analysed pipeline companies, up to 10)</span>
              {pipe.loading && <Skeleton className="h-24" />}
              {pipe.error && <ErrorState error={pipe.error} onRetry={pipe.reload} />}
              {pipe.data && cards.length === 0 && <EmptyState title="No analysed companies yet">Analyse a company in Buyer Discovery; it joins the pipeline and appears here.</EmptyState>}
              <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {cards.map((c) => (
                  <li key={c.domain}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[.06] px-3 py-2 hover:bg-white/[.03]">
                      <input type="checkbox" className="h-4 w-4 accent-coral" checked={picked.includes(c.domain)} disabled={!picked.includes(c.domain) && picked.length >= 10} onChange={() => toggle(c.domain)} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm">{c.company_name || c.domain}</span><span className="text-xs text-fg-mute">{c.domain} · {stageLabel(c.stage)}</span></span>
                      <PriorityBadge value={c.priority} />
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="cname" className="label">Campaign name</label><VoiceInput id="cname" className="input" maxLength={120} required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Q1 fintech expansion" /></div>
              <div><label htmlFor="cprod" className="label">What you sell</label><VoiceInput id="cprod" className="input" maxLength={300} value={product} onChange={(e) => setProduct(e.target.value)} placeholder="one line" /></div>
              <div><span className="label">Tone</span><Segmented value={tone} onChange={setTone} options={[{ value: 'friendly', label: 'Friendly' }, { value: 'direct', label: 'Direct' }, { value: 'formal', label: 'Formal' }]} /></div>
              <div><span className="label">Touches</span><Segmented value={touches} onChange={setTouches} options={[{ value: '1', label: '1 · email' }, { value: '2', label: '2 · +LinkedIn' }, { value: '3', label: '3 · +follow-up' }]} /></div>
            </div>
            <button className="btn-primary" disabled={running || !picked.length || !name.trim()}>{running ? <Spinner /> : <Megaphone className="h-4 w-4" />}{running ? 'Building…' : `Build campaign (${picked.length})`}</button>
            {error && <ErrorState error={error} title="The campaign could not be started" />}
            {job && <div className="rounded-xl border border-white/[.06] p-3"><StepList steps={job.steps} />{job.status === 'failed' && <p className="mt-2 text-sm text-bad">{job.error}</p>}</div>}
          </form>
        </Card>
        <Card>
          <h2 className="mb-3 font-medium">Past campaigns</h2>
          {list.loading && <Skeleton className="h-24" />}
          {list.data && list.data.campaigns.length === 0 && <p className="text-sm text-fg-mute">None yet.</p>}
          <ul className="space-y-2">{list.data?.campaigns.map((c) => (
            <li key={c.id}><Link to={`/campaigns/${c.id}`} className="block rounded-xl border border-white/[.05] p-3 hover:border-cyan/30 hover:bg-white/[.02]">
              <div className="font-medium">{c.name}</div><div className="text-xs text-fg-mute">{c.accounts} companies · {c.touches} touches · {c.tone} · {timeAgo(c.created_at)}</div></Link></li>
          ))}</ul>
        </Card>
      </div>
    </>
  )
}

export default function Campaigns() {
  const { id } = useParams()
  const r = useResource<{ campaign: Campaign }>((s) => api.get(`/api/campaigns/${encodeURIComponent(id ?? '')}`, s), [id], !!id)
  if (!id) return <Builder />
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />
  if (!r.data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-64" /></div>
  return <CampaignView c={r.data.campaign} />
}
