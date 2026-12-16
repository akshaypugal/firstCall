import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Mic, Square, Volume2, VolumeX, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../api/client'
import type { VoiceCommand } from '../api/types'
import { useAnalysis } from './analysis'
import { useToast } from './toast'
import { Spinner } from './ui'

// ---- Browser speech API (not in TypeScript's DOM types) ----------------------------------------
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void; abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
const Engine = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** Why the microphone cannot be used here, or null if it can. */
export function micProblem(): string | null {
  if (!window.isSecureContext) return 'Browsers allow the microphone only on https:// pages and on localhost. This page is on plain http://, so type here instead.'
  if (!Engine()) return 'This browser has no speech recognition. Use Chrome or Edge, or type here instead.'
  return null
}
const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in the address bar, then try again.',
  'service-not-allowed': 'This browser does not allow speech recognition here. Try Chrome or Edge.',
  'no-speech': 'I did not hear anything. Try again, a little closer to the microphone.',
  'audio-capture': 'No microphone was found on this device.',
  network: 'The browser could not reach its speech service. Check your connection.',
}

export const LANGS = [{ v: 'en-IN', l: 'English (India)' }, { v: 'en-US', l: 'English (US)' }, { v: 'en-GB', l: 'English (UK)' }, { v: 'hi-IN', l: 'Hindi' }]
export const voiceLang = () => localStorage.getItem('mf.lang') ?? 'en-IN'
export const voiceReplies = () => localStorage.getItem('mf.speak') !== 'off'

/** Reads text aloud with the browser's own voice. Returns false if it cannot. */
export function speak(text: string, onEnd?: () => void): boolean {
  if (!('speechSynthesis' in window)) return false
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voiceLang().startsWith('en') ? voiceLang() : 'en-IN'
  u.onend = u.onerror = () => onEnd?.()
  window.speechSynthesis.speak(u)
  return true
}
export const stopSpeaking = () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel() }

let current: Recognition | null = null // only one microphone session at a time

function useListener() {
  const [listening, setListening] = useState(false)
  const mine = useRef<Recognition | null>(null)
  const listen = useCallback((opts: { continuous: boolean; onText: (t: string) => void; onDone?: (t: string) => void; onError: (message: string) => void }) => {
    const problem = micProblem()
    if (problem) { opts.onError(problem); return }
    current?.abort()
    stopSpeaking()
    const rec = new (Engine()!)()
    let heard = ''
    let failed = false
    rec.lang = voiceLang(); rec.continuous = opts.continuous; rec.interimResults = true
    rec.onresult = (e) => { heard = Array.from(e.results, (r) => r[0].transcript.trim()).join(' ').trim(); opts.onText(heard) }
    rec.onerror = (e) => { failed = true; if (e.error !== 'aborted') opts.onError(ERRORS[e.error] ?? 'The microphone stopped unexpectedly. Try again.') }
    rec.onend = () => { if (current === rec) current = null; setListening(false); if (!failed) opts.onDone?.(heard) }
    current = mine.current = rec
    try { rec.start(); setListening(true) } catch { current = null; opts.onError('The microphone is busy. Try again in a moment.') }
  }, [])
  const stop = useCallback(() => mine.current?.stop(), [])
  useEffect(() => () => mine.current?.abort(), [])
  return { listening, listen, stop }
}

// ---- Dictation into any text field ----------------------------------------------------------------
type Field = HTMLInputElement | HTMLTextAreaElement
type Spoken = 'text' | 'domain' | 'domains'

