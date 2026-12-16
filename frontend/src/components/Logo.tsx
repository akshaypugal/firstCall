export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="mf-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset=".55" stopColor="#8b5cf6" /><stop offset="1" stopColor="#ff6b4a" /></linearGradient>
      </defs>
      <path d="M4 20c5-8 12-11 19-11 6 0 10 3 13 6l-4 5 4 5c-3 3-7 6-13 6-7 0-14-3-19-11z" fill="none" stroke="url(#mf-a)" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M20 20h-12" stroke="url(#mf-a)" strokeWidth="1.4" strokeDasharray="2 2.5" />
      <circle cx="25" cy="17" r="2.2" fill="#22d3ee" />
    </svg>
  )
}
