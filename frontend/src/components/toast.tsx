import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Info, XCircle } from 'lucide-react'

export interface ToastItem { id: number; kind: 'ok' | 'error' | 'info'; title: string; message?: string; at: number }
interface Ctx { push: (t: Omit<ToastItem, 'id' | 'at'>) => void; history: ToastItem[]; clear: () => void }
const ToastCtx = createContext<Ctx>({ push: () => {}, history: [], clear: () => {} })
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [live, setLive] = useState<ToastItem[]>([])
  const [history, setHistory] = useState<ToastItem[]>([])
  const push = useCallback((t: Omit<ToastItem, 'id' | 'at'>) => {
    const item = { ...t, id: Date.now() + Math.random(), at: Date.now() }
    setLive((l) => [...l, item].slice(-4))
    setHistory((h) => [item, ...h].slice(0, 30))
    setTimeout(() => setLive((l) => l.filter((x) => x.id !== item.id)), t.kind === 'error' ? 8000 : 4500)
  }, [])
  const value = useMemo(() => ({ push, history, clear: () => setHistory([]) }), [push, history])
  const icon = { ok: <CheckCircle2 className="h-5 w-5 text-ok" />, error: <XCircle className="h-5 w-5 text-bad" />, info: <Info className="h-5 w-5 text-cyan" /> }
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        <AnimatePresence>
          {live.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="glass pointer-events-auto flex gap-3 p-3 shadow-xl">
              {icon[t.kind]}
              <div className="min-w-0"><div className="text-sm font-medium">{t.title}</div>{t.message && <div className="mt-0.5 text-xs text-fg-dim">{t.message}</div>}</div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}
