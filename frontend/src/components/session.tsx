import { createContext, useContext, type ReactNode } from 'react'
import { api } from '../api/client'
import type { SessionInfo } from '../api/types'
import { useResource } from '../hooks/useApi'

const Ctx = createContext<{ session: SessionInfo | null; error: string | null; reload: () => void }>({ session: null, error: null, reload: () => {} })
export const useSession = () => useContext(Ctx)

export function SessionProvider({ children }: { children: ReactNode }) {
  const r = useResource<SessionInfo>((s) => api.get('/api/session', s), [])
  return <Ctx.Provider value={{ session: r.data, error: r.error?.message ?? null, reload: r.reload }}>{children}</Ctx.Provider>
}
