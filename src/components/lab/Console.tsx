import { AlertTriangle, Info, Terminal } from 'lucide-react'
import type { Ref } from 'react'
import type { OutputBlock } from '../../lib/engine/frame'

export function Console({ output, ran, height = '24rem', ref }: { output: OutputBlock[]; ran: boolean; height?: string; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="flex flex-col overflow-hidden rounded-2xl bg-[#0F1226] ring-1 ring-ink" style={{ height }} role="log" aria-label="Output" aria-live="polite">
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-xs font-semibold text-white/60">
        <Terminal size={13} /> Output
      </div>
      <div className="flex-1 space-y-2 overflow-auto p-4 font-mono text-[0.78rem] leading-relaxed text-[#E6E8F5]">
        {!ran && <p className="font-sans text-sm text-white/50">Press Run (or Ctrl+Enter). Results of show(), print() and bare expressions appear here.</p>}
        {ran && !output.length && <p className="font-sans text-sm text-white/50">The script ran but printed nothing. Add .show() or print(...) to see data.</p>}
        {output.map((o, i) =>
          o.kind === 'error' ? (
            <div key={i} className="flex gap-2 whitespace-pre-wrap rounded-lg bg-bad/20 p-2.5 text-[#FFC2CF]">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                {o.line ? <b>Line {o.line}: </b> : null}
                {o.text}
              </span>
            </div>
          ) : o.kind === 'info' ? (
            <div key={i} className="flex gap-2 text-[#9FE3C9]">
              <Info size={13} className="mt-0.5 shrink-0 opacity-60" />
              <span className="whitespace-pre-wrap">{o.text}</span>
            </div>
          ) : (
            <pre key={i} className="whitespace-pre">
              {o.text}
            </pre>
          ),
        )}
      </div>
    </div>
  )
}