function tidy(text: string, as: Spoken) {
  if (as === 'text') return text
  const sites = text.toLowerCase().replace(/\s+(?:dot|point)\s+/g, '.').replace(/\s+(?:and|comma|then|next)\s+/g, ', ').replace(/[.!?]+$/, '')
  return as === 'domain' ? sites.replace(/\s+/g, '') : sites
}
/** Sets the value the way typing does, so the field's own onChange handler runs. */
function typeInto(el: Field, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, el.maxLength > 0 ? value.slice(0, el.maxLength) : value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function FieldMic({ field, spoken, name, top }: { field: React.RefObject<Field>; spoken: Spoken; name: string; top: boolean }) {
  const { listening, listen, stop } = useListener()
  const toast = useToast()
  const toggle = () => {
    const el = field.current
    if (!el) return
    if (listening) { stop(); return }
    const before = spoken === 'domain' ? '' : el.value.trim()
    const join = spoken === 'domains' ? ', ' : ' '
    listen({
      continuous: spoken !== 'domain',
      onText: (t) => typeInto(el, before ? `${before}${join}${tidy(t, spoken)}` : tidy(t, spoken)),
      onDone: () => el.focus(),
      onError: (message) => toast.push({ kind: 'error', title: 'Voice input', message }),
    })
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={listening} aria-label={listening ? 'Stop dictation' : `Dictate: ${name}`} title={listening ? 'Stop' : 'Speak instead of typing'}
      className={clsx('absolute right-1.5 grid h-7 w-7 place-items-center rounded-lg transition', top ? 'top-1.5' : 'top-1/2 -translate-y-1/2', listening ? 'animate-pulse bg-coral text-ink-950' : 'text-fg-mute hover:bg-white/10 hover:text-cyan')}>
      {listening ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
    </button>
  )
}

/** A normal <input> with a microphone in it. */
export function VoiceInput({ spoken = 'text', className, ...rest }: ComponentProps<'input'> & { spoken?: Spoken }) {
  const ref = useRef<HTMLInputElement>(null)
  return <div className="relative w-full min-w-0"><input {...rest} ref={ref} className={clsx(className, 'pr-10')} /><FieldMic field={ref} spoken={spoken} name={rest['aria-label'] ?? rest.placeholder ?? 'this field'} top={false} /></div>
}
export function VoiceArea({ spoken = 'text', className, ...rest }: ComponentProps<'textarea'> & { spoken?: Spoken }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  return <div className="relative w-full min-w-0"><textarea {...rest} ref={ref} className={clsx(className, 'block pr-10')} /><FieldMic field={ref} spoken={spoken} name={rest['aria-label'] ?? rest.placeholder ?? 'this field'} top /></div>
}

// ---- Passing a request from one screen to another ----------------------------------------------------
/** Runs `run` once with the data another screen (or a voice command) sent here. */
export function useHandoff<T>(run: (data: T) => void) {
  const loc = useLocation()
  const nav = useNavigate()
  const used = useRef('')
  useEffect(() => {
    const data = (loc.state as { handoff?: T } | null)?.handoff
    if (!data || used.current === loc.key) return
    used.current = loc.key
    nav(loc.pathname + loc.search, { replace: true, state: null }) // so Back or a reload does not run it (and spend credits) again
    run(data)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.key])
}

// ---- Voice commands --------------------------------------------------------------------------------------
const VoiceCtx = createContext<{ open: () => void }>({ open: () => {} })
export const useVoice = () => useContext(VoiceCtx)
const EXAMPLES = ['Find US fintech companies with 200 to 1,000 employees', 'Who uses HubSpot', 'Check my pipeline for new signals', 'Open win loss patterns']

export function VoiceProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)
  const [text, setText] = useState('')
  const [state, setState] = useState<'idle' | 'thinking' | 'done'>('idle')
  const [note, setNote] = useState<string | null>(null)
  const [replies, setReplies] = useState(voiceReplies)
  const { listening, listen, stop } = useListener()
  const { start } = useAnalysis()
  const nav = useNavigate()
  const closing = useRef<number>()

  const close = useCallback(() => { current?.abort(); window.clearTimeout(closing.current); setShown(false) }, [])

  const run = async (said: string) => {
    if (!said.trim()) { setNote('I did not hear anything. Try again.'); return }
    setState('thinking'); setNote(null)
    try {
      const c = await api.post<VoiceCommand>('/api/voice/command', { text: said })
      setState('done'); setNote(c.say)
      if (voiceReplies()) speak(c.say)
      closing.current = window.setTimeout(() => {
        setShown(false)
        if (c.action === 'analyse') void start({ domain: c.params.domain })
        else if (c.action === 'signals') nav(`/signals?domain=${encodeURIComponent(c.params.domain ?? '')}`)
        else nav(c.path ?? '/', { state: c.action === 'open' ? null : { handoff: { ...c.params, run: true } } })
      }, 900)
    } catch (e) { setState('idle'); setNote((e as Error).message) }
  }

  const hear = () => {
    setText(''); setNote(null); setState('idle')
    listen({ continuous: false, onText: setText, onDone: (t) => void run(t), onError: setNote })
  }
  const open = useCallback(() => {
    window.clearTimeout(closing.current)
    setShown(true); hear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'v') { e.preventDefault(); open() }
      else if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, close])

  const busy = state !== 'idle'
  return (
    <VoiceCtx.Provider value={{ open }}>
      {children}
      <AnimatePresence>
        {shown && (
          <motion.div className="fixed inset-0 z-[90] grid place-items-center bg-ink-950/80 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
            <motion.div role="dialog" aria-modal="true" aria-label="Voice command" initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96 }} onMouseDown={(e) => e.stopPropagation()} className="glass-hi relative w-full max-w-xl p-7 text-center">
              <button className="absolute right-4 top-4 text-fg-mute hover:text-fg" onClick={close} aria-label="Close"><X className="h-5 w-5" /></button>
              <button className="absolute left-4 top-4 text-fg-mute hover:text-fg" aria-pressed={replies} aria-label={replies ? 'Turn spoken replies off' : 'Turn spoken replies on'} title="Spoken replies"
                onClick={() => { localStorage.setItem('mf.speak', replies ? 'off' : 'on'); if (replies) stopSpeaking(); setReplies(!replies) }}>{replies ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
              <div className="relative mx-auto my-4 grid h-28 w-28 place-items-center">
                {listening && [0, 1, 2].map((i) => <motion.span key={i} className="absolute inset-0 rounded-full border border-coral/60" initial={{ scale: 0.7, opacity: 0.8 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.65 }} />)}
                <button onClick={listening ? stop : hear} disabled={busy} aria-label={listening ? 'Finish speaking' : 'Start speaking'} className={clsx('relative grid h-20 w-20 place-items-center rounded-full text-ink-950 transition', listening ? 'bg-gradient-to-br from-coral to-[#ff8a5c] shadow-coral' : 'bg-gradient-to-br from-cyan to-violet shadow-glow')}>
                  {state === 'thinking' ? <Spinner className="h-7 w-7" /> : <Mic className="h-8 w-8" />}
                </button>
              </div>
              <div className="text-xs uppercase tracking-[.2em] text-cyan-soft" aria-live="polite">{listening ? 'Listening' : state === 'thinking' ? 'Working it out' : state === 'done' ? 'On it' : 'Tap the microphone and speak'}</div>
              <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); current?.abort(); void run(text) }}>
                <input className="input text-center text-base" aria-label="Command" placeholder="…or type a command" maxLength={500} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
                <button className="btn-cyan px-3" aria-label="Run command" disabled={busy || !text.trim()}><ArrowRight className="h-4 w-4" /></button>
              </form>
              {note && <p role="status" className={clsx('mt-3 text-sm', state === 'done' ? 'text-ok' : 'text-warn')}>{note}</p>}
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((x) => <button key={x} disabled={busy} onClick={() => { current?.abort(); setText(x); void run(x) }} className="rounded-full border border-white/10 px-3 py-1 text-xs text-fg-dim hover:border-cyan/40 hover:text-fg">{x}</button>)}
              </div>
              <p className="mt-5 text-[11px] text-fg-mute">Alt + V opens this from any screen. Your browser turns speech into text, and may use its maker's speech service to do so. This app receives only the text.</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </VoiceCtx.Provider>
  )
}
