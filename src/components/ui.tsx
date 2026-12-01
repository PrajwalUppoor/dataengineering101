import { FileText } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Table } from '../content/types'

export const PCOLORS = ['var(--color-p1)', 'var(--color-p2)', 'var(--color-p3)', 'var(--color-p4)', 'var(--color-p5)']
export const pcolor = (i: number) => PCOLORS[((i % PCOLORS.length) + PCOLORS.length) % PCOLORS.length]

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-ink)" />
      <rect x="6" y="7" width="8" height="8" rx="2" fill="var(--color-p1)" />
      <rect x="18" y="7" width="8" height="8" rx="2" fill="var(--color-p2)" />
      <rect x="6" y="17" width="8" height="8" rx="2" fill="var(--color-p3)" />
      <rect x="18" y="17" width="8" height="8" rx="2" fill="var(--color-p4)" />
    </svg>
  )
}

export function SourceBadge({ file }: { file: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[0.8rem] text-muted ring-1 ring-line" title="Everything in this lesson is quoted from this course document">
      <FileText size={14} aria-hidden="true" />
      From {file.replace(/_/g, ' ').replace(/\.pdf$/, '').replace(/\s+/g, ' ').trim()}
    </span>
  )
}

export function CodeBlock({ code }: { code: string }) {
  const lines = code.split('\n')
  return (
    <pre className="overflow-x-auto rounded-2xl bg-ink p-5 text-[0.85rem] leading-relaxed text-[#E6E8F5]">
      <code>
        {lines.map((l, i) => (
          <span key={i} className="block">
            <span className="mr-4 inline-block w-5 select-none text-right text-[#6E74A3]">{i + 1}</span>
            {highlight(l)}
          </span>
        ))}
      </code>
    </pre>
  )
}

/** Tiny highlighter: comments, strings, numbers and Python keywords. Enough to make code scannable. */
export function highlight(line: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(#.*$|--.*$)|("[^"]*"?|'[^']*'?)|(\b\d+(?:\.\d+)?\b)|(\b(?:from|import|as|True|False|None|and|or|not|in)\b)/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index))
    const color = m[1] ? '#8A90BE' : m[2] ? '#9FE3C9' : m[3] ? '#FFC79A' : '#F79AC0'
    out.push(
      <span key={k++} style={{ color, fontStyle: m[1] ? 'italic' : undefined }}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < line.length) out.push(line.slice(last))
  return out
}

export function DataTable({ table }: { table: Table }) {
  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
      <table className="w-full border-collapse bg-white text-left text-[0.95rem]">
        <thead>
          <tr className="bg-canvas">
            {table.head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => (
                <td key={j} className={`px-4 py-2.5 align-top ${j === 0 ? 'font-medium' : 'text-ink/80'}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Bar({ value, color = 'var(--color-p1)', label }: { value: number; color?: string; label: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, value * 100)}%`, background: color }} />
    </div>
  )
}
