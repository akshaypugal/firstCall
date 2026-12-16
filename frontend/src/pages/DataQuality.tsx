import { useRef, useState } from 'react'
import { Database, Download, FileUp, Wand2 } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../api/client'
import type { CrmAudit, CrmChange, CrmEnrich } from '../api/types'
import { DemoNotice } from '../components/DemoNotice'
import { Bars, Outcome, useRun } from '../components/studio'
import { useToast } from '../components/toast'
import { Card, EmptyState, ErrorState, Notice, PageHeader, Spinner, Stat, Tag } from '../components/ui'
import { cap, download } from '../lib/format'

const MAX = 25
// Placeholder rows only. The companies are the app's own demo companies.
const SAMPLE = `Company,Website,Industry,Number of Employees,Country,Email,Owner
Northwind Payments (demo),northwind.example.com,,420,USA,ops@northwind.example.com,Team A
Lumen Ledger (demo),,Financial Services,,United States,,Team A
Harbor Cover (demo),harbor.example.com,Insurance,90,,sales@harbor.example.com,Team B
Harbor Cover (demo),harbor.example.com,Insurance,90,,sales@harbor.example.com,Team B
Cinder Security (demo),cinder example,Software,230,United States,info@example,Team B
Meridian Freight (demo),meridian.example.com,Logistics,1500,Germany,hello@meridian.example.com,Team C`
const FIELD: Record<string, string> = { company: 'company name', domain: 'website', industry: 'industry', employees: 'employee count', country: 'country', email: 'email' }
const issueLabel = (t: { type: string; field: string }) => t.type === 'duplicate' ? 'Duplicate rows' : `${{ missing: 'Missing', invalid: 'Invalid', warning: 'Suspicious' }[t.type] ?? cap(t.type)} ${FIELD[t.field] ?? t.field}`
const key = (c: CrmChange) => `${c.row}-${c.field}`

