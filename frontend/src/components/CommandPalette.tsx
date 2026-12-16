import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Building2, Mic, Radar, Search, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../api/client'
import type { AnalysisSummary } from '../api/types'
import { cleanDomain, timeAgo } from '../lib/format'
import { NAV } from './nav'
import { useAnalysis } from './analysis'
import { useVoice } from './voice'

interface Item { id: string; label: string; sub?: string; icon: React.ReactNode; run: () => void }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const [recent, setRecent] = useState<AnalysisSummary[]>([])
  const nav = useNavigate()
  const { start, busy } = useAnalysis()
  const voice = useVoice()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQ(''); setIdx(0)
    setTimeout(() => input.current?.focus(), 20)
    api.get<{ analyses: AnalysisSummary[] }>('/api/analyses?limit=30').then((r) => setRecent(r.analyses)).catch(() => setRecent([]))
  }, [open])

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase()
    const go = (to: string) => () => { nav(to); onClose() }
    const list: Item[] = []
    const domain = cleanDomain(q)
    if (domain) {
      if (!busy) list.push({ id: 'run', label: `Analyse buyers at ${domain}`, sub: 'Runs signals, buying group and AI evaluation', icon: <Sparkles className="h-4 w-4 text-coral" />, run: () => { void start({ domain }); onClose() } })
      list.push({ id: 'sig', label: `Signals for ${domain}`, sub: 'Open Signals Intelligence', icon: <Radar className="h-4 w-4 text-cyan" />, run: go(`/signals?domain=${encodeURIComponent(domain)}`) })
    }
    for (const n of NAV) if (!term || n.label.toLowerCase().includes(term) || n.hint.toLowerCase().includes(term))
      list.push({ id: n.to, label: n.label, sub: n.hint, icon: <n.icon className="h-4 w-4 text-fg-dim" />, run: go(n.to) })
    const seen = new Set<string>()
    for (const a of recent) {
      if (seen.has(a.domain)) continue
      seen.add(a.domain)
      const name = a.company_name || a.domain
      if (!term || name.toLowerCase().includes(term) || a.domain.includes(term))
        list.push({ id: `a-${a.id}`, label: name, sub: `Analysis · ${a.buyer_count} buyers · ${a.signal_count} signals · ${timeAgo(a.created_at)}`, icon: <Building2 className="h-4 w-4 text-violet-soft" />, run: go(`/buyers/${a.id}`) })
    }
    return list.slice(0, 24)
  }, [q, recent, nav, onClose, start, busy])

  useEffect(() => { if (idx >= items.length) setIdx(0) }, [items, idx])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, items.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); items[idx]?.run() }
    else if (e.key === 'Escape') onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center bg-ink-950/70 p-4 pt-[12vh] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label="Command palette" initial={{ y: -12, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -12, scale: 0.98 }}
            className="glass-hi w-full max-w-xl overflow-hidden p-0" onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/10 px-4">
              <Search className="h-4 w-4 text-fg-mute" aria-hidden />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search pages and analysed companies, or type a domain…"
                aria-label="Search" className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-fg-mute" />
              <button aria-label="Speak a command" title="Speak a command" className="text-fg-mute hover:text-cyan" onClick={() => { onClose(); voice.open() }}><Mic className="h-4 w-4" /></button>
              <kbd className="rounded border border-white/10 px-1.5 text-[10px] text-fg-mute">ESC</kbd>
            </div>
            <ul role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
              {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-fg-mute">Nothing matches. Type a domain such as ibm.com to analyse it.</li>}
              {items.map((it, i) => (
                <li key={it.id} role="option" aria-selected={i === idx}>
                  <button onMouseEnter={() => setIdx(i)} onClick={it.run} className={clsx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', i === idx ? 'bg-white/[.08]' : 'hover:bg-white/[.04]')}>
                    {it.icon}
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm">{it.label}</span>{it.sub && <span className="block truncate text-xs text-fg-mute">{it.sub}</span>}</span>
                    {i === idx && <ArrowRight className="h-4 w-4 text-fg-mute" />}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
