import { useState } from 'react'
import { CheckCircle2, LogOut, ShieldCheck, XCircle } from 'lucide-react'
import { logout } from '../api/client'
import { prefs } from '../components/CoreStage'
import { useSession } from '../components/session'
import { Card, PageHeader, Skeleton } from '../components/ui'
import { LANGS, micProblem, voiceLang, voiceReplies } from '../components/voice'

const Row = ({ label, ok, detail }: { label: string; ok: boolean; detail: string }) => (
  <li className="flex items-start gap-3 border-t border-white/[.05] py-3 first:border-0">
    {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-ok" /> : <XCircle className="mt-0.5 h-5 w-5 text-warn" />}
    <div><div className="text-sm font-medium">{label}</div><div className="text-xs text-fg-dim">{detail}</div></div>
  </li>
)

export default function Settings() {
  const { session, error } = useSession()
  const [core3d, setCore3d] = useState(prefs.get3d())
  const [lang, setLang] = useState(voiceLang)
  const [replies, setReplies] = useState(voiceReplies)
  const mic = micProblem()
  const [health, setHealth] = useState<string | null>(null)
  const check = async () => {
    try { const r = await fetch('/health'); const j = await r.json(); setHealth(`${r.status} ${j.status} · commit ${j.commit} · data ${j.data_source}`) } catch { setHealth('Could not reach /health') }
  }
  return (
    <>
      <PageHeader title="Settings" subtitle="Connections are configured on the server. Keys are never sent to your browser, so they can only be changed in the server's environment." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-medium">Connections</h2>
          {!session && !error && <Skeleton className="h-40" />}
          {error && <p className="text-sm text-bad">{error}</p>}
          {session && (
            <ul>
              <Row label="Data mode" ok={session.data_source === 'live'} detail={session.data_source === 'live' ? 'Live SMARTe data.' : 'Demo: synthetic placeholder data (SMARTE_MOCK=1). Nothing shown is real.'} />
              <Row label="SMARTe API key" ok={session.smarte} detail={session.smarte ? 'Configured on the server (Discover, Enrich, Buying Group, Account Signal).' : 'SMARTE_API_KEY is not set.'} />
              <Row label="SMARTe Signals key" ok={session.signals} detail={session.signals ? 'Configured for signals.smarte.pro news events.' : 'SMARTE_SIGNALS_API_KEY is not set.'} />
              <Row label="AI evaluation" ok={session.ai} detail={session.ai_model === 'demo-rules' ? 'Demo mode uses a fixed-rule stand-in, not an AI model. Its text starts with "Demo:".' : session.ai ? `Model: ${session.ai_model}. Receives company facts, job titles and public headlines only.` : 'LLM_API_KEY is not set; analyses run without AI evaluation.'} />
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 font-medium">Account</h2>
          <p className="text-sm text-fg-dim">Signed in as <span className="text-fg">{session?.user ?? '…'}</span>. Sessions end after a period of inactivity.</p>
          <button className="btn-ghost mt-4" onClick={() => void logout()}><LogOut className="h-4 w-4" />Sign out</button>
          <h2 className="mb-2 mt-6 font-medium">Display</h2>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span><span className="block">3D intelligence core</span><span className="text-xs text-fg-mute">Off uses a static picture. It also turns off when your system asks for reduced motion.</span></span>
            <input type="checkbox" className="h-5 w-5 accent-coral" checked={core3d} onChange={(e) => { setCore3d(e.target.checked); prefs.set3d(e.target.checked) }} />
          </label>
          <h2 className="mb-2 mt-6 font-medium">Voice</h2>
          <ul><Row label="Microphone" ok={!mic} detail={mic ?? 'Ready. Press Alt + V on any screen, or use the microphone inside a text field.'} /></ul>
          <label className="mt-2 flex items-center justify-between gap-4 text-sm">Language you speak
            <select className="input w-44" value={lang} onChange={(e) => { setLang(e.target.value); localStorage.setItem('mf.lang', e.target.value) }}>{LANGS.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}</select></label>
          <label className="mt-3 flex items-center justify-between gap-4 text-sm">Spoken replies
            <input type="checkbox" className="h-5 w-5 accent-coral" checked={replies} onChange={(e) => { setReplies(e.target.checked); localStorage.setItem('mf.speak', e.target.checked ? 'on' : 'off') }} /></label>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-2 flex items-center gap-2 font-medium"><ShieldCheck className="h-4 w-4 text-ok" />Security and data handling</h2>
          <ul className="grid gap-2 text-sm text-fg-dim md:grid-cols-2">
            <li>Every page and API route requires sign-in; only /health is public.</li>
            <li>SMARTe and AI calls are made by the server. Keys stay in its environment.</li>
            <li>Changes need a CSRF token and a same-origin request.</li>
            <li>Buyers are shown by job title. "Reveal contact" asks SMARTe for one person's details when you click it; they are not saved and not sent to the AI.</li>
            <li>Saved analyses hold company facts, public signal headlines, job titles, AI text and your pipeline notes.</li>
            <li>A CRM file you upload is read in memory and never stored. Only company names and websites go to SMARTe.</li>
            <li>Nothing is sent to prospects. The app does no outreach.</li>
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-fg-mute">
            <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => void check()}>Check /health</button>{health && <span className="font-mono">{health}</span>}
            {session && <span>Build {session.commit}</span>}
          </div>
        </Card>
      </div>
    </>
  )
}
