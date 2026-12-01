import { ChevronDown, Database, Plus } from 'lucide-react'
import { useState } from 'react'
import { datasets } from '../../lib/engine/data'
import { fmtValue } from '../../lib/engine/frame'
import { fmtMB } from '../../lib/engine/twin'

export function readSnippet(name: string) {
  const d = datasets().find((x) => x.name === name)!
  const v = name === 'employee' ? 'employee_df' : name === 'dept' ? 'dept_df' : name
  if (d.format === 'csv') return `${v} = spark.read.csv("${d.path}", header=True, inferSchema=True)`
  return `${v} = spark.read.${d.format}("${d.path}")`
}

export function DatasetBrowser({ onInsert }: { onInsert?: (code: string) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-line" aria-label="Datasets">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Database size={15} /> Datasets
      </div>
      <ul className="space-y-1">
        {datasets().map((d) => (
          <li key={d.name} className="rounded-xl ring-1 ring-transparent hover:ring-line">
            <div className="flex items-center gap-2 px-2 py-1.5">
              <button onClick={() => setOpen(open === d.name ? null : d.name)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open === d.name}>
                <ChevronDown size={14} className={`shrink-0 transition-transform ${open === d.name ? '' : '-rotate-90'}`} />
                <span className="truncate text-sm font-medium">{d.title}</span>
                <span className="ml-auto shrink-0 text-xs text-muted">
                  {fmtMB(d.virtualMB)}
                  {d.files > 1 ? ` · ${d.files} files` : ''}
                </span>
              </button>
              {onInsert && (
                <button onClick={() => onInsert(readSnippet(d.name))} className="rounded-full p-1 text-muted hover:bg-canvas hover:text-ink" aria-label={`Insert code to read ${d.title}`} title="Insert read code">
                  <Plus size={14} />
                </button>
              )}
            </div>
            {open === d.name && (
              <div className="px-2 pb-3">
                <p className="text-xs text-muted">{d.description}</p>
                <p className="mt-1 font-mono text-[0.7rem]">{d.path}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {d.schema.map((f) => (
                    <span key={f.name} className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[0.68rem]">
                      {f.name}: <span className="text-muted">{f.type}</span>
                    </span>
                  ))}
                </div>
                <div className="mt-2 overflow-x-auto rounded-lg ring-1 ring-line">
                  <table className="w-full text-left font-mono text-[0.68rem]">
                    <tbody>
                      {d.rows.slice(0, 3).map((r, i) => (
                        <tr key={i} className="border-t border-line first:border-0">
                          {d.schema.map((f) => (
                            <td key={f.name} className="whitespace-nowrap px-1.5 py-0.5">
                              {fmtValue(r[f.name])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-[0.68rem] text-muted">{d.rows.length} sample rows · {d.source}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
