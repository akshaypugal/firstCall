import { useState } from 'react'
import { ChevronLeft, ChevronRight, Filter, Search, Sparkles, Wand2, X } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { CompanyRow, CompanySearch, Filters, IcpParse } from '../api/types'
import { useAnalysis } from '../components/analysis'
import { DemoNotice } from '../components/DemoNotice'
import { AccountScores, MarketSizeCard } from '../components/MarketAndScore'
import { Card, EmptyState, ErrorState, Notice, PageHeader, Skeleton, Spinner, Tag } from '../components/ui'
import { VoiceArea, useHandoff } from '../components/voice'
import { filterText, fmtNum } from '../lib/format'

const EXAMPLES = ['Fintech companies in the United States with 200 to 1000 employees', 'Healthcare software firms in the UK using Salesforce', 'Cybersecurity SaaS companies that raised a Series B']
const SORTS = [{ v: '', l: 'Relevance' }, { v: 'companyName', l: 'Name' }, { v: 'companyEmpCount', l: 'Employees' }, { v: 'companyCountry', l: 'Country' }]

function chips(filters: Filters | null) {
  const out: { side: 'company' | 'person'; key: string; value: unknown; label: string }[] = []
  if (!filters) return out
  for (const side of ['company', 'person'] as const)
    for (const [key, value] of Object.entries(filters[side] ?? {})) {
      if (Array.isArray(value)) value.forEach((v) => out.push({ side, key, value: v, label: `${key}: ${String(v)}` }))
      else if (value && typeof value === 'object') out.push({ side, key, value, label: `${key}: ${filterText(value)}` })
      else out.push({ side, key, value, label: `${key}: ${String(value)}` })
    }
  return out
}

