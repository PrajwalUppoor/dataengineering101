import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { Check, RotateCcw, Shuffle, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { modules, trackOf } from '../content'
import { shuffle } from '../lib/music'
import { BOX_DAYS, isDue, progress, useProgress } from '../lib/progress'
import { Bar } from '../components/ui'

interface Entry {
  id: string
  front: string
  back: string
  num: number
  title: string
  color: string
}

const ALL: Entry[] = modules.flatMap((m) =>
  m.flashcards.map((c, i) => ({ id: `${m.num}-${i}`, front: c.front, back: c.back, num: m.num, title: m.title, color: trackOf(m.num).color })),
)

function SwipeCard({ e, flipped, onFlip, onAnswer }: { e: Entry; flipped: boolean; onFlip: () => void; onAnswer: (knew: boolean) => void }) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-220, 220], [-12, 12])
  const good = useTransform(x, [20, 140], [0, 1])
  const bad = useTransform(x, [-140, -20], [1, 0])
  const onEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 120) onAnswer(true)
    else if (info.offset.x < -120) onAnswer(false)
  }
  return (
    <motion.div
      className="perspective absolute inset-0 cursor-grab active:cursor-grabbing"
      style={{ x, rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={onEnd}
      initial={{ scale: 0.92, opacity: 0, y: 30 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ x: x.get() >= 0 ? 400 : -400, opacity: 0, transition: { duration: 0.25 } }}
    >
      <button onClick={onFlip} className="block h-full w-full text-left" aria-label={flipped ? `Answer: ${e.back}. Press 1 for again, 2 for got it` : `Question: ${e.front}. Press space to reveal`}>
        <motion.div className="preserve-3d relative h-full w-full" animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: 'spring', stiffness: 220, damping: 22 }}>
          <div className="backface-hidden absolute inset-0 flex flex-col rounded-[28px] bg-white p-7 shadow-[0_20px_60px_-25px_rgba(27,31,59,0.35)] ring-1 ring-line">
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: e.color }} />
              {e.num}. {e.title}
            </div>
            <div className="flex flex-1 items-center">
              <p className="font-display text-[clamp(1.5rem,3.5vw,2.2rem)] font-bold leading-tight">{e.front}</p>
            </div>
            <p className="text-sm text-muted">Tap or press space to reveal</p>
          </div>
          <div className="backface-hidden absolute inset-0 flex flex-col rounded-[28px] bg-ink p-7 text-white" style={{ transform: 'rotateY(180deg)' }}>
            <div className="text-sm text-white/55">From the notes</div>
            <div className="flex flex-1 items-center overflow-y-auto">
              <p className="text-[clamp(1.15rem,2.6vw,1.55rem)] leading-snug">{e.back}</p>
            </div>
            <p className="text-sm text-white/55">Swipe right if you knew it, left to see it again</p>
          </div>
        </motion.div>
      </button>
      <motion.span style={{ opacity: good }} className="pointer-events-none absolute right-6 top-6 rounded-full bg-good px-3 py-1 text-sm font-bold text-white">
        Got it
      </motion.span>
      <motion.span style={{ opacity: bad }} className="pointer-events-none absolute left-6 top-6 rounded-full bg-bad px-3 py-1 text-sm font-bold text-white">
        Again
      </motion.span>
    </motion.div>
  )
}

