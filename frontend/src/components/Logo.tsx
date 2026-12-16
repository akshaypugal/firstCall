export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden>
      <path d="M20 4v5M8.700 8.700l3.500 3.500M31.300 8.700l-3.500 3.500M3.500 20h4.500M32 20h4.500" stroke="#ffcf3a" strokeWidth="2.4" strokeLinecap="round"/>
      <path d="M10 27a10 10 0 0120 0z" fill="#ffcf3a"/>
      <path d="M4 27h32M11 33h18" stroke="#ff4d3d" strokeWidth="2.4" strokeLinecap="round"/>
    </svg>
  )
}
