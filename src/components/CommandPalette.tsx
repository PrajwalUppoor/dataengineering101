import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Layers, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { modules } from '../content'

interface Hit {
  kind: 'lesson' | 'point' | 'card'
  title: string
  detail: string
  to: string
}

const index: Hit[] = modules.flatMap((m) => [
  { kind: 'lesson' as const, title: `${m.num}. ${m.title}`, detail: m.summary, to: `/learn/${m.slug}` },
  ...m.sections.flatMap((s, si) =>
    s.points.map((p) => ({ kind: 'point' as const, title: p, detail: `${m.title} › ${s.heading}`, to: `/learn/${m.slug}#s${si}` })),
  ),
  ...m.flashcards.map((f) => ({ kind: 'card' as const, title: f.front, detail: f.back, to: `/flashcards?m=${m.num}` })),
])

export function search(q: string, limit = 12): Hit[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  const scored = index
    .map((h) => {
      const hay = `${h.title} ${h.detail}`.toLowerCase()
      if (!terms.every((t) => hay.includes(t))) return null
      const score = (h.kind === 'lesson' ? 3 : h.kind === 'card' ? 2 : 1) + (h.title.toLowerCase().includes(terms[0]) ? 2 : 0)
      return { h, score }
    })
    .filter(Boolean) as { h: Hit; score: number }[]
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.h)
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const nav = useNavigate()
  const hits = useMemo(() => search(q), [q])

  useEffect(() => {
    if (open) {
      setQ('')
      setSel(0)
      setTimeout(() => input.current?.focus(), 10)
    }
  }, [open])

  const go = (h: Hit) => {
    onClose()
    nav(h.to)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-ink/40 px-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search the course"
            initial={{ y: -12, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -8, scale: 0.98 }}
            className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search size={18} className="text-muted" aria-hidden="true" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setSel(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onClose()
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setSel((s) => Math.min(s + 1, hits.length - 1))
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setSel((s) => Math.max(s - 1, 0))
                  }
                  if (e.key === 'Enter' && hits[sel]) go(hits[sel])
                }}
                placeholder="Search lessons, facts and flashcards"
                className="h-14 flex-1 bg-transparent text-base outline-none"
                aria-label="Search"
              />
              <kbd className="rounded-md bg-canvas px-2 py-0.5 text-xs text-muted">Esc</kbd>
            </div>
            <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label="Results">
              {q && !hits.length && <li className="p-6 text-center text-muted">Nothing matches "{q}". Try a shorter word, like "shuffle".</li>}
              {!q && <li className="p-6 text-center text-muted">Type a term such as partition, broadcast or Delta.</li>}
              {hits.map((h, i) => (
                <li key={i} role="option" aria-selected={i === sel}>
                  <button
                    onMouseEnter={() => setSel(i)}
                    onClick={() => go(h)}
                    className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left ${i === sel ? 'bg-canvas' : ''}`}
                  >
                    <span className="mt-1 text-muted">{h.kind === 'card' ? <Layers size={16} /> : <BookOpen size={16} />}</span>
                    <span className="min-w-0">
                      <span className="line-clamp-1 font-medium">{h.title}</span>
                      <span className="line-clamp-1 text-sm text-muted">{h.detail}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
