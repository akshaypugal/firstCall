import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Download } from 'lucide-react'
import { api, qs } from '../api/client'
import type { Analytics, Count } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, Stat } from '../components/ui'
import { useResource } from '../hooks/useApi'
import { daysAgo, download, fmtDate, stageLabel, timeAgo, toCsv, today } from '../lib/format'

const C = ['#22d3ee', '#ff6b4a', '#8b5cf6', '#34d399', '#fbbf24', '#f472b6', '#60a5fa', '#a3e635', '#fb923c']
const tip = { contentStyle: { background: '#0f1628', border: '1px solid #2a3858', borderRadius: 10, color: '#e6ebf7' }, cursor: { fill: 'rgba(255,255,255,.04)' } }
const axis = { tick: { fill: '#a3aecb', fontSize: 11 }, axisLine: false, tickLine: false }

function Bars({ data, horizontal = false, height = 240, label }: { data: Count[]; horizontal?: boolean; height?: number; label?: (s: string) => string }) {
  if (!data.length || data.every((d) => d.count === 0)) return <p className="py-10 text-center text-sm text-fg-mute">No data in this period.</p>
  const rows = data.map((d) => ({ ...d, label: label ? label(d.label) : d.label }))
  return (
    <div style={{ height: horizontal ? Math.max(height, rows.length * 32) : height }}>
      <ResponsiveContainer>
        {horizontal ? (
          <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 16 }}>
            <XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="label" width={140} {...axis} /><Tooltip {...tip} />
            <Bar dataKey="count" radius={[0, 6, 6, 0]}>{rows.map((_, i) => <Cell key={i} fill={C[i % C.length]} />)}</Bar>
          </BarChart>
        ) : (
          <BarChart data={rows}><CartesianGrid stroke="#1c2742" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis allowDecimals={false} width={28} {...axis} /><Tooltip {...tip} />
            <Bar dataKey="count" radius={[6, 6, 0, 0]}>{rows.map((_, i) => <Cell key={i} fill={C[i % C.length]} />)}</Bar></BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}

function Donut({ data }: { data: Count[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-fg-mute">No data in this period.</p>
  return (
    <div className="flex items-center gap-4">
      <div className="h-48 w-48 shrink-0"><ResponsiveContainer><PieChart><Pie data={data} dataKey="count" nameKey="label" innerRadius={50} outerRadius={80} paddingAngle={2} stroke="none">{data.map((_, i) => <Cell key={i} fill={C[i % C.length]} />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer></div>
      <ul className="space-y-1.5 text-sm">{data.map((d, i) => <li key={d.label} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: C[i % C.length] }} /><span className="text-fg-dim">{d.label}</span><span className="tabular-nums">{d.count}</span></li>)}</ul>
    </div>
  )
}

function Trend({ data, color }: { data: { date: string; count: number }[]; color: string }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-fg-mute">No dated items in this period.</p>
  return (
    <div className="h-56"><ResponsiveContainer>
      <AreaChart data={data}><defs><linearGradient id={`g${color}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={0.5} /><stop offset="1" stopColor={color} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="#1c2742" vertical={false} /><XAxis dataKey="date" {...axis} /><YAxis allowDecimals={false} width={28} {...axis} /><Tooltip {...tip} />
        <Area type="monotone" dataKey="count" stroke={color} fill={`url(#g${color})`} strokeWidth={2} /></AreaChart>
    </ResponsiveContainer></div>
  )
}

export default function Reports() {
  const [from, setFrom] = useState(daysAgo(90))
  const [until, setUntil] = useState(today())
  const r = useResource<Analytics>((s) => api.get(`/api/analytics${qs({ from, until })}`, s), [from, until])
  const d = r.data
  const exportHistory = () => {
    if (!d) return
    download(`mirrorfish-history-${from}-to-${until}.csv`, toCsv([['analysis_id', 'created_at', 'created_by', 'domain', 'company', 'signals', 'buyers', 'high_priority_buyers', 'ai_used'], ...d.history.map((h) => [h.id, h.created_at, h.created_by, h.domain, h.company_name, h.signal_count, h.buyer_count, h.high_priority_buyers, h.ai_used ? 'yes' : 'no'])]))
  }
  return (
    <>
      <PageHeader title="Reports & analytics" subtitle="Counts across the latest analysis of each company run in this period. Roles and priorities are AI inferences; everything else is SMARTe data."
        actions={<>
          <label className="sr-only" htmlFor="rf">From</label><input id="rf" type="date" className="input w-40 py-1.5" value={from} max={until} onChange={(e) => setFrom(e.target.value)} />
          <label className="sr-only" htmlFor="ru">Until</label><input id="ru" type="date" className="input w-40 py-1.5" value={until} min={from} onChange={(e) => setUntil(e.target.value)} />
          <button className="btn-ghost" disabled={!d?.history.length} onClick={exportHistory}><Download className="h-4 w-4" />Export history</button>
        </>} />
      <DemoNotice />
      {r.error && <ErrorState error={r.error} onRetry={r.reload} />}
      {r.loading && !d && <div className="grid gap-5 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-64" />)}</div>}
      {d && d.companies === 0 && <EmptyState title="No analyses in this period">Widen the dates, or run an analysis from Buyer Discovery.</EmptyState>}
      {d && d.companies > 0 && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Companies" value={d.companies} />
            <Stat label="Analyses run" value={d.history.length} accent="violet" />
            <Stat label="Signals" value={d.signal_categories.reduce((a, b) => a + b.count, 0)} />
            <Stat label="Buyers" value={d.buyer_levels.reduce((a, b) => a + b.count, 0)} accent="coral" />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card><h2 className="mb-3 font-medium">Signal categories</h2><Bars data={d.signal_categories} horizontal /></Card>
            <Card><h2 className="mb-3 font-medium">Signals over time <span className="text-xs font-normal text-fg-mute">by date found</span></h2><Trend data={d.signal_trend} color="#22d3ee" /></Card>
            <Card><h2 className="mb-3 font-medium">Buyers by level <span className="text-xs font-normal text-fg-mute">SMARTe</span></h2><Donut data={d.buyer_levels} /></Card>
            <Card><h2 className="mb-3 font-medium">Buyers by function <span className="text-xs font-normal text-fg-mute">SMARTe</span></h2><Bars data={d.buyer_functions} horizontal /></Card>
            <Card><h2 className="mb-3 font-medium">Buying-committee roles <span className="text-xs font-normal text-fg-mute">AI-inferred</span></h2><Bars data={d.buyer_roles} horizontal /></Card>
            <Card><h2 className="mb-3 font-medium">Buyer priority <span className="text-xs font-normal text-fg-mute">AI-inferred</span></h2><Bars data={d.buyer_priorities} /></Card>
            <Card><h2 className="mb-3 font-medium">Opportunity distribution <span className="text-xs font-normal text-fg-mute">pipeline stage, now</span></h2><Bars data={d.opportunity_distribution} label={stageLabel} /></Card>
            <Card><h2 className="mb-3 font-medium">Analyses per day</h2><Trend data={d.analysis_trend} color="#8b5cf6" /></Card>
          </div>
          <Card className="mt-5 p-0">
            <h2 className="p-4 pb-2 font-medium">Analysis history</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-fg-mute"><tr>{['When', 'Company', 'By', 'Signals', 'Buyers', 'High priority', 'AI'].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>{d.history.map((h) => (
                  <tr key={h.id} className="border-t border-white/[.04] hover:bg-white/[.02]">
                    <td className="px-4 py-2 text-fg-dim" title={fmtDate(h.created_at)}>{timeAgo(h.created_at)}</td>
                    <td className="px-4 py-2"><Link to={`/buyers/${h.id}`} className="hover:text-cyan">{h.company_name || h.domain}</Link></td>
                    <td className="px-4 py-2 text-fg-dim">{h.created_by}</td><td className="px-4 py-2 tabular-nums">{h.signal_count}</td><td className="px-4 py-2 tabular-nums">{h.buyer_count}</td>
                    <td className="px-4 py-2 tabular-nums">{h.high_priority_buyers}</td><td className="px-4 py-2">{h.ai_used ? 'Yes' : 'No'}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  )
}
