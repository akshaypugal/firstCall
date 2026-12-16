export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('en-US'))

export function parseStamp(s: string | null | undefined): Date | null {
  if (!s) return null
  const iso = s.length <= 10 ? `${s}T00:00:00Z` : s.replace(' ', 'T').replace(/\.0$/, '')
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

export function fmtDate(s: string | null | undefined): string {
  const d = parseStamp(s)
  return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Date not provided'
}

export function timeAgo(s: string | null | undefined): string {
  const d = parseStamp(s)
  if (!d) return 'Date not provided'
  const sec = Math.round((Date.now() - d.getTime()) / 1000)
  if (sec < 60) return 'just now'
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`
  if (sec < 86400 * 45) return `${Math.floor(sec / 86400)} d ago`
  return fmtDate(s)
}

export const today = () => new Date().toISOString().slice(0, 10)
export const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)

export const cleanDomain = (v: string): string | null => {
  const t = v.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '')
  return /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(t) ? t : null
}

export const humanRole = (r: string | null | undefined) => (r ? r.replace(/_/g, ' ') : 'unclear')
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const stageLabel = (s: string) => cap(s.replace(/_/g, ' '))

export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
}
export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}
