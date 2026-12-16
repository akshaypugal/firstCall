import { useSession } from './session'
import { Notice } from './ui'

export function DemoNotice() {
  const { session } = useSession()
  if (session?.data_source !== 'demo') return null
  return <div className="mb-5"><Notice tone="demo">Demo mode: every company, signal, buyer and AI note on this screen is synthetic placeholder data (example.com), not real SMARTe or AI output. Turn off SMARTE_MOCK on the server for live data.</Notice></div>
}
