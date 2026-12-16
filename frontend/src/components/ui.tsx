import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import type { ApiError } from '../api/client'
import type { Assessment, Priority } from '../api/types'

export const Skeleton = ({ className = 'h-4 w-full' }: { className?: string }) => <div aria-hidden className={clsx('skeleton', className)} />

export function Card({ children, className, hi = false, ...rest }: { children: ReactNode; className?: string; hi?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx(hi ? 'glass-hi' : 'glass', 'p-5', className)} {...rest}>{children}</div>
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="h-page">{title}</h1>
        {subtitle && <p className="muted mt-1 max-w-3xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Stat({ label, value, hint, accent = 'cyan', loading }: { label: string; value: ReactNode; hint?: string; accent?: 'cyan' | 'coral' | 'violet'; loading?: boolean }) {
  const color = { cyan: 'text-fg', coral: 'text-coral-soft', violet: 'text-violet-soft' }[accent]
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass p-4">
      <div className="text-xs uppercase tracking-wider text-fg-mute">{label}</div>
      {loading ? <Skeleton className="mt-3 h-8 w-20" /> : <div className={clsx('mt-2 font-display text-5xl leading-none tracking-wide', color)}>{value}</div>}
      {hint && <div className="mt-1 text-xs text-fg-mute">{hint}</div>}
    </motion.div>
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-fg-mute" aria-hidden />
      <div className="font-medium text-fg">{title}</div>
      {children && <div className="muted max-w-md">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry, title = 'This could not be loaded' }: { error: ApiError | { message: string }; onRetry?: () => void; title?: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl border border-bad/30 bg-bad/5 p-5">
      <div className="flex items-center gap-2 font-medium text-bad"><AlertTriangle className="h-4 w-4" aria-hidden />{title}</div>
      <p className="text-sm text-fg-dim">{error.message}</p>
      {onRetry && <button className="btn-ghost" onClick={onRetry}><RefreshCw className="h-4 w-4" aria-hidden />Try again</button>}
    </div>
  )
}

const PRIORITY_STYLE: Record<Priority, string> = { high: 'border-coral/40 bg-coral/10 text-coral-soft', medium: 'border-warn/40 bg-warn/10 text-warn', low: 'border-white/15 bg-white/5 text-fg-dim' }
export const PriorityBadge = ({ value }: { value: Priority | null | undefined }) =>
  value ? <span className={clsx('inline-flex rounded-full border px-2 py-0.5 text-xs font-medium capitalize', PRIORITY_STYLE[value])}>{value}</span> : <span className="text-xs text-fg-mute">Not evaluated</span>

const ASSESS_STYLE: Record<Assessment, string> = { strong: 'bg-ok/15 text-ok', moderate: 'bg-cyan/15 text-cyan-soft', weak: 'bg-warn/15 text-warn', unclear: 'bg-white/10 text-fg-dim' }
export const AssessBadge = ({ value }: { value: Assessment }) => <span className={clsx('rounded-md px-2 py-0.5 text-xs font-medium capitalize', ASSESS_STYLE[value])}>{value}</span>

export const Tag = ({ children, tone = 'dim' }: { children: ReactNode; tone?: 'dim' | 'cyan' | 'violet' | 'coral' }) => (
  <span className={clsx('inline-flex items-center rounded-md border px-2 py-0.5 text-xs', { dim: 'border-white/10 bg-white/5 text-fg-dim', cyan: 'border-cyan/30 bg-cyan/10 text-cyan-soft', violet: 'border-violet/30 bg-violet/10 text-violet-soft', coral: 'border-coral/30 bg-coral/10 text-coral-soft' }[tone])}>{children}</span>
)

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <span role="status" aria-label="Loading" className={clsx('inline-block animate-spin rounded-full border-2 border-white/20 border-t-cyan', className)} />
}

export function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'info' | 'demo'; children: ReactNode }) {
  const s = { warn: 'border-warn/30 bg-warn/5 text-warn', info: 'border-cyan/30 bg-cyan/5 text-cyan-soft', demo: 'border-violet/40 bg-violet/10 text-violet-soft' }[tone]
  return <div role="note" className={clsx('rounded-xl border px-4 py-2.5 text-sm', s)}>{children}</div>
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="tablist" className="inline-flex rounded-xl border border-white/10 bg-ink-900/70 p-1">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}
          className={clsx('rounded-lg px-3 py-1.5 text-sm transition', o.value === value ? 'bg-white/10 text-fg' : 'text-fg-dim hover:text-fg')}>{o.label}</button>
      ))}
    </div>
  )
}
