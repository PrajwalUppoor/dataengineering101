import { useRef } from 'react'
import { highlight } from '../ui'

/**
 * Lightweight code editor: a transparent textarea over a highlighted copy of the code.
 * Long lines wrap (so nothing is hidden sideways); line numbers sit on each logical line.
 * Ctrl/⌘+Enter runs, Tab inserts four spaces.
 */
export function CodeEditor({ value, onChange, onRun, errorLine, height = '24rem', label = 'PySpark script' }: { value: string; onChange: (v: string) => void; onRun?: () => void; errorLine?: number; height?: string; label?: string }) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const lines = value.split('\n')
  const sync = () => {
    if (ta.current && view.current) view.current.scrollTop = ta.current.scrollTop
  }
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      onRun?.()
      return
    }
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault()
      const el = e.currentTarget
      const { selectionStart: a, selectionEnd: b } = el
      onChange(value.slice(0, a) + '    ' + value.slice(b))
      requestAnimationFrame(() => el.setSelectionRange(a + 4, a + 4))
    }
  }
  // identical text metrics on both layers keep the caret aligned with the highlighted text
  const text = 'font-mono text-[0.82rem] leading-[1.6rem] whitespace-pre-wrap break-words [overflow-wrap:anywhere] [tab-size:4]'
  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl bg-ink ring-1 ring-ink" style={{ height }}>
      <div ref={view} className="pointer-events-none absolute inset-0 overflow-hidden py-4 pr-4 [scrollbar-gutter:stable]" aria-hidden="true">
        {lines.map((l, i) => (
          <div key={i} className={`flex ${errorLine === i + 1 ? 'bg-bad/25' : ''}`}>
            <span className={`w-12 shrink-0 select-none pr-3 text-right font-mono text-[0.75rem] leading-[1.6rem] ${errorLine === i + 1 ? 'text-white' : 'text-[#6E74A3]'}`}>{i + 1}</span>
            <span className={`min-w-0 flex-1 text-[#E6E8F5] ${text}`}>{l ? highlight(l) : ' '}</span>
          </div>
        ))}
        <div className="h-8" />
      </div>
      <textarea
        ref={ta}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={sync}
        onKeyDown={onKey}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label={label}
        className={`absolute inset-0 h-full w-full resize-none overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] bg-transparent py-4 pl-12 pr-4 text-transparent caret-white outline-none selection:bg-white/25 focus-visible:ring-2 focus-visible:ring-p1 ${text}`}
      />
    </div>
  )
}
