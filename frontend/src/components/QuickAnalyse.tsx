import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { cleanDomain } from '../lib/format'
import { useAnalysis } from './analysis'
import { VoiceInput } from './voice'

export function QuickAnalyse({ compact = false, initial = '' }: { compact?: boolean; initial?: string }) {
  const [value, setValue] = useState(initial)
  const [err, setErr] = useState<string | null>(null)
  const { start, busy } = useAnalysis()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const d = cleanDomain(value)
    if (!d) { setErr('Enter a company domain such as ibm.com.'); return }
    setErr(null)
    void start({ domain: d })
  }
  return (
    <form onSubmit={submit} className={compact ? 'flex w-full max-w-md gap-2' : 'flex w-full flex-col gap-2 sm:flex-row'} noValidate>
      <label htmlFor="qa" className="sr-only">Company domain</label>
      <VoiceInput id="qa" spoken="domain" className="input" placeholder="Company domain, e.g. ibm.com" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!err} aria-describedby={err ? 'qa-err' : undefined} />
      <button className="btn-primary shrink-0" disabled={busy}><Sparkles className="h-4 w-4" />{busy ? 'Analysing…' : 'Analyse buyers'}</button>
      {err && <span id="qa-err" className="text-xs text-bad sm:self-center">{err}</span>}
    </form>
  )
}
