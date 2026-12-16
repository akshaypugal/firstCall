import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpenCheck, Copy, Zap } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../api/client'
import type { Playbook, PlaybookSummary } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { PipelinePicker, Warnings, useProduct, useRun } from '../components/studio'
import { useToast } from '../components/toast'
import { Card, EmptyState, ErrorState, PageHeader, PriorityBadge, Skeleton, Spinner, Tag } from '../components/ui'
import { VoiceInput, useHandoff } from '../components/voice'
import { useResource } from '../hooks/useApi'
import { copyText, timeAgo } from '../lib/format'

function View({ first }: { first: Playbook }) {
  const [p, setP] = useState(first)
  const toast = useToast()
  const done = p.tasks.filter((t) => t.done).length
  const tick = async (id: number, value: boolean) => {
    const before = p
    setP({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, done: value } : t)) })
    try { setP((await api.patch<{ playbook: Playbook }>(`/api/playbooks/${p.id}/tasks/${id}`, { done: value })).playbook) }
    catch (e) { setP(before); toast.push({ kind: 'error', title: 'Not saved', message: (e as ApiError).message }) }
  }
  const copy = async (text: string) => { const ok = await copyText(text); toast.push(ok ? { kind: 'ok', title: 'Message copied' } : { kind: 'error', title: 'Could not copy', message: 'Select the text and copy it by hand.' }) }
  return (
    <>
      <Link to="/playbooks" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-dim hover:text-fg"><ArrowLeft className="h-4 w-4" />All playbooks</Link>
      <PageHeader title={p.name} subtitle={p.goal} actions={<Link className="btn-ghost" to={`/buyers/${p.analysis_id}`}>Open buyer analysis</Link>} />
      <DemoNotice />
      <div className="space-y-5">
        <Warnings items={p.warnings} />
        <Card hi>
          <div className="flex items-start gap-3"><Zap className="mt-0.5 h-5 w-5 shrink-0 text-coral" /><div><div className="text-sm">{p.hypothesis}</div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-fg-mute">{p.trigger ? <><Tag tone="coral">Trigger</Tag>{p.trigger.title} · {timeAgo(p.trigger.found_at)}</> : <Tag>No recent signal</Tag>}<Tag tone={p.source === 'ai' ? 'violet' : 'dim'}>{p.source === 'ai' ? 'Messages by the evaluator' : 'Template messages'}</Tag></div></div></div>
        </Card>
        <section>
          <h2 className="mb-3 font-medium">One message per person</h2>
          {p.personas.length === 0 ? <EmptyState title="No buying group">SMARTe returned no job titles for this company.</EmptyState> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {p.personas.map((x) => (
                <Card key={x.ref} className="flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2"><div className="font-medium">{x.title ?? 'Title not provided'}</div><PriorityBadge value={x.priority} /></div>
                  <div className="text-xs text-fg-mute">{[x.level, x.function].filter(Boolean).join(' · ')}</div>
                  <div className="label mt-3">Cares about</div><p className="text-sm text-fg-dim">{x.cares_about}</p>
                  <div className="label mt-3">Say</div><p className="text-sm">{x.message}</p>
                  <div className="label mt-3">Ask</div><p className="mb-3 text-sm text-fg-dim">{x.question}</p>
                  <button className="btn-ghost mt-auto px-3 py-1.5 text-xs" onClick={() => void copy(`${x.message}\n\n${x.question}`)}><Copy className="h-3.5 w-3.5" />Copy</button>
                </Card>
              ))}
            </div>
          )}
        </section>
        <Card>
          <div className="mb-4 flex items-center justify-between"><h2 className="font-medium">21-day plan</h2><span className="text-sm text-fg-dim">{done} of {p.tasks.length} done</span></div>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-cyan to-ok transition-all" style={{ width: `${(100 * done) / p.tasks.length}%` }} /></div>
          <ul className="space-y-1.5">
            {p.tasks.map((t) => (
              <li key={t.id}><label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-white/[.03]">
                <input type="checkbox" className="h-4 w-4 accent-coral" checked={t.done} onChange={(e) => void tick(t.id, e.target.checked)} />
                <span className="w-14 shrink-0 text-xs text-fg-mute">Day {t.day}</span><span className="w-20 shrink-0"><Tag tone="cyan">{t.owner}</Tag></span>
                <span className={clsx('flex-1', t.done && 'text-fg-mute line-through')}>{t.text}</span><span className="hidden text-xs text-fg-mute sm:inline">{t.channel}</span>
              </label></li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-fg-mute">This is a checklist for your team. The app sends nothing.</p>
        </Card>
      </div>
    </>
  )
}

function Builder() {
  const list = useResource<{ playbooks: PlaybookSummary[] }>((s) => api.get('/api/playbooks', s), [])
  const [picked, setPicked] = useState<string[]>([])
  const [product, setProduct] = useProduct()
  const r = useRun<{ playbook: Playbook }>()
  const nav = useNavigate()
  const build = async (domain: string) => { const out = await r.run(() => api.post<{ playbook: Playbook }>('/api/playbooks', { domain, product })); if (out) nav(`/playbooks/${out.playbook.id}`) }
  useHandoff<{ domain?: string }>((h) => { if (h.domain) { setPicked([h.domain]); void build(h.domain) } })
  return (
    <>
      <PageHeader title="Account playbooks" subtitle="Execute: pick an analysed company. The strongest signal chooses the play, each buyer gets a message of their own, and your team gets a 21-day checklist." />
      <DemoNotice />
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Card hi>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void build(picked[0]) }}>
            <div><span className="label">Company</span><PipelinePicker single analysedOnly max={1} picked={picked} onChange={setPicked} /></div>
            <div><label htmlFor="pp" className="label">What you sell</label><VoiceInput id="pp" className="input" maxLength={200} placeholder="one line" value={product} onChange={(e) => setProduct(e.target.value)} /></div>
            <button className="btn-primary" disabled={r.busy || !picked.length}>{r.busy ? <Spinner /> : <BookOpenCheck className="h-4 w-4" />}Build playbook</button>
            {r.error && <ErrorState error={r.error} title="The playbook could not be built" />}
          </form>
        </Card>
        <Card>
          <h2 className="mb-3 font-medium">Your playbooks</h2>
          {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
          {list.loading && <Skeleton className="h-24" />}
          {list.data?.playbooks.length === 0 && <p className="muted">None yet.</p>}
          <ul className="space-y-2">{list.data?.playbooks.map((p) => <li key={p.id}><Link to={`/playbooks/${p.id}`} className="block rounded-xl border border-white/[.05] p-3 hover:border-cyan/30 hover:bg-white/[.02]"><div className="font-medium">{p.name}</div><div className="text-xs text-fg-mute">{p.done} of {p.tasks} tasks done · {timeAgo(p.created_at)}</div></Link></li>)}</ul>
        </Card>
      </div>
    </>
  )
}

export default function Playbooks() {
  const { id } = useParams()
  const r = useResource<{ playbook: Playbook }>((s) => api.get(`/api/playbooks/${encodeURIComponent(id ?? '')}`, s), [id], !!id)
  if (!id) return <Builder />
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />
  if (!r.data || r.data.playbook.id !== id) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-64" /></div>
  return <View key={id} first={r.data.playbook} />
}
