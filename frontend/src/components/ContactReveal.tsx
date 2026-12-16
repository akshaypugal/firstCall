import { useState } from 'react'
import { ExternalLink, Mail, Phone, UserRound } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { Contact } from '../api/types'
import { ErrorState, Spinner } from './ui'

/** Reach the person: SMARTe Enrich (person) for one buyer, on demand. Shown to this user only, never saved. */
export function ContactReveal({ analysisId, buyerRef, hasEmail, hasMobile, demo }: { analysisId: string; buyerRef: string; hasEmail?: string | null; hasMobile?: string | null; demo: boolean }) {
  const [busy, setBusy] = useState(false)
  const [c, setC] = useState<Contact | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const reveal = async () => {
    setBusy(true); setError(null)
    try { setC((await api.post<{ contact: Contact }>(`/api/analyses/${encodeURIComponent(analysisId)}/buyers/${encodeURIComponent(buyerRef)}/contact`, {})).contact) }
    catch (e) { setError(e as ApiError) } finally { setBusy(false) }
  }
  if (!c) return (
    <div className="flex flex-wrap items-center gap-3 border-t border-white/[.06] px-4 py-3 text-sm">
      <button className="btn-cyan px-3 py-1.5 text-xs" disabled={busy} onClick={(e) => { e.stopPropagation(); void reveal() }}>{busy ? <Spinner /> : <UserRound className="h-3.5 w-3.5" />}Reveal contact</button>
      <span className="text-xs text-fg-mute">SMARTe Enrich{demo ? ' (demo)' : ', may use credits'}. Email {hasEmail ?? 'unknown'}, mobile {hasMobile ?? 'unknown'} per SMARTe. Not saved by this app.</span>
      {error && <div className="w-full"><ErrorState error={error} title="Contact lookup failed" /></div>}
    </div>
  )
  const phones = [c.mobile && `Mobile ${c.mobile}`, c.direct_dial && `Direct ${c.direct_dial}`, c.work_phone && `Work ${c.work_phone}`].filter(Boolean) as string[]
  return (
    <div className="grid gap-2 border-t border-cyan/20 bg-cyan/[.04] px-4 py-3 text-sm sm:grid-cols-2">
      <div className="flex items-center gap-2"><UserRound className="h-4 w-4 text-cyan" /><span className="font-medium">{c.full_name ?? 'Name not provided'}</span>{c.job_title && <span className="text-xs text-fg-mute">· {c.job_title}</span>}</div>
      <div className="flex items-center gap-2">{c.email ? <><Mail className="h-4 w-4 text-cyan" /><a className="text-cyan hover:underline" href={`mailto:${c.email}`}>{c.email}</a></> : <span className="text-fg-mute">No email from SMARTe</span>}</div>
      <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-cyan" />{phones.length ? phones.join(' · ') : <span className="text-fg-mute">No phone from SMARTe</span>}</div>
      <div className="flex items-center gap-2">{c.linkedin_url ? <a className="inline-flex items-center gap-1 text-cyan hover:underline" href={c.linkedin_url.startsWith('http') ? c.linkedin_url : `https://${c.linkedin_url}`} target="_blank" rel="noreferrer noopener">LinkedIn profile<ExternalLink className="h-3 w-3" /></a> : <span className="text-fg-mute">No LinkedIn from SMARTe</span>}</div>
      <p className="text-[11px] text-fg-mute sm:col-span-2">From SMARTe Enrich, shown to you only. This app does not store it or send it to the AI. Reach out from your own tools.</p>
    </div>
  )
}
