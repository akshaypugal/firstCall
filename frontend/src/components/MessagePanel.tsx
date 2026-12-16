import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Copy, Mail, Send, Users } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../api/client'
import type { Analysis, MessageDraft } from '../api/types'
import { copyText, fmtDate, humanRole } from '../lib/format'
import { useToast } from './toast'
import { Card, ErrorState, Notice, PriorityBadge, Segmented, Spinner, Tag } from './ui'
import { VoiceArea, VoiceInput } from './voice'

const METHOD_TONE: Record<MessageDraft['targeting']['method'], 'violet' | 'cyan' | 'coral' | 'dim'> = { mirrorfish_panel: 'violet', user: 'cyan', analysis_rank: 'coral', smarte_buying_group: 'dim' }

/** Drafts a first-touch message to one buyer. Nothing is ever sent from the app. */
export function MessagePanel({ a }: { a: Analysis }) {
  const [buyer, setBuyer] = useState('')
  const [tone, setTone] = useState<'friendly' | 'direct' | 'formal'>('friendly')
  const [product, setProduct] = useState(() => localStorage.getItem('mf.product') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [out, setOut] = useState<MessageDraft | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [copied, setCopied] = useState(false)
  const toast = useToast()

  const run = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null); setCopied(false)
    localStorage.setItem('mf.product', product)
    try {
      const r = await api.post<MessageDraft>(`/api/analyses/${a.id}/message`, { buyer_ref: buyer || undefined, tone, product: product || undefined })
      setOut(r); setSubject(r.message.subject); setBody(r.message.body)
    } catch (err) { setError(err as ApiError) } finally { setBusy(false) }
  }
  const copy = async () => {
    if (await copyText(`Subject: ${subject}\n\n${body}`)) { setCopied(true); setTimeout(() => setCopied(false), 2000) }
    else toast.push({ kind: 'error', title: 'Could not copy', message: 'Select the text and copy it by hand.' })
  }
  const byRef = new Map(a.buyers.map((b) => [b.ref, b]))

  if (!a.buyers.length) return null
  return (
    <Card hi className="mb-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium"><Mail className="h-4 w-4 text-coral" />Draft a first message</h2>
      <p className="muted mb-4">Choose a buyer, or let the MirrorFish buyer panel pick one: three AI panelists (budget owner, internal champion, signal timing) each vote. Drafts are for you to edit and send yourself. Nothing is sent from this app.</p>
      <form onSubmit={run} className="grid gap-3 lg:grid-cols-[1.2fr_auto_1.2fr_auto] lg:items-end">
        <div>
          <label htmlFor="mbuyer" className="label">Recipient</label>
          <select id="mbuyer" className="input" value={buyer} onChange={(e) => setBuyer(e.target.value)}>
            <option value="">Let the MirrorFish panel choose</option>
            {a.buyers.map((b) => <option key={b.ref} value={b.ref}>{b.ai ? `#${b.ai.rank} ` : ''}{b.title ?? b.ref}{b.level ? ` (${b.level})` : ''}</option>)}
          </select>
        </div>
        <div><span className="label">Tone</span><Segmented value={tone} onChange={setTone} options={[{ value: 'friendly', label: 'Friendly' }, { value: 'direct', label: 'Direct' }, { value: 'formal', label: 'Formal' }]} /></div>
        <div>
          <label htmlFor="mprod" className="label">What you sell (one line)</label>
          <VoiceInput id="mprod" className="input" maxLength={300} placeholder="e.g. revenue analytics for B2B sales teams" value={product} onChange={(e) => setProduct(e.target.value)} />
        </div>
        <button className="btn-primary" disabled={busy}>{busy ? <Spinner /> : <Send className="h-4 w-4" />}{busy ? 'Drafting…' : 'Draft message'}</button>
      </form>

      {error && <div className="mt-4"><ErrorState error={error} onRetry={() => setError(null)} title="The draft could not be made" /></div>}

      {out && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 grid gap-5 border-t border-white/[.06] pt-5 xl:grid-cols-[1fr_1.15fr]">
          <div className="space-y-4">
            <div>
              <div className="label">Who to target</div>
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{out.target.title ?? out.target.ref}</span><PriorityBadge value={out.target.priority} /></div>
              <div className="mt-1 flex flex-wrap gap-1.5 text-xs">{out.target.level && <Tag>{out.target.level}</Tag>}{out.target.function && <Tag>{out.target.function}</Tag>}{out.target.role && <Tag tone="violet">{humanRole(out.target.role)} (AI-inferred)</Tag>}</div>
              <div className="mt-2"><Tag tone={METHOD_TONE[out.targeting.method]}>{out.targeting.label}</Tag></div>
            </div>
            {out.targeting.votes.length > 0 && (
              <div>
                <div className="label flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />Panel votes</div>
                <ul className="space-y-2">
                  {out.targeting.votes.map((v) => (
                    <li key={v.lens} className={clsx('rounded-xl border p-3 text-sm', v.pick === out.target.ref ? 'border-violet/40 bg-violet/[.06]' : 'border-white/[.06]')}>
                      <div className="flex flex-wrap items-center gap-2 text-xs"><span className="font-medium text-violet-soft">{v.label}</span><span className="text-fg-mute">voted for</span><span className="text-fg">{byRef.get(v.pick)?.title ?? v.pick}</span>{v.signal && <Tag tone="cyan">{v.signal}</Tag>}</div>
                      {v.reason && <p className="mt-1 text-xs text-fg-dim">{v.reason}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div><div className="label">Why they are likely to care</div><p className="text-sm text-fg-dim">{out.why ?? 'No reason is available for this buyer: there is no AI evaluation.'}</p></div>
            <div>
              <div className="label">Signals linked to them</div>
              {out.signals.length === 0 ? <p className="text-sm text-fg-mute">No signals.</p> : (
                <ul className="space-y-1.5">{out.signals.map((s) => (
                  <li key={s.ref} className="text-sm"><span className="font-mono text-xs text-cyan-soft">{s.ref}</span> {s.title} <span className="text-xs text-fg-mute">· {s.category ?? 'Signal'} · {fmtDate(s.found_at)}</span></li>
                ))}</ul>
              )}
            </div>
            {out.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between"><span className="label">Draft {out.ai_used ? (out.data_source === 'demo' ? '(demo stand-in, not AI)' : '(AI-written)') : '(template)'}</span>
              <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => void copy()}>{copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}</button></div>
            <label htmlFor="msubj" className="sr-only">Subject</label>
            <input id="msubj" className="input mb-2 font-medium" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <label htmlFor="mbody" className="sr-only">Message</label>
            <VoiceArea id="mbody" rows={11} className="input resize-y font-[inherit] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} />
            {out.message.angle && <p className="mt-2 text-xs text-fg-dim"><span className="text-fg-mute">Angle:</span> {out.message.angle}</p>}
            <p className="mt-2 text-[11px] text-fg-mute">Replace {'{{first_name}}'} yourself. SMARTe gives job titles, not names, and this app never sends messages.</p>
          </div>
        </motion.div>
      )}
    </Card>
  )
}
