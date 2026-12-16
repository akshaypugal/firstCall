import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, Check, ExternalLink, RefreshCw } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../api/client'
import type { AlertList } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Warnings } from '../components/studio'
import { useToast } from '../components/toast'
import { Card, EmptyState, ErrorState, PageHeader, PriorityBadge, Segmented, Skeleton, Spinner, Tag } from '../components/ui'
import { useHandoff } from '../components/voice'
import { useResource } from '../hooks/useApi'
import { timeAgo } from '../lib/format'

export default function Alerts() {
  const list = useResource<AlertList>((s) => api.get('/api/alerts', s), [])
  const [show, setShow] = useState<'new' | 'all'>('new')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const toast = useToast()

  const scan = async () => {
    setBusy(true); setError(null); setWarnings([])
    try {
      const r = await api.post<{ checked: number; new: number; warnings: string[] }>('/api/alerts/scan', {})
      setWarnings(r.warnings)
      toast.push({ kind: 'ok', title: r.new ? `${r.new} new alert${r.new > 1 ? 's' : ''}` : 'No new alerts', message: `${r.checked} pipeline companies checked.` })
      list.reload()
    } catch (e) { setError(e as ApiError) } finally { setBusy(false) }
  }
  const read = async (id?: string) => {
    try { await api.post('/api/alerts/read', id ? { id } : {}); list.reload() } catch (e) { setError(e as ApiError) }
  }
  useHandoff<{ run?: boolean }>(() => void scan())
  const rows = (list.data?.alerts ?? []).filter((a) => show === 'all' || !a.read)

  return (
    <>
      <PageHeader title="Signal alerts" subtitle="Target: checks SMARTe Signals for fresh news on every company in your pipeline and puts the hottest first. Heat comes from the type and age of the news."
        actions={<button className="btn-primary" onClick={() => void scan()} disabled={busy}>{busy ? <Spinner /> : <RefreshCw className="h-4 w-4" />}Check pipeline now</button>} />
      <DemoNotice />
      {error && <div className="mb-5"><ErrorState error={error} title="The pipeline could not be checked" /></div>}
      <div className="mb-5"><Warnings items={warnings} /></div>
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {list.data && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Segmented value={show} onChange={setShow} options={[{ value: 'new', label: `New (${list.data.unread})` }, { value: 'all', label: 'All' }]} />
            <span className="text-sm text-fg-mute">{list.data.watched} pipeline {list.data.watched === 1 ? 'company' : 'companies'} watched</span>
            {list.data.unread > 0 && <button className="btn-ghost ml-auto" onClick={() => void read()}><Check className="h-4 w-4" />Mark all as read</button>}
          </div>
          {rows.length === 0 && <EmptyState title={show === 'new' ? 'No new alerts' : 'No alerts yet'} action={list.data.watched === 0 ? <Link className="btn-cyan" to="/discover">Find companies</Link> : undefined}>{list.data.watched ? 'Check the pipeline to look for news from the last 45 days.' : 'Alerts watch the companies in your pipeline. Analyse a company to add it.'}</EmptyState>}
          <ul className="space-y-3">
            {rows.map((a) => (
              <li key={a.id}>
                <Card className={clsx('flex flex-wrap items-start gap-4 p-4', a.read && 'opacity-60')}>
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-coral/10 text-center text-coral-soft" title="Heat, 0 to 100"><span className="text-lg font-semibold tabular-nums">{a.heat}</span></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-fg-mute"><span className="text-sm font-medium text-fg">{a.company}</span><PriorityBadge value={a.priority} />{a.category && <Tag tone="cyan">{a.category}</Tag>}{timeAgo(a.found_at)}</div>
                    <div className="mt-1 text-sm">{a.title}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-fg-dim"><BellRing className="h-3.5 w-3.5 text-cyan" />{a.why}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {a.url && /^https?:\/\//.test(a.url) && <a className="btn-ghost px-3 py-1.5 text-xs" href={a.url} target="_blank" rel="noreferrer noopener"><ExternalLink className="h-3.5 w-3.5" />Source</a>}
                    <Link className="btn-cyan px-3 py-1.5 text-xs" to="/playbooks" state={{ handoff: { domain: a.domain } }}>Build playbook</Link>
                    {!a.read && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => void read(a.id)}>Mark as read</button>}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
