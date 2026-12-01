import { AnimatePresence, Reorder, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, Check, GripVertical, RotateCcw, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Exercise as Ex } from '../content/types'
import { pcolor } from './ui'

/** Deterministic shuffle so server/test renders are stable but the answer isn't the given order. */
function scramble<T>(arr: T[], seed: number): T[] {
  const a = [...arr]
  let s = seed + 7
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  if (a.every((x, i) => x === arr[i]) && a.length > 1) a.push(a.shift()!)
  return a
}

function Shell({ title, kind, children, onCheck, onReset, checked, score, total, remaining = 0 }: { title: string; kind: string; children: React.ReactNode; onCheck: () => void; onReset: () => void; checked: boolean; score: number; total: number; remaining?: number }) {
  const perfect = checked && score === total
  return (
    <section className="my-6 rounded-3xl bg-white p-5 ring-1 ring-line sm:p-6" aria-label={`Practice: ${title}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="rounded-full bg-p4/15 px-2.5 py-0.5 text-xs font-semibold text-p4">{kind}</span>
        <h3 className="font-display text-lg font-semibold">{title}</h3>
      </div>
      <div className="mt-4">{children}</div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" onClick={onCheck}>
          <Check size={16} /> Check
        </button>
        <button className="btn btn-ghost" onClick={onReset}>
          <RotateCcw size={15} /> Start over
        </button>
        <AnimatePresence>
          {checked && (
            <motion.span initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={`font-semibold ${perfect ? 'text-good' : 'text-ink'}`} role="status">
              {perfect ? `All ${total} correct.` : remaining > 0 ? `${remaining} still to place. ${score} of ${total - remaining} placed are correct.` : `${score} of ${total} correct. Fix the red ones and check again.`}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

/* ---------- sort into buckets: tap an item, then tap a bucket ---------- */
function SortEx({ ex, seed }: { ex: Extract<Ex, { kind: 'sort' }>; seed: number }) {
  const order = useMemo(() => scramble(ex.items.map((_, i) => i), seed), [ex, seed])
  const [place, setPlace] = useState<Record<number, number>>({})
  const [sel, setSel] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const tray = order.filter((i) => place[i] === undefined)
  const score = ex.items.filter((it, i) => place[i] === it.bucket).length
  const put = (b: number) => {
    if (sel === null) return
    setPlace((p) => ({ ...p, [sel]: b }))
    setSel(null)
    setChecked(false)
  }
  const chip = (i: number) => {
    const placed = place[i] !== undefined
    const wrong = checked && placed && place[i] !== ex.items[i].bucket
    const right = checked && placed && !wrong
    return (
      <motion.button
        layoutId={`sort-${seed}-${i}`}
        key={i}
        onClick={(e) => {
          e.stopPropagation()
          if (placed) {
            setPlace(({ [i]: _drop, ...rest }) => rest)
            setChecked(false)
          } else setSel(sel === i ? null : i)
        }}
        animate={wrong ? { x: [0, -5, 5, -3, 3, 0] } : {}}
        className={`rounded-xl px-3 py-1.5 text-left text-sm ring-2 transition-colors ${sel === i ? 'bg-ink text-white ring-ink' : right ? 'bg-good/10 ring-good' : wrong ? 'bg-bad/10 ring-bad' : 'bg-white ring-line hover:ring-ink'}`}
        aria-pressed={sel === i}
        aria-label={placed ? `${ex.items[i].text}, in ${ex.buckets[place[i]]}. Click to move back` : `${ex.items[i].text}. Click to select`}
      >
        {ex.items[i].text}
      </motion.button>
    )
  }
  return (
    <Shell title={ex.prompt} kind="Sort it" checked={checked} score={score} total={ex.items.length} remaining={tray.length} onCheck={() => setChecked(true)} onReset={() => { setPlace({}); setSel(null); setChecked(false) }}>
      <div className="flex min-h-12 flex-wrap gap-2 rounded-2xl bg-canvas p-3">
        {tray.map(chip)}
        {!tray.length && <span className="text-sm text-muted">All placed. Press Check.</span>}
      </div>
      <p className="mt-2 text-xs text-muted">{sel === null ? 'Tap an item, then tap the group it belongs to.' : 'Now tap a group.'}</p>
      <div className="mt-3 grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(ex.buckets.length, 3)}, minmax(0,1fr))` }}>
        {ex.buckets.map((b, bi) => (
          <div
            key={b}
            role="button"
            tabIndex={0}
            onClick={() => put(bi)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && put(bi)}
            className={`min-h-28 rounded-2xl border-2 p-3 transition-colors ${sel !== null ? 'cursor-pointer border-dashed border-ink bg-p5/10' : 'border-line'}`}
            aria-label={`Group: ${b}`}
          >
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: pcolor(bi) }} /> {b}
            </div>
            <div className="flex flex-wrap gap-2">{ex.items.map((_, i) => i).filter((i) => place[i] === bi).map(chip)}</div>
          </div>
        ))}
      </div>
    </Shell>
  )
}