export default function Flashcards() {
  const [params, setParams] = useSearchParams()
  const p = useProgress()
  const mod = Number(params.get('m')) || 0
  const [mode, setMode] = useState<'due' | 'all'>('due')
  const [seed, setSeed] = useState(0)
  const [pos, setPos] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [session, setSession] = useState({ knew: 0, again: 0 })

  const deck = useMemo(() => {
    const pool = ALL.filter((e) => !mod || e.num === mod)
    const chosen = mode === 'due' ? pool.filter((e) => isDue(progress.get().cards[e.id])) : pool
    return seed ? shuffle(chosen) : chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod, mode, seed])

  useEffect(() => {
    setPos(0)
    setFlipped(false)
    setSession({ knew: 0, again: 0 })
  }, [deck])

  const current = deck[pos]
  const answer = useCallback(
    (knew: boolean) => {
      if (!current) return
      progress.reviewCard(current.id, knew)
      setSession((s) => ({ knew: s.knew + (knew ? 1 : 0), again: s.again + (knew ? 0 : 1) }))
      setFlipped(false)
      setPos((x) => x + 1)
    },
    [current],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'SELECT') return
      if (e.key === ' ') {
        e.preventDefault()
        setFlipped((f) => !f)
      }
      if (e.key === '1' || e.key === 'ArrowLeft') answer(false)
      if (e.key === '2' || e.key === 'ArrowRight') answer(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answer])

  const mastered = ALL.filter((e) => (p.cards[e.id]?.box ?? 0) >= BOX_DAYS.length).length

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2.2rem,5vw,3.2rem)] font-extrabold">Flashcards</h1>
          <p className="mt-1 text-muted">
            {mastered} of {ALL.length} cards mastered. Cards you know come back less often.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="deck">
          Deck
        </label>
        <select
          id="deck"
          value={mod}
          onChange={(e) => setParams(e.target.value === '0' ? {} : { m: e.target.value })}
          className="h-10 w-full max-w-full rounded-full bg-white px-4 text-sm ring-1 ring-line sm:w-auto"
        >
          <option value={0}>All lessons ({ALL.length} cards)</option>
          {modules.map((m) => (
            <option key={m.num} value={m.num}>
              {m.num}. {m.title} ({m.flashcards.length})
            </option>
          ))}
        </select>
        <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-line" role="radiogroup" aria-label="Which cards">
          {(['due', 'all'] as const).map((v) => (
            <button key={v} role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={`rounded-full px-3 py-1 text-sm ${mode === v ? 'bg-ink text-white' : 'text-muted'}`}>
              {v === 'due' ? 'Due now' : 'Every card'}
            </button>
          ))}
        </div>
        <button className="btn btn-ghost !py-2" onClick={() => setSeed((s) => s + 1)}>
          <Shuffle size={15} /> Shuffle
        </button>
      </div>

      <div className="mt-6">
        <Bar value={deck.length ? pos / deck.length : 1} label="Deck progress" color="var(--color-p3)" />
        <div className="mt-1.5 flex justify-between text-sm text-muted">
          <span>
            {Math.min(pos + 1, deck.length)} / {deck.length}
          </span>
          <span>
            <span className="text-good">{session.knew} knew</span> · <span className="text-bad">{session.again} again</span>
          </span>
        </div>
      </div>

      <div className="relative mt-6 h-[22rem] sm:h-[24rem]">
        <AnimatePresence>
          {current && <SwipeCard key={current.id + pos} e={current} flipped={flipped} onFlip={() => setFlipped((f) => !f)} onAnswer={answer} />}
        </AnimatePresence>
        {!current && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="grid h-full place-items-center rounded-[28px] bg-white p-8 text-center ring-1 ring-line">
            <div>
              <p className="font-display text-3xl font-bold">{deck.length ? 'Deck finished' : 'Nothing due here'}</p>
              <p className="mt-2 text-muted">
                {deck.length ? `You knew ${session.knew} of ${deck.length}. Missed cards will come back first.` : 'Every card in this deck is scheduled for later. Review them all anyway, or pick another lesson.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button className="btn btn-primary" onClick={() => { setMode('all'); setSeed((s) => s + 1) }}>
                  <RotateCcw size={16} /> Review every card
                </button>
                {mod > 0 && (
                  <Link className="btn btn-ghost" to={`/quiz/${modules.find((m) => m.num === mod)!.slug}`}>
                    Take this lesson's quiz
                  </Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {current && (
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn bg-bad/10 !px-6 text-bad hover:bg-bad/20" onClick={() => answer(false)}>
            <X size={17} /> Again <kbd className="ml-1 text-xs opacity-60">1</kbd>
          </button>
          <button className="btn bg-good/10 !px-6 text-good hover:bg-good/20" onClick={() => answer(true)}>
            <Check size={17} /> Got it <kbd className="ml-1 text-xs opacity-60">2</kbd>
          </button>
        </div>
      )}
    </div>
  )
}
