import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, ChevronDown, LogOut, Menu, Mic, Search, X } from 'lucide-react'
import clsx from 'clsx'
import { logout } from '../api/client'
import { timeAgo } from '../lib/format'
import { CommandPalette } from './CommandPalette'
import { Logo } from './Logo'
import { NAV_GROUPS } from './nav'
import { useSession } from './session'
import { useToast } from './toast'
import { useVoice } from './voice'

function useOutside(ref: React.RefObject<HTMLElement>, close: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, close])
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-1 p-4">
      <div className="mb-4 flex items-center gap-3 px-2">
        <Logo className="h-9 w-9" />
        <div>
          <div className="text-[15px] font-semibold tracking-tight">MirrorFish <span className="text-coral">AI</span></div>
          <div className="text-[10px] uppercase tracking-[.18em] text-fg-mute">Buying intelligence</div>
        </div>
      </div>
      <div className="-mr-2 min-h-0 flex-1 space-y-3 overflow-y-auto pr-2">
        {NAV_GROUPS.map((g, i) => (
          <div key={i}>
            {g.stage && <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-fg-mute" title={g.about}>{g.stage}</div>}
          {g.items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} onClick={onNavigate}
              className={({ isActive }) => clsx('group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition',
                isActive ? 'bg-gradient-to-r from-coral/15 to-transparent text-fg' : 'text-fg-dim hover:bg-white/[.04] hover:text-fg')}>
              {({ isActive }) => (<>
                {isActive && <motion.span layoutId="nav-active" className="absolute left-0 top-2 h-[calc(100%-1rem)] w-[3px] rounded-full bg-coral" />}
                <n.icon className={clsx('h-[18px] w-[18px]', isActive ? 'text-coral' : 'text-fg-mute group-hover:text-fg-dim')} aria-hidden />
                {n.label}
              </>)}
            </NavLink>
          ))}
          </div>
        ))}
      </div>
    </nav>
  )
}

function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { session } = useSession()
  const { history, clear } = useToast()
  const voice = useVoice()
  const [bell, setBell] = useState(false)
  const [prof, setProf] = useState(false)
  const bellRef = useRef<HTMLDivElement>(null)
  const profRef = useRef<HTMLDivElement>(null)
  useOutside(bellRef, () => setBell(false))
  useOutside(profRef, () => setProf(false))
  const seenRef = useRef(0)
  const unread = history.filter((h) => h.at > seenRef.current).length

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-white/[.06] bg-ink-950/70 px-4 backdrop-blur-md lg:px-8">
      <button className="btn-ghost px-2.5 lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      <button onClick={onSearch} className="flex h-10 w-full max-w-md items-center gap-3 rounded-xl border border-white/10 bg-ink-900/70 px-3 text-left text-sm text-fg-mute hover:border-white/20">
        <Search className="h-4 w-4" aria-hidden /><span className="flex-1 truncate">Search or type a company domain…</span>
        <kbd className="hidden rounded border border-white/10 px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
      </button>
      <button onClick={voice.open} title="Voice command (Alt + V)" className="btn shrink-0 bg-gradient-to-r from-cyan to-violet px-3 text-ink-950 hover:brightness-110"><Mic className="h-[18px] w-[18px]" /><span className="hidden md:inline">Speak</span><span className="sr-only md:hidden">Voice command</span></button>
      <div className="ml-auto flex items-center gap-2">
        {session?.data_source === 'demo' && <span className="hidden rounded-full border border-violet/40 bg-violet/10 px-3 py-1 text-xs text-violet-soft md:inline">Demo data (synthetic)</span>}
        <span className={clsx('hidden items-center gap-2 rounded-full border px-3 py-1 text-xs sm:inline-flex', session?.ai ? 'border-ok/30 bg-ok/10 text-ok' : 'border-warn/30 bg-warn/10 text-warn')}
          title={session?.ai ? `AI evaluation uses ${session.ai_model}` : 'No AI key is configured on the server'}>
          <span className={clsx('h-1.5 w-1.5 rounded-full', session?.ai ? 'bg-ok animate-pulse' : 'bg-warn')} />
          {session ? (session.ai_model === 'demo-rules' ? 'Demo evaluator (not AI)' : session.ai ? 'AI online' : 'AI not configured') : 'Checking…'}
        </span>
        <div ref={bellRef} className="relative">
          <button className="btn-ghost relative px-2.5" aria-label={`Notifications, ${unread} new`} onClick={() => { setBell((b) => !b); seenRef.current = Date.now() }}>
            <Bell className="h-[18px] w-[18px]" />
            {unread > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-semibold text-ink-950">{unread}</span>}
          </button>
          <AnimatePresence>
            {bell && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="glass absolute right-0 mt-2 w-80 p-2 shadow-2xl">
                <div className="flex items-center justify-between px-2 py-1 text-xs uppercase tracking-wider text-fg-mute">This session {history.length > 0 && <button className="normal-case text-cyan" onClick={clear}>Clear</button>}</div>
                {history.length === 0 ? <p className="px-2 py-4 text-sm text-fg-mute">No activity yet. Finished analyses and errors appear here.</p> :
                  <ul className="max-h-80 overflow-y-auto">{history.map((h) => (
                    <li key={h.id} className="rounded-lg px-2 py-2 hover:bg-white/[.04]">
                      <div className={clsx('text-sm', h.kind === 'error' ? 'text-bad' : 'text-fg')}>{h.title}</div>
                      {h.message && <div className="text-xs text-fg-dim">{h.message}</div>}
                      <div className="text-[11px] text-fg-mute">{timeAgo(new Date(h.at).toISOString())}</div>
                    </li>))}</ul>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div ref={profRef} className="relative">
          <button onClick={() => setProf((p) => !p)} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] py-1 pl-1 pr-2 hover:bg-white/[.07]" aria-label="Profile menu">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-cyan to-violet text-sm font-semibold uppercase text-ink-950">{session?.user?.[0] ?? '?'}</span>
            <span className="hidden text-sm sm:inline">{session?.user ?? '…'}</span><ChevronDown className="h-4 w-4 text-fg-mute" />
          </button>
          <AnimatePresence>
            {prof && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="glass absolute right-0 mt-2 w-56 p-2 shadow-2xl">
                <div className="px-3 py-2 text-xs text-fg-mute">Signed in as <span className="text-fg">{session?.user}</span></div>
                <button onClick={() => void logout()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-fg-dim hover:bg-white/[.05] hover:text-fg"><LogOut className="h-4 w-4" />Sign out</button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  )
}

export function Layout() {
  const [drawer, setDrawer] = useState(false)
  const [palette, setPalette] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p) } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])

  return (
    <div className="min-h-full">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17rem] border-r border-white/[.06] bg-ink-950/60 backdrop-blur-md lg:block"><Sidebar /></aside>
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-ink-950/70" onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} className="relative h-full w-72 border-r border-white/10 bg-ink-900">
              <button className="absolute right-3 top-4 text-fg-mute" onClick={() => setDrawer(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
              <Sidebar onNavigate={() => setDrawer(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="lg:pl-[17rem]">
        <Topbar onMenu={() => setDrawer(true)} onSearch={() => setPalette(true)} />
        <main id="main" className="mx-auto max-w-[1500px] px-4 py-6 lg:px-8 lg:py-8">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}><Outlet /></motion.div>
        </main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  )
}
