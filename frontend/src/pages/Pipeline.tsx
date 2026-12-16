import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ExternalLink, GripVertical, Plus, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../api/client'
import { STAGES, type PipelineCard, type Priority, type Stage } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { useToast } from '../components/toast'
import { Card, EmptyState, ErrorState, PageHeader, PriorityBadge, Skeleton } from '../components/ui'
import { useResource } from '../hooks/useApi'
import { cleanDomain, stageLabel, timeAgo } from '../lib/format'
import { VoiceArea, VoiceInput } from '../components/voice'

const STAGE_TONE: Record<Stage, string> = { discovered: 'from-fg-mute/40', review: 'from-cyan/50', qualified: 'from-violet/60', priority_buyer: 'from-coral/60', ready_for_sales: 'from-ok/60' }

function CardView({ c, onChange, onRemove }: { c: PipelineCard; onChange: (patch: Partial<PipelineCard>) => void; onRemove: () => void }) {
  const [notes, setNotes] = useState(c.notes)
  return (
    <motion.li layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
      draggable onDragStart={(e) => (e as unknown as React.DragEvent).dataTransfer.setData('text/plain', c.domain)}
      className="glass cursor-grab p-3 active:cursor-grabbing">
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-fg-mute" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{c.company_name || c.domain}</div>
          <div className="truncate text-xs text-fg-mute">{c.domain} · updated {timeAgo(c.updated_at)} by {c.updated_by}</div>
        </div>
        <PriorityBadge value={c.priority} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="sr-only" htmlFor={`st-${c.domain}`}>Stage</label>
        <select id={`st-${c.domain}`} className="input py-1 text-xs" value={c.stage} onChange={(e) => onChange({ stage: e.target.value as Stage })}>{STAGES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}</select>
        <label className="sr-only" htmlFor={`pr-${c.domain}`}>Priority</label>
        <select id={`pr-${c.domain}`} className="input py-1 text-xs" value={c.priority} onChange={(e) => onChange({ priority: e.target.value as Priority })}>{(['high', 'medium', 'low'] as const).map((p) => <option key={p} value={p}>{p}</option>)}</select>
      </div>
      <label className="sr-only" htmlFor={`n-${c.domain}`}>Notes</label>
      <VoiceArea id={`n-${c.domain}`} rows={2} maxLength={2000} placeholder="Notes (saved when you click away)" className="input mt-2 resize-none py-1.5 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== c.notes && onChange({ notes })} />
      <div className="mt-2 flex items-center justify-between">
        {c.analysis_id ? <Link to={`/buyers/${c.analysis_id}`} className="inline-flex items-center gap-1 text-xs text-cyan hover:underline"><ExternalLink className="h-3 w-3" />Latest analysis</Link> : <span className="text-xs text-fg-mute">Not analysed yet</span>}
        <button onClick={onRemove} aria-label={`Remove ${c.domain}`} className="text-fg-mute hover:text-bad"><Trash2 className="h-4 w-4" /></button>
      </div>
    </motion.li>
  )
}

export default function Pipeline() {
  const r = useResource<{ stages: Stage[]; cards: PipelineCard[] }>((s) => api.get('/api/pipeline', s), [])
  const [cards, setCards] = useState<PipelineCard[] | null>(null)
  const [over, setOver] = useState<Stage | null>(null)
  const [domain, setDomain] = useState('')
  const toast = useToast()
  const list = cards ?? r.data?.cards ?? []

  const update = async (d: string, patch: Partial<PipelineCard>) => {
    const before = list
    setCards(list.map((c) => (c.domain === d ? { ...c, ...patch } : c)))
    try {
      const res = await api.patch<{ card: PipelineCard }>(`/api/pipeline/${encodeURIComponent(d)}`, patch)
      setCards((cur) => (cur ?? before).map((c) => (c.domain === d ? res.card : c)))
    } catch (e) { setCards(before); toast.push({ kind: 'error', title: 'Change not saved', message: (e as ApiError).message }) }
  }
  const remove = async (d: string) => {
    const before = list
    setCards(list.filter((c) => c.domain !== d))
    try { await api.del(`/api/pipeline/${encodeURIComponent(d)}`); toast.push({ kind: 'info', title: `${d} removed from the pipeline` }) }
    catch (e) { setCards(before); toast.push({ kind: 'error', title: 'Not removed', message: (e as ApiError).message }) }
  }
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const d = cleanDomain(domain)
    if (!d) { toast.push({ kind: 'error', title: 'Enter a company domain such as ibm.com' }); return }
    try { const res = await api.post<{ card: PipelineCard }>('/api/pipeline', { domain: d }); setCards([res.card, ...list.filter((c) => c.domain !== d)]); setDomain('') }
    catch (err) { toast.push({ kind: 'error', title: 'Not added', message: (err as ApiError).message }) }
  }

  return (
    <>
      <PageHeader title="Opportunity pipeline" subtitle="Companies move here when they are analysed. Stage, priority and notes are saved on the server and shared by everyone using this workspace."
        actions={<form onSubmit={add} className="flex gap-2"><label htmlFor="add" className="sr-only">Add company domain</label><VoiceInput id="add" spoken="domain" className="input" placeholder="Add by domain" value={domain} onChange={(e) => setDomain(e.target.value)} /><button className="btn-ghost"><Plus className="h-4 w-4" />Add</button></form>} />
      <DemoNotice />
      {r.error && <ErrorState error={r.error} onRetry={r.reload} />}
      {r.loading && !r.data && <div className="grid gap-4 md:grid-cols-5">{STAGES.map((s) => <Skeleton key={s} className="h-72" />)}</div>}
      {r.data && list.length === 0 && <EmptyState title="The pipeline is empty">Analyse a company and it appears here in "Discovered", or add one by domain.</EmptyState>}
      {r.data && list.length > 0 && (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {STAGES.map((s) => {
            const col = list.filter((c) => c.stage === s)
            return (
              <section key={s} aria-label={stageLabel(s)} onDragOver={(e) => { e.preventDefault(); setOver(s) }} onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); const d = e.dataTransfer.getData('text/plain'); const c = list.find((x) => x.domain === d); if (c && c.stage !== s) void update(d, { stage: s }) }}
                className={clsx('min-h-[320px] w-[290px] shrink-0 rounded-2xl border p-3 transition 2xl:w-auto 2xl:flex-1', over === s ? 'border-cyan/50 bg-cyan/[.04]' : 'border-white/[.06] bg-ink-900/40')}>
                <div className={clsx('mb-3 rounded-lg bg-gradient-to-r to-transparent px-3 py-2 text-sm font-medium', STAGE_TONE[s])}>{stageLabel(s)} <span className="ml-1 text-fg-mute">{col.length}</span></div>
                <ul className="space-y-3"><AnimatePresence>{col.map((c) => <CardView key={c.domain} c={c} onChange={(p) => void update(c.domain, p)} onRemove={() => void remove(c.domain)} />)}</AnimatePresence></ul>
              </section>
            )
          })}
        </div>
      )}
      {r.data && <Card className="mt-5 p-4 text-xs text-fg-mute">Drag a card to another column, or change its stage from the menu on the card. The pipeline records company domains, stages, priorities and your notes only: never contact details.</Card>}
    </>
  )
}
