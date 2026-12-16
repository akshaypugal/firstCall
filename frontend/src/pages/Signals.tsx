import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BellPlus, CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Radar, Sparkles, X } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api, qs } from '../api/client'
import type { SignalEvent, SignalsResponse } from '../api/types'
import { useAnalysis } from '../components/analysis'
import { DemoNotice } from '../components/DemoNotice'
import { Card, EmptyState, ErrorState, Notice, PageHeader, Segmented, Skeleton, Spinner, Tag } from '../components/ui'
import { useResource } from '../hooks/useApi'
import { cleanDomain, daysAgo, fmtDate, fmtNum, parseStamp, timeAgo, today } from '../lib/format'
import { VoiceInput } from '../components/voice'

const RANGES = [{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '180', label: '180 days' }, { value: 'custom', label: 'Custom' }]
const PALETTE = ['#22d3ee', '#ff6b4a', '#8b5cf6', '#34d399', '#fbbf24', '#f472b6', '#60a5fa', '#a3e635']
const SIZE = 20

export default function Signals() {
  const [params, setParams] = useSearchParams()
  const domain = params.get('domain') ?? ''
  const [input, setInput] = useState(domain)
  const [range, setRange] = useState('90')
  const [from, setFrom] = useState(daysAgo(90))
  const [until, setUntil] = useState(today())
  const [page, setPage] = useState(1)
  const [cat, setCat] = useState<string | null>(null)
  const [open, setOpen] = useState<SignalEvent | null>(null)
  const [inputErr, setInputErr] = useState<string | null>(null)
  const { start, busy } = useAnalysis()

  useEffect(() => { setInput(domain); setPage(1); setCat(null) }, [domain])
  useEffect(() => { if (range !== 'custom') { setFrom(daysAgo(Number(range))); setUntil(today()); setPage(1) } }, [range])

  const r = useResource<SignalsResponse>((s) => api.get(`/api/signals${qs({ domain, from, until, page, size: SIZE })}`, s), [domain, from, until, page], !!domain)
  const events = r.data?.events ?? []
  const cats = useMemo(() => {
    const m = new Map<string, number>()
    events.forEach((e) => m.set(e.category ?? 'Uncategorised', (m.get(e.category ?? 'Uncategorised') ?? 0) + 1))
    return [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)
  }, [events])
  const shown = cat ? events.filter((e) => (e.category ?? 'Uncategorised') === cat) : events
  const groups = useMemo(() => {
    const m = new Map<string, SignalEvent[]>()
    shown.forEach((e) => { const d = parseStamp(e.found_at); const k = d ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Date not provided'; m.set(k, [...(m.get(k) ?? []), e]) })
    return [...m.entries()]
  }, [shown])
  const hasMore = !!r.data?.has_more

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const d = cleanDomain(input)
    if (!d) { setInputErr('Enter a company domain such as ibm.com.'); return }
    setInputErr(null); setParams({ domain: d })
  }

  return (
    <>
      <PageHeader title="Signals intelligence" subtitle="Company news events from SMARTe Signals, fetched by this server. Your browser never talks to SMARTe directly." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_auto]" noValidate>
          <div>
            <label htmlFor="dom" className="label">Company domain</label>
            <div className="flex gap-2">
              <VoiceInput id="dom" spoken="domain" className="input" placeholder="e.g. ibm.com" value={input} onChange={(e) => setInput(e.target.value)} aria-invalid={!!inputErr} />
              <button className="btn-primary shrink-0"><Radar className="h-4 w-4" />Fetch signals</button>
            </div>
            {inputErr && <p className="mt-1 text-xs text-bad">{inputErr}</p>}
          </div>
          <div>
            <span className="label">Found between</span>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented value={range} onChange={setRange} options={RANGES} />
              {range === 'custom' && (<>
                <label className="sr-only" htmlFor="from">From</label><input id="from" type="date" className="input w-40 py-1.5" value={from} max={until} onChange={(e) => { setFrom(e.target.value); setPage(1) }} />
                <label className="sr-only" htmlFor="until">Until</label><input id="until" type="date" className="input w-40 py-1.5" value={until} min={from} max={today()} onChange={(e) => { setUntil(e.target.value); setPage(1) }} />
              </>)}
            </div>
          </div>
        </form>
      </Card>

      {!domain && <EmptyState title="Pick a company">Enter a domain to see its recent news events: funding, expansion, leadership changes, partnerships and more.</EmptyState>}
      {domain && r.error && <ErrorState error={r.error} onRetry={r.reload} title="Signals could not be loaded" />}
      {domain && !r.error && (
        <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
          <Card className="min-h-[300px]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium">{r.data ? <>{r.data.total_known ? fmtNum(r.data.total) : events.length}{!r.data.total_known && hasMore ? '+' : ''} signal{events.length === 1 && !hasMore ? '' : 's'}{r.data.total_known ? '' : page > 1 ? ' on this page' : ''} for <span className="text-cyan-soft">{r.data.domain}</span></> : 'Loading signals…'}</h2>
              <button className="btn-cyan px-3 py-1.5 text-xs" disabled={busy} onClick={() => void start({ domain })}><Sparkles className="h-3.5 w-3.5" />Analyse buyers at {domain}</button>
            </div>
            {cats.length > 1 && (
              <div className="mb-4 flex flex-wrap gap-2">
                <button onClick={() => setCat(null)} className={clsx('rounded-full border px-3 py-1 text-xs', !cat ? 'border-cyan/50 bg-cyan/10 text-cyan-soft' : 'border-white/10 text-fg-dim')}>All ({events.length})</button>
                {cats.map((c) => <button key={c.label} onClick={() => setCat(c.label === cat ? null : c.label)} className={clsx('rounded-full border px-3 py-1 text-xs', c.label === cat ? 'border-cyan/50 bg-cyan/10 text-cyan-soft' : 'border-white/10 text-fg-dim')}>{c.label} ({c.count})</button>)}
              </div>
            )}
            {r.loading && <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>}
            {!r.loading && events.length === 0 && (
              <EmptyState title="No signals in this period">
                <p>{r.data?.message ?? `SMARTe has no news events for ${domain} between ${fmtDate(from)} and ${fmtDate(until)}.`} Try a longer range, or track the company so SMARTe watches it for new events.</p>
                <TrackButton domain={domain} guid={r.data?.company_guid ?? null} />
              </EmptyState>
            )}
            {!r.loading && groups.map(([month, list]) => (
              <section key={month} className="mb-5">
                <h3 className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-fg-mute"><CalendarDays className="h-3.5 w-3.5" />{month}</h3>
                <ol className="relative space-y-2 border-l border-cyan/20 pl-5">
                  {list.map((e, i) => (
                    <motion.li key={e.id || `${e.title}-${i}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3) }} className="relative">
                      <span className="absolute -left-[25px] top-4 h-2 w-2 rounded-full bg-cyan shadow-[0_0_10px_#22d3ee]" />
                      <button onClick={() => setOpen(e)} className="w-full rounded-xl border border-white/[.05] p-3 text-left transition hover:border-cyan/30 hover:bg-white/[.02]">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-mute">{e.category && <Tag tone="cyan">{e.category}</Tag>}<span>{fmtDate(e.found_at)}</span>{e.source && <span>· {e.source}</span>}</div>
                        <div className="mt-1 text-sm">{e.title}</div>
                        {e.description && <div className="mt-1 line-clamp-2 text-xs text-fg-dim">{e.description}</div>}
                      </button>
                    </motion.li>
                  ))}
                </ol>
              </section>
            ))}
            {(page > 1 || hasMore) && (
              <div className="mt-2 flex items-center justify-between text-sm text-fg-dim">
                <span>Page {page}{r.data?.total_known ? ` of ${Math.max(1, Math.ceil(r.data.total / SIZE))}` : ''}</span>
                <div className="flex gap-2">
                  <button className="btn-ghost px-2.5 py-1.5" aria-label="Previous page" disabled={page <= 1 || r.loading} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></button>
                  <button className="btn-ghost px-2.5 py-1.5" aria-label="Next page" disabled={!hasMore || r.loading} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></button>
                </div>
              </div>
            )}
          </Card>
          <div className="space-y-5">
            <Card>
              <h2 className="mb-3 text-sm font-medium">Categories on this page</h2>
              {cats.length === 0 ? <p className="text-sm text-fg-mute">No data.</p> : (
                <div style={{ height: Math.max(120, cats.length * 34) }}>
                  <ResponsiveContainer>
                    <BarChart data={cats} layout="vertical" margin={{ left: 0, right: 16 }}>
                      <XAxis type="number" hide allowDecimals={false} />
                      <YAxis type="category" dataKey="label" width={130} tick={{ fill: '#a3aecb', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: 'rgba(255,255,255,.04)' }} contentStyle={{ background: '#0f1628', border: '1px solid #2a3858', borderRadius: 10 }} />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} onClick={(d: { label?: string }) => d.label && setCat(d.label)}>{cats.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <Card>
              <h2 className="mb-2 text-sm font-medium">About this data</h2>
              <p className="text-xs leading-relaxed text-fg-dim">Signals come from SMARTe's news_events endpoint for the selected period. Categories and dates are shown exactly as SMARTe returns them; missing values are marked as not provided. The newest signal on this page was found {timeAgo(events[0]?.found_at)}.</p>
            </Card>
          </div>
        </div>
      )}

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[75] flex justify-end bg-ink-950/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <motion.aside role="dialog" aria-modal="true" aria-label="Signal details" initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 bg-ink-900 p-6" onClick={(e) => e.stopPropagation()}>
              <button className="float-right text-fg-mute hover:text-fg" onClick={() => setOpen(null)} aria-label="Close"><X className="h-5 w-5" /></button>
              <div className="mb-3 flex flex-wrap gap-2 text-xs">{open.category && <Tag tone="cyan">{open.category}</Tag>}<Tag>{fmtDate(open.found_at)}</Tag></div>
              <h2 className="text-lg font-semibold leading-snug">{open.title}</h2>
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-fg-dim">{open.description ?? 'SMARTe did not provide a description for this signal.'}</p>
              <dl className="mt-6 space-y-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-fg-mute">Company</dt><dd>{open.company ?? domain}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-fg-mute">Source</dt><dd>{open.source ?? 'Not provided'}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-fg-mute">Signal id</dt><dd className="font-mono text-xs">{open.id || 'Not provided'}</dd></div>
              </dl>
              {open.url && /^https?:\/\//.test(open.url) && <a href={open.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost mt-6"><ExternalLink className="h-4 w-4" />Open source article</a>}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** SMARTe Signals subscribe: the company is tracked for new events from now on. */
function TrackButton({ domain, guid }: { domain: string; guid: string | null }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  useEffect(() => { setDone(null); setError(null) }, [domain])
  const track = async () => {
    setBusy(true); setError(null)
    try { setDone((await api.post<{ message: string }>('/api/signals/subscribe', { domain, company_guid: guid || undefined })).message) }
    catch (e) { setError(e as ApiError) } finally { setBusy(false) }
  }
  return (
    <div className="mt-4 space-y-3">
      {done ? <Notice tone="info">{done}</Notice> : <button className="btn-cyan" disabled={busy} onClick={() => void track()}>{busy ? <Spinner /> : <BellPlus className="h-4 w-4" />}Track {domain} in SMARTe Signals</button>}
      {error && <ErrorState error={error} title="Could not subscribe" />}
    </div>
  )
}
