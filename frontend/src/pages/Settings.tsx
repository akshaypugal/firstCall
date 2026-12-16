import { useState } from 'react'
import { CheckCircle2, LogOut, ShieldCheck, XCircle } from 'lucide-react'
import { logout } from '../api/client'
import { prefs } from '../components/CoreStage'
import { useSession } from '../components/session'
import { Card, PageHeader, Skeleton } from '../components/ui'

const Row = ({ label, ok, detail }: { label: string; ok: boolean; detail: string }) => (
  <li className="flex items-start gap-3 border-t border-white/[.05] py-3 first:border-0">
    {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-ok" /> : <XCircle className="mt-0.5 h-5 w-5 text-warn" />}
    <div><div className="text-sm font-medium">{label}</div><div className="text-xs text-fg-dim">{detail}</div></div>
  </li>
)

export default function Settings() {
  const { session, error } = useSession()
  const [core3d, setCore3d] = useState(prefs.get3d())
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
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-2 flex items-center gap-2 font-medium"><ShieldCheck className="h-4 w-4 text-ok" />Security and data handling</h2>
          <ul className="grid gap-2 text-sm text-fg-dim md:grid-cols-2">
            <li>Every page and API route requires sign-in; only /health is public.</li>
            <li>SMARTe and AI calls are made by the server. Keys stay in its environment.</li>
            <li>Changes need a CSRF token and a same-origin request.</li>
            <li>SMARTe's buying group gives job titles, levels and functions only; no names, emails or phone numbers are requested or stored.</li>
            <li>Saved analyses hold company facts, public signal headlines, job titles, AI text and your pipeline notes.</li>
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
