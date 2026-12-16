import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { Analysis, Buyer } from '../api/types'
import { AnalysisHeaderLinks, AnalysisPicker, useAnalysisById } from '../components/AnalysisPicker'
import { DemoNotice } from '../components/DemoNotice'
import { Card, ErrorState, Notice, PageHeader, PriorityBadge, Skeleton, Tag } from '../components/ui'
import { fmtDate, humanRole } from '../lib/format'

const ROLE_ORDER = ['economic_buyer', 'decision_maker', 'technical_evaluator', 'business_champion', 'influencer', 'end_user', 'unclear']
const PRI_COLOR = { high: '#ff6b4a', medium: '#fbbf24', low: '#6f7b9b' } as const

const box = (border: string, bg = 'rgba(15,22,40,.92)') => ({ background: bg, border: `1px solid ${border}`, borderRadius: 14, color: '#e6ebf7', fontSize: 12, padding: 10, width: 190 })

function build(a: Analysis, useAI: boolean) {
  const groupOf = (b: Buyer) => (useAI && b.ai ? b.ai.role : b.function || 'Function not provided')
  const groups = [...new Set(a.buyers.map(groupOf))].sort((x, y) => (ROLE_ORDER.indexOf(x) + 99 * +(ROLE_ORDER.indexOf(x) < 0)) - (ROLE_ORDER.indexOf(y) + 99 * +(ROLE_ORDER.indexOf(y) < 0)))
  const nodes: Node[] = []
  const edges: Edge[] = []
  const colW = 230
  const totalW = Math.max(groups.length, 1) * colW
  nodes.push({ id: 'company', position: { x: totalW / 2 - 110, y: 0 }, data: { label: <div><div className="text-[10px] uppercase tracking-wider text-cyan-soft">Company</div><div className="text-sm font-semibold">{a.company.name || a.domain}</div></div> }, style: { ...box('#22d3ee', 'rgba(8,47,73,.6)'), width: 220 }, draggable: false })
  groups.forEach((g, gi) => {
    const gx = gi * colW
    nodes.push({ id: `g-${g}`, position: { x: gx, y: 130 }, data: { label: <div className="text-center font-medium capitalize">{useAI ? humanRole(g) : g}</div> }, style: box('#8b5cf6', 'rgba(76,29,149,.25)') })
    edges.push({ id: `e-c-${g}`, source: 'company', target: `g-${g}`, style: { stroke: '#8b5cf6', strokeOpacity: 0.5 } })
    a.buyers.filter((b) => groupOf(b) === g).forEach((b, bi) => {
      const color = b.ai ? PRI_COLOR[b.ai.priority] : '#3b4b72'
      nodes.push({ id: b.ref, position: { x: gx, y: 240 + bi * 92 }, data: { label: <div><div className="font-medium leading-tight">{b.title ?? b.ref}</div><div className="mt-1 text-[10px] text-fg-mute">{[b.level, b.ai && `#${b.ai.rank} · ${b.ai.priority}`].filter(Boolean).join(' · ')}</div></div> }, style: { ...box(color), boxShadow: b.ai?.priority === 'high' ? `0 0 24px -6px ${color}` : undefined } })
      edges.push({ id: `e-${g}-${b.ref}`, source: `g-${g}`, target: b.ref, style: { stroke: '#2a3858' } })
    })
  })
  const maxRows = Math.max(1, ...groups.map((g) => a.buyers.filter((b) => groupOf(b) === g).length))
  const sy = 260 + maxRows * 92
  const cited = new Set(a.buyers.flatMap((b) => b.ai?.supporting_signals ?? []))
  const sigs = a.signals.filter((s) => cited.has(s.ref))
  sigs.forEach((s, i) => {
    const per = Math.max(1, Math.ceil(totalW / 230))
    nodes.push({ id: `s-${s.ref}`, position: { x: (i % per) * 230, y: sy + Math.floor(i / per) * 100 }, data: { label: <div><div className="text-[10px] text-cyan-soft">{s.ref} · {s.category ?? 'Signal'}</div><div className="line-clamp-3 leading-tight">{s.title}</div></div> }, style: box('rgba(34,211,238,.5)', 'rgba(8,47,73,.45)') })
  })
  a.buyers.forEach((b) => b.ai?.supporting_signals.forEach((ref) => edges.push({ id: `e-${b.ref}-${ref}`, source: b.ref, target: `s-${ref}`, animated: true, style: { stroke: '#22d3ee', strokeOpacity: 0.55 } })))
  return { nodes, edges, groups }
}

