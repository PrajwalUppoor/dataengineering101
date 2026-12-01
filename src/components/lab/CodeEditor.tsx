import { useRef } from 'react'
import { highlight } from '../ui'

/** Lightweight code editor: a transparent textarea over a highlighted <pre>. Ctrl/⌘+Enter runs. */
export function CodeEditor({ value, onChange, onRun, errorLine, height = '24rem', label = 'PySpark script' }: { value: string; onChange: (v: string) => void; onRun?: () => void; errorLine?: number; height?: string; label?: string }) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const pre = useRef<HTMLPreElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const lines = value.split('\n')
  const sync = () => {
    if (!ta.current) return
    if (pre.current) {
      pre.current.scrollTop = ta.current.scrollTop
      pre.current.scrollLeft = ta.current.scrollLeft
    }
    if (gutter.current) gutter.current.scrollTop = ta.current.scrollTop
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
      const next = value.slice(0, a) + '    ' + value.slice(b)
      onChange(next)
      requestAnimationFrame(() => el.setSelectionRange(a + 4, a + 4))
    }
  }
  const shared = 'm-0 whitespace-pre p-4 font-mono text-[0.82rem] leading-[1.6rem]'
  return (
    <div className="flex overflow-hidden rounded-2xl bg-ink ring-1 ring-ink" style={{ height }}>
      <div ref={gutter} className="w-11 shrink-0 select-none overflow-hidden border-r border-white/10 py-4 text-right font-mono text-[0.75rem] leading-[1.6rem] text-[#6E74A3]" aria-hidden="true">
        {lines.map((_, i) => (
          <div key={i} className={`pr-2 ${errorLine === i + 1 ? 'bg-bad/40 text-white' : ''}`}>
            {i + 1}
          </div>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <pre ref={pre} className={`${shared} pointer-events-none absolute inset-0 overflow-hidden text-[#E6E8F5]`} aria-hidden="true">
          {lines.map((l, i) => (
            <div key={i} className={errorLine === i + 1 ? '-mx-4 bg-bad/25 px-4' : ''}>
              {l ? highlight(l) : ' '}
            </div>
          ))}
        </pre>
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
          className={`${shared} absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent text-transparent caret-white outline-none selection:bg-white/25`}
        />
      </div>
    </div>
  )
}