/* ---------- put in order: drag, or use the arrow buttons ---------- */
function OrderEx({ ex, seed }: { ex: Extract<Ex, { kind: 'order' }>; seed: number }) {
  const [items, setItems] = useState(() => scramble(ex.steps, seed))
  const [checked, setChecked] = useState(false)
  const score = items.filter((s, i) => s === ex.steps[i]).length
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[i], next[j]] = [next[j], next[i]]
    setItems(next)
    setChecked(false)
  }
  return (
    <Shell title={ex.prompt} kind="Put in order" checked={checked} score={score} total={ex.steps.length} onCheck={() => setChecked(true)} onReset={() => { setItems(scramble(ex.steps, seed + 1)); setChecked(false) }}>
      <Reorder.Group axis="y" values={items} onReorder={(v) => { setItems(v); setChecked(false) }} className="space-y-2">
        {items.map((s, i) => {
          const ok = checked && s === ex.steps[i]
          const bad = checked && !ok
          return (
            <Reorder.Item key={s} value={s} className={`flex cursor-grab items-center gap-3 rounded-2xl bg-white px-3 py-2.5 ring-2 active:cursor-grabbing ${ok ? 'ring-good' : bad ? 'ring-bad' : 'ring-line'}`}>
              <GripVertical size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-canvas text-sm font-bold">{i + 1}</span>
              <span className="flex-1 text-[0.95rem]">{s}</span>
              {ok && <Check size={18} className="text-good" aria-label="correct position" />}
              {bad && <X size={18} className="text-bad" aria-label="wrong position" />}
              <span className="flex flex-col">
                <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-0.5 hover:bg-canvas disabled:opacity-25" aria-label={`Move "${s}" up`}><ArrowUp size={14} /></button>
                <button onClick={() => move(i, 1)} disabled={i === items.length - 1} className="rounded p-0.5 hover:bg-canvas disabled:opacity-25" aria-label={`Move "${s}" down`}><ArrowDown size={14} /></button>
              </span>
            </Reorder.Item>
          )
        })}
      </Reorder.Group>
    </Shell>
  )
}

/* ---------- match pairs: tap a left card, then a right card ---------- */
function MatchEx({ ex, seed }: { ex: Extract<Ex, { kind: 'match' }>; seed: number }) {
  const rights = useMemo(() => scramble(ex.pairs.map((_, i) => i), seed), [ex, seed])
  const [links, setLinks] = useState<Record<number, number>>({}) // left index -> right pair index
  const [selL, setSelL] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const score = ex.pairs.filter((_, i) => links[i] === i).length
  const linkedRight = (r: number) => Object.entries(links).find(([, v]) => v === r)?.[0]
  const pick = (r: number) => {
    if (selL === null) return
    setLinks((l) => {
      const next = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== r)) as Record<number, number>
      next[selL] = r
      return next
    })
    setSelL(null)
    setChecked(false)
  }
  return (
    <Shell title={ex.prompt} kind="Match" checked={checked} score={score} total={ex.pairs.length} remaining={ex.pairs.length - Object.keys(links).length} onCheck={() => setChecked(true)} onReset={() => { setLinks({}); setSelL(null); setChecked(false) }}>
      <div className="grid gap-3 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
        <div className="space-y-2">
          {ex.pairs.map((p, i) => {
            const linked = links[i] !== undefined
            const state = checked && linked ? (links[i] === i ? 'ok' : 'bad') : null
            return (
              <button key={i} onClick={() => setSelL(selL === i ? null : i)} aria-pressed={selL === i} className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold ring-2 ${selL === i ? 'bg-ink text-white ring-ink' : state === 'ok' ? 'bg-good/10 ring-good' : state === 'bad' ? 'bg-bad/10 ring-bad' : 'bg-white ring-line hover:ring-ink'}`}>
                <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: linked ? pcolor(i) : 'var(--color-line)' }} />
                {p.left}
              </button>
            )
          })}
        </div>
        <div className="space-y-2">
          {rights.map((r) => {
            const owner = linkedRight(r)
            return (
              <motion.button key={r} layout onClick={() => pick(r)} className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm ring-2 ${selL !== null ? 'ring-dashed bg-p5/10 ring-ink/40 hover:ring-ink' : 'bg-canvas ring-transparent'}`}>
                <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: owner !== undefined ? pcolor(Number(owner)) : 'var(--color-line)' }} />
                {ex.pairs[r].right}
              </motion.button>
            )
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">{selL === null ? 'Tap a term on the left, then its match on the right.' : `Now pick the match for "${ex.pairs[selL].left}".`}</p>
    </Shell>
  )
}

export function Exercise({ ex, seed = 1 }: { ex: Ex; seed?: number }) {
  if (ex.kind === 'sort') return <SortEx ex={ex} seed={seed} />
  if (ex.kind === 'order') return <OrderEx ex={ex} seed={seed} />
  return <MatchEx ex={ex} seed={seed} />
}