function CommitteeView({ a }: { a: Analysis }) {
  const hasAI = a.buyers.some((b) => b.ai)
  const { nodes, edges, groups } = useMemo(() => build(a, hasAI), [a, hasAI])
  const [sel, setSel] = useState<string | null>(null)
  const b = a.buyers.find((x) => x.ref === sel)
  const s = sel?.startsWith('s-') ? a.signals.find((x) => `s-${x.ref}` === sel) : undefined
  return (
    <>
      <PageHeader title="Buying committee" subtitle={<>{a.company.name || a.domain}: {hasAI ? 'buyers grouped by the role the AI inferred, with the signals each one is linked to.' : "buyers grouped by SMARTe function (no AI roles in this analysis)."}</>} actions={<AnalysisHeaderLinks id={a.id} current="committee" />} />
      <DemoNotice />
      {hasAI && <div className="mb-4"><Notice tone="info">Roles and priorities are AI inferences from job title, level and function. SMARTe returns titles only, without names, so treat this map as a hypothesis to verify.</Notice></div>}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Card className="h-[640px] p-0">
          {a.buyers.length === 0 ? <p className="p-6 text-sm text-fg-mute">No buyers in this analysis.</p> : (
            <ReactFlow nodes={nodes} edges={edges} fitView minZoom={0.2} proOptions={{ hideAttribution: true }} onNodeClick={(_, n) => setSel(n.id)} nodesConnectable={false} colorMode="dark">
              <Background color="#1c2742" gap={28} />
              <Controls showInteractive={false} />
            </ReactFlow>
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 text-sm font-medium">Selected</h2>
            {!b && !s && <p className="text-sm text-fg-mute">Click a buyer or signal in the map.</p>}
            {b && (
              <div className="space-y-2 text-sm">
                <div className="font-medium">{b.title}</div>
                <div className="flex flex-wrap gap-1.5">{b.level && <Tag>{b.level}</Tag>}{b.function && <Tag>{b.function}</Tag>}{b.country && <Tag>{b.country}</Tag>}</div>
                <PriorityBadge value={b.ai?.priority} />
                {b.ai && <><p className="text-fg-dim">{b.ai.influence}</p><p className="text-fg-dim">{b.ai.relationship_to_event}</p></>}
              </div>
            )}
            {s && <div className="space-y-2 text-sm"><Tag tone="cyan">{s.ref} · {s.category ?? 'Signal'}</Tag><div>{s.title}</div><div className="text-xs text-fg-mute">{fmtDate(s.found_at)}</div></div>}
          </Card>
          <Card>
            <h2 className="mb-3 text-sm font-medium">Composition</h2>
            <ul className="space-y-1.5 text-sm">{groups.map((g) => {
              const n = a.buyers.filter((x) => (hasAI && x.ai ? x.ai.role : x.function || 'Function not provided') === g).length
              return <li key={g} className="flex justify-between"><span className="capitalize text-fg-dim">{hasAI ? humanRole(g) : g}</span><span className="tabular-nums">{n}</span></li>
            })}</ul>
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-fg-mute">{Object.entries(PRI_COLOR).map(([k, c]) => <span key={k} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{k}</span>)}<span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-cyan" />signal</span></div>
          </Card>
        </div>
      </div>
    </>
  )
}

export default function Committee() {
  const { id } = useParams()
  const r = useAnalysisById(id)
  if (!id) return (<><PageHeader title="Buying committee" subtitle="See who is involved in a purchase, the role each one likely plays, and which signals connect to them." /><DemoNotice /><AnalysisPicker base="/committee" intro="Run an analysis first; the committee map is drawn from its result." /></>)
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />
  if (!r.data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-[600px]" /></div>
  return <CommitteeView a={r.data.analysis} />
}