export default function Discover() {
  const [text, setText] = useState('')
  const [parse, setParse] = useState<IcpParse | null>(null)
  const [filters, setFilters] = useState<Filters | null>(null)
  const [parsing, setParsing] = useState(false)
  const [search, setSearch] = useState<CompanySearch | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const { start, busy } = useAnalysis()
  const [picked, setPicked] = useState<CompanyRow[]>([])
  const rowKey = (c: CompanyRow) => c.company_id ?? c.name ?? ''
  const togglePick = (c: CompanyRow) => setPicked((p) => p.some((x) => rowKey(x) === rowKey(c)) ? p.filter((x) => rowKey(x) !== rowKey(c)) : p.length >= 10 ? p : [...p, c])

  const runSearch = async (f: Filters, p = 1, s = sort, o = order) => {
    setSearching(true); setError(null)
    try {
      setSearch(await api.post<CompanySearch>('/api/icp/search', { filters: f, page: p, pageSize: 15, sortBy: s || undefined, sortOrder: o }))
      setPage(p)
    } catch (e) { setError(e as ApiError) } finally { setSearching(false) }
  }

  const doParse = async (said = text) => {
    if (said.trim().length < 3) return
    setParsing(true); setError(null); setSearch(null)
    try {
      const r = await api.post<IcpParse>('/api/icp/parse', { text: said })
      setParse(r); setFilters(r.filters)
      if (Object.keys(r.filters.company).length) await runSearch(r.filters, 1)
    } catch (e) { setError(e as ApiError) } finally { setParsing(false) }
  }

  useHandoff<{ text?: string; filters?: Filters }>((h) => {
    if (h.text) { setText(h.text); void doParse(h.text) }
    else if (h.filters) { setParse({ filters: h.filters, summary: 'These filters came from your lookalike pattern.', source: 'rules', warnings: [], data_source: 'live' }); setFilters(h.filters); void runSearch(h.filters, 1) }
  })

  const removeChip = (side: 'company' | 'person', key: string, value: unknown) => {
    if (!filters) return
    const next: Filters = { company: { ...filters.company }, person: { ...filters.person } }
    const cur = next[side][key]
    if (Array.isArray(cur)) { const rest = cur.filter((v) => v !== value); if (rest.length) next[side][key] = rest; else delete next[side][key] }
    else delete next[side][key]
    setFilters(next)
    if (Object.keys(next.company).length) void runSearch(next, 1); else setSearch(null)
  }

  const rows = search?.result.items ?? []
  const pages = search?.result.pages ?? 1

  return (
    <>
      <PageHeader title="Discover companies" subtitle="Describe your ideal customer in plain words. It is turned into SMARTe Discover filters, which you can review before anything is searched again." />
      <DemoNotice />
      <Card hi className="mb-5">
        <form onSubmit={(e) => { e.preventDefault(); void doParse() }} className="flex flex-col gap-3">
          <label htmlFor="icp" className="label">Ideal customer profile</label>
          <VoiceArea id="icp" rows={2} maxLength={600} className="input resize-none text-base" placeholder="e.g. Fintech companies in the United States with 200 to 1000 employees" value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void doParse() } }} />
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary" disabled={parsing || text.trim().length < 3}>{parsing ? <Spinner /> : <Wand2 className="h-4 w-4" />}Build filters and search</button>
            {EXAMPLES.map((x) => <button type="button" key={x} onClick={() => setText(x)} className="rounded-full border border-white/10 px-3 py-1 text-xs text-fg-dim hover:border-cyan/40 hover:text-fg">{x}</button>)}
          </div>
        </form>
        {parse && (
          <div className="mt-5 border-t border-white/[.06] pt-4">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-fg-mute"><Filter className="h-3.5 w-3.5" />Filters {parse.source === 'ai' ? 'written by AI' : 'set by fixed rules, not AI'} · click a filter to remove it</div>
            <div className="flex flex-wrap gap-2">
              {chips(filters).map((c, i) => (
                <button key={`${c.label}-${i}`} onClick={() => removeChip(c.side, c.key, c.value)} className="group inline-flex items-center gap-1.5 rounded-lg border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-xs text-cyan-soft hover:border-bad/40 hover:bg-bad/10 hover:text-bad">
                  {c.side === 'person' && <span className="text-fg-mute">person ·</span>}{c.label}<X className="h-3 w-3 opacity-60 group-hover:opacity-100" />
                </button>
              ))}
              {chips(filters).length === 0 && <span className="text-sm text-fg-mute">No filters could be read from that description. Try naming an industry, country or company size.</span>}
            </div>
            {parse.summary && <p className="mt-3 text-sm text-fg-dim">{parse.summary}</p>}
            {parse.warnings?.map((w) => <div key={w} className="mt-2"><Notice>{w}</Notice></div>)}
          </div>
        )}
      </Card>

      {error && <div className="mb-5"><ErrorState error={error} onRetry={filters ? () => void runSearch(filters, page) : undefined} /></div>}

      <MarketSizeCard filters={search ? filters : null} />
      {search && <AccountScores selected={picked} filters={filters} onClear={() => setPicked([])} />}
      {(search || searching) && (
        <Card className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-4">
            <div className="text-sm"><span className="text-lg font-semibold tabular-nums text-cyan-soft">{fmtNum(search?.result.total)}</span> <span className="text-fg-dim">matching companies in SMARTe</span></div>
            <div className="flex items-center gap-2 text-sm">
              <label htmlFor="sort" className="text-fg-mute">Sort</label>
              <select id="sort" className="input w-36 py-1.5" value={sort} onChange={(e) => { setSort(e.target.value); if (filters) void runSearch(filters, 1, e.target.value, order) }}>
                {SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
              </select>
              <button className="btn-ghost px-3 py-1.5" disabled={!sort} onClick={() => { const o = order === 'asc' ? 'desc' : 'asc'; setOrder(o); if (filters) void runSearch(filters, 1, sort, o) }}>{order === 'asc' ? 'A→Z / low→high' : 'Z→A / high→low'}</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-fg-mute"><tr><th className="w-10 px-4 py-3"><span className="sr-only">Select</span></th><th className="px-4 py-3 font-medium">Company</th><th className="px-4 py-3 font-medium">Country</th><th className="px-4 py-3 font-medium">Employees</th><th className="px-4 py-3 font-medium">Revenue</th><th className="px-4 py-3" /></tr></thead>
              <tbody>
                {searching && rows.length === 0 && [0, 1, 2, 3, 4].map((i) => <tr key={i}><td colSpan={6} className="px-4 py-2"><Skeleton className="h-8" /></td></tr>)}
                {rows.map((c) => (
                  <tr key={c.company_id ?? c.name} className="border-t border-white/[.04] transition hover:bg-white/[.02]">
                    <td className="px-4 py-3"><input type="checkbox" className="h-4 w-4 accent-coral" aria-label={`Select ${c.name ?? 'company'} for scoring`} checked={picked.some((x) => rowKey(x) === rowKey(c))} disabled={!picked.some((x) => rowKey(x) === rowKey(c)) && picked.length >= 10} onChange={() => togglePick(c)} /></td>
                    <td className="px-4 py-3 font-medium">{c.name ?? 'Name not provided'}</td>
                    <td className="px-4 py-3 text-fg-dim">{c.country ?? '—'}</td>
                    <td className="px-4 py-3 text-fg-dim">{c.employee_range ? <Tag>{c.employee_range}</Tag> : '—'}</td>
                    <td className="px-4 py-3 text-fg-dim">{c.revenue_range ?? '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <button className="btn-cyan px-3 py-1.5 text-xs" disabled={busy || !(c.company_id || c.name)} onClick={() => void start({ company_id: c.company_id, name: c.name })}><Sparkles className="h-3.5 w-3.5" />Analyse buyers</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!searching && rows.length === 0 && <div className="p-6"><EmptyState title="No companies match">Remove a filter or describe the profile more broadly.</EmptyState></div>}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-white/[.06] p-3 text-sm text-fg-dim">
              <span>Page {page} of {fmtNum(pages)}</span>
              <div className="flex gap-2">
                <button className="btn-ghost px-2.5 py-1.5" aria-label="Previous page" disabled={page <= 1 || searching} onClick={() => filters && void runSearch(filters, page - 1)}><ChevronLeft className="h-4 w-4" /></button>
                <button className="btn-ghost px-2.5 py-1.5" aria-label="Next page" disabled={page >= pages || searching} onClick={() => filters && void runSearch(filters, page + 1)}><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
          )}
        </Card>
      )}
      {!search && !searching && !parse && (
        <EmptyState title="Start with a description"><Search className="mx-auto mb-2 h-5 w-5" />Results come from SMARTe Discover (preview mode). Analysing a company's buyers calls SMARTe Enrich, Signals and the Buying Group agent, then one AI evaluation.</EmptyState>
      )}
    </>
  )
}