export default function DataQuality() {
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null)
  const [over, setOver] = useState(false)
  const [picked, setPicked] = useState<number[]>([])
  const [keep, setKeep] = useState<Set<string>>(new Set())
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const audit = useRun<CrmAudit>()
  const fill = useRun<CrmEnrich>()
  const input = useRef<HTMLInputElement>(null)
  const toast = useToast()

  const check = async (name: string, csv: string) => {
    setFile({ name, csv }); fill.setData(null); setSaveError(null)
    const out = await audit.run(() => api.post<CrmAudit>('/api/crm/audit', { csv }))
    setPicked(out ? out.rows.filter((r) => r.issues.some((i) => i.type === 'missing' || i.field === 'domain')).slice(0, MAX).map((r) => r.row) : [])
  }
  const open = async (f?: File) => {
    if (!f) return
    if (f.size > 900_000) { toast.push({ kind: 'error', title: 'That file is too large', message: 'Use a CSV of up to 500 rows and 900 KB.' }); return }
    await check(f.name, await f.text())
  }
  const enrich = async () => {
    const rows = audit.data!.rows.filter((r) => picked.includes(r.row)).map(({ row, company, domain, industry, employees, country }) => ({ row, company, domain, industry, employees, country }))
    const out = await fill.run(() => api.post<CrmEnrich>('/api/crm/enrich', { rows }))
    // Empty cells are safe to fill. Overwriting what someone typed needs a person to tick it.
    if (out) setKeep(new Set(out.changes.filter((c) => c.kind === 'fill').map(key)))
  }
  const save = async () => {
    setSaveError(null)
    try {
      const { csv } = await api.post<{ csv: string }>('/api/crm/apply', { csv: file!.csv, changes: fill.data!.changes.filter((c) => keep.has(key(c))) })
      download(`updated-${file!.name}`, csv)
      toast.push({ kind: 'ok', title: 'File downloaded', message: `${keep.size} cells changed. Everything else is as you uploaded it.` })
    } catch (e) { setSaveError(e as ApiError) }
  }
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

  return (
    <>
      <PageHeader title="CRM data quality" subtitle="Measure and execute: upload a CRM export, see what is wrong with it, fill the gaps from SMARTe, then download a clean file to import." />
      <DemoNotice />
      <Card hi className="mb-5">
        <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]) }}
          className={clsx('flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-8 text-center transition', over ? 'border-cyan bg-cyan/5' : 'border-white/15')}>
          <FileUp className="h-8 w-8 text-cyan" aria-hidden />
          <div><div className="font-medium">{file ? file.name : 'Drop a CSV here'}</div><p className="muted">Up to 500 rows, with a company name or website column. The file is checked in memory and never stored.</p></div>
          <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="CRM export, CSV" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = '' }} />
          <div className="flex flex-wrap justify-center gap-2"><button className="btn-primary" disabled={audit.busy} onClick={() => input.current?.click()}>{audit.busy ? <Spinner /> : <FileUp className="h-4 w-4" />}Choose a file</button><button className="btn-ghost" disabled={audit.busy} onClick={() => void check('sample-crm.csv', SAMPLE)}>Try a sample file</button></div>
        </div>
      </Card>
      <Outcome r={audit} title="The file could not be checked" idle={<EmptyState title="How healthy is your CRM?">The check is free. SMARTe credits are used only for the rows you choose to fill.</EmptyState>}>
        {(d) => (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <Stat label="Health score" value={`${d.score}/100`} accent={d.score >= 80 ? 'cyan' : 'coral'} hint="Half complete, a quarter valid, a quarter unique" />
              <Stat label="Complete" value={`${d.complete}%`} /><Stat label="Valid" value={`${d.valid}%`} /><Stat label="Unique" value={`${d.unique}%`} />
              <Stat label="Clean rows" value={`${d.clean_rows} of ${d.total}`} accent="violet" />
            </div>
            <div className="grid items-start gap-5 xl:grid-cols-[1fr_1.8fr]">
              <Card><h2 className="mb-3 font-medium">Biggest problems</h2>{d.top_issues.length ? <Bars rows={d.top_issues.map((t) => ({ label: issueLabel(t), count: t.count }))} color="from-coral to-warn" /> : <p className="muted">No problems found.</p>}</Card>
              <Card className="p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-4"><h2 className="font-medium">Rows</h2>
                  <button className="btn-primary" disabled={fill.busy || !picked.length} onClick={() => void enrich()}>{fill.busy ? <Spinner /> : <Wand2 className="h-4 w-4" />}Fill {picked.length} of up to {MAX} rows from SMARTe</button></div>
                <div className="max-h-96 overflow-auto">
                  <table className="w-full min-w-[560px] text-sm"><tbody>
                    {d.rows.map((r) => (
                      <tr key={r.row} className="border-t border-white/[.04]">
                        <td className="w-10 px-4 py-2.5"><input type="checkbox" className="h-4 w-4 accent-coral" aria-label={`Fill row ${r.row}`} checked={picked.includes(r.row)} disabled={(!picked.includes(r.row) && picked.length >= MAX) || !(r.company || r.domain)} onChange={() => setPicked((p) => toggle(p, r.row))} /></td>
                        <td className="w-10 py-2.5 text-xs text-fg-mute">{r.row}</td>
                        <td className="py-2.5"><div className="font-medium">{r.company || r.domain || 'No name'}</div><div className="text-xs text-fg-mute">{r.domain}</div></td>
                        <td className="px-4 py-2.5"><div className="flex flex-wrap gap-1.5">{r.issues.length ? r.issues.map((i) => <Tag key={i.text} tone={i.type === 'missing' || i.type === 'warning' ? 'dim' : 'coral'}>{i.text}</Tag>) : <span className="text-xs text-ok">Clean</span>}</div></td>
                      </tr>
                    ))}
                  </tbody></table>
                </div>
              </Card>
            </div>
            {fill.error && <ErrorState error={fill.error} title="The gaps could not be filled" />}
            {fill.data && (
              <Card hi>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-medium">Review {fill.data.changes.length} suggested changes</h2><p className="muted">SMARTe matched {fill.data.matched} of {fill.data.looked_up} companies. Gaps are ticked for you. Changes to existing values are not.</p></div>
                  <button className="btn-primary" disabled={!keep.size} onClick={() => void save()}><Download className="h-4 w-4" />Download with {keep.size} changes</button></div>
                {saveError && <ErrorState error={saveError} title="The file could not be saved" />}
                {fill.data.missing.length > 0 && <div className="mb-3"><Notice>Not filled: {fill.data.missing.map((m) => `${m.name} (${m.reason})`).join('; ')}.</Notice></div>}
                <ul className="max-h-96 space-y-1 overflow-y-auto">
                  {fill.data.changes.map((c) => (
                    <li key={key(c)}><label className="flex cursor-pointer flex-wrap items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-white/[.03]">
                      <input type="checkbox" className="h-4 w-4 accent-coral" checked={keep.has(key(c))} onChange={() => setKeep((k) => new Set(toggle([...k], key(c))))} />
                      <span className="w-14 text-xs text-fg-mute">Row {c.row}</span><span className="w-32 text-fg-dim">{cap(FIELD[c.field])}</span>
                      <span>{c.from ? <><s className="text-fg-mute">{c.from}</s> → </> : ''}<span className="text-ok">{c.to}</span></span>{c.kind === 'update' && <Tag tone="coral">Replaces a value</Tag>}
                    </label></li>
                  ))}
                  {fill.data.changes.length === 0 && <li className="flex items-center gap-2 text-sm text-fg-dim"><Database className="h-4 w-4" />SMARTe agrees with these rows. There is nothing to change.</li>}
                </ul>
              </Card>
            )}
          </div>
        )}
      </Outcome>
    </>
  )
}
