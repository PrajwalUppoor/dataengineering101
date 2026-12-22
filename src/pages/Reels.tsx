import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Bookmark, ChevronDown, ChevronUp, Loader2, Music2, Pause, Play, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { modules, trackOf } from '../content'
import { MOODS } from '../lib/music'
import { progress, useProgress } from '../lib/progress'
import { Equalizer } from '../components/MiniPlayer'
import { useMusic } from '../components/MusicProvider'
import { pcolor } from '../components/ui'

interface ReelItem {
  id: string
  hook: string
  lines: string[]
  num: number
  slug: string
  title: string
  color: string
}

const REELS: ReelItem[] = modules.flatMap((m) =>
  m.reels.map((r, i) => ({ id: `${m.num}-${i}`, hook: r.hook, lines: r.lines, num: m.num, slug: m.slug, title: m.title, color: trackOf(m.num).color })),
)

const LINE_MS = 2300

function Floaters({ color, seed }: { color: string; seed: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => {
        const left = ((seed * 37 + i * 53) % 90) + 3
        const size = 14 + ((seed + i * 7) % 4) * 10
        return (
          <motion.span
            key={i}
            className="absolute rounded-[22%]"
            style={{ left: `${left}%`, width: size, height: size, background: i % 3 === 0 ? color : pcolor(i + seed), opacity: 0.16 }}
            initial={{ y: '110vh', rotate: 0 }}
            animate={{ y: '-20vh', rotate: 180 }}
            transition={{ duration: 14 + (i % 5) * 3, repeat: Infinity, delay: -i * 2.1, ease: 'linear' }}
          />
        )
      })}
    </div>
  )
}

function Reel({ r, index, active, onDone, saved }: { r: ReelItem; index: number; active: boolean; onDone: () => void; saved: boolean }) {
  const [shown, setShown] = useState(0)
  const [paused, setPaused] = useState(false)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    if (!active) {
      setShown(0)
      setPaused(false)
      return
    }
    if (paused) return
    if (shown < r.lines.length) {
      const t = setTimeout(() => setShown((s) => s + 1), shown === 0 ? 900 : LINE_MS)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => doneRef.current(), 3200)
    return () => clearTimeout(t)
  }, [active, shown, paused, r.lines.length])

  const words = r.hook.split(' ')
  // wordy reels use smaller type, sized by height too: a reel cannot scroll
  const dense = r.hook.length + r.lines.join(' ').length > 200
  return (
    <section className="relative flex h-dvh snap-start snap-always items-center justify-center overflow-hidden" aria-label={`Reel ${index + 1}: ${r.hook}`} aria-current={active ? 'true' : undefined}>
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 80% at 20% 0%, ${r.color}55 0%, transparent 55%), radial-gradient(90% 70% at 100% 100%, ${pcolor(r.num)}40 0%, transparent 60%), #10132b` }} />
      {active && <Floaters color={r.color} seed={r.num + index} />}

      <div className="absolute inset-x-4 top-16 z-10 flex gap-1 sm:inset-x-auto sm:left-1/2 sm:w-[26rem] sm:-translate-x-1/2">
        {r.lines.map((_, i) => (
          <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
            <motion.div className="h-full bg-white" initial={false} animate={{ width: active && i < shown ? '100%' : '0%' }} transition={{ duration: active && i === shown - 1 ? 0.5 : 0 }} />
          </div>
        ))}
      </div>

      <button
        className="relative z-10 flex h-full w-full max-w-xl flex-col justify-center px-7 pb-32 pt-20 text-left sm:px-10"
        onClick={() => setPaused((p) => !p)}
        aria-label={paused ? 'Resume reel' : 'Pause reel'}
      >
        <div className="mb-5 flex items-center gap-2 text-sm text-white/70">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: r.color }} />
          Lesson {r.num}: {r.title}
        </div>
        <h2 className={`font-display font-extrabold leading-[0.98] text-white ${dense ? 'text-[clamp(1.6rem,min(7vw,5.5vh),3rem)]' : 'text-[clamp(2rem,min(8vw,9vh),4.2rem)]'}`}>
          {words.map((w, i) => (
            <motion.span key={`${active}-${i}`} className="mr-[0.25em] inline-block" initial={{ y: 40, opacity: 0, rotate: 4 }} animate={active ? { y: 0, opacity: 1, rotate: 0 } : { opacity: 0.3 }} transition={{ delay: 0.08 * i, type: 'spring', stiffness: 260, damping: 20 }}>
              {w}
            </motion.span>
          ))}
        </h2>
        <ul className={dense ? 'mt-4 space-y-2' : 'mt-8 space-y-3'}>
          <AnimatePresence>
            {r.lines.slice(0, active ? shown : 0).map((l, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -24, filter: 'blur(6px)' }}
                animate={{ opacity: i === shown - 1 ? 1 : 0.55, x: 0, filter: 'blur(0px)' }}
                transition={{ type: 'spring', stiffness: 200, damping: 22 }}
                className={`flex gap-3 leading-snug text-white ${dense ? 'text-[clamp(0.9rem,min(3.4vw,2.5vh),1.2rem)]' : 'text-[clamp(1.05rem,min(3.4vw,3vh),1.35rem)]'}`}
              >
                <span className="mt-[0.45em] h-2 w-2 shrink-0 rounded-[2px]" style={{ background: pcolor(i + r.num) }} />
                {l}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <AnimatePresence>{paused && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm text-white"><Pause size={14} /> Paused</motion.span>}</AnimatePresence>
      </button>

      <div className="absolute bottom-28 right-3 z-20 flex flex-col items-center gap-5 text-white sm:right-[max(1rem,calc(50%-19rem))]">
        <button onClick={() => progress.toggleReel(r.id)} className="flex flex-col items-center gap-1 text-xs" aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save reel'}>
          <motion.span whileTap={{ scale: 1.3 }} className={`grid h-12 w-12 place-items-center rounded-full ${saved ? 'bg-p5 text-ink' : 'bg-white/15'}`}>
            <Bookmark size={21} fill={saved ? 'currentColor' : 'none'} />
          </motion.span>
          {saved ? 'Saved' : 'Save'}
        </button>
        <Link to={`/learn/${r.slug}`} className="flex flex-col items-center gap-1 text-xs" aria-label="Open the full lesson">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-white/15">
            <BookOpen size={21} />
          </span>
          Lesson
        </Link>
      </div>
    </section>
  )
}

export default function Reels() {
  const [params] = useSearchParams()
  const p = useProgress()
  const music = useMusic()
  const [started, setStarted] = useState(false)
  const [active, setActive] = useState(0)
  const [auto, setAuto] = useState(true)
  const [onlySaved, setOnlySaved] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const list = useMemo(() => (onlySaved ? REELS.filter((r) => p.savedReels.includes(r.id)) : REELS), [onlySaved, p.savedReels])

  useEffect(() => {
    const m = Number(params.get('m'))
    if (!m || !box.current) return
    const idx = REELS.findIndex((r) => r.num === m)
    if (idx > 0) box.current.children[idx]?.scrollIntoView()
  }, [params])

  useEffect(() => {
    const root = box.current
    if (!root) return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))),
      { root, threshold: 0.6 },
    )
    Array.from(root.children).forEach((c) => io.observe(c))
    return () => io.disconnect()
  }, [list])

  const goto = useCallback((i: number) => {
    const root = box.current
    if (!root) return
    const target = root.children[Math.max(0, Math.min(i, root.children.length - 1))] as HTMLElement | undefined
    target?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault()
        goto(active + 1)
      }
      if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault()
        goto(active - 1)
      }
      if (e.key === 'm') music.toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, goto, music])

  const start = (withMusic: boolean) => {
    setStarted(true)
    if (withMusic) void music.play()
  }

  return (
    <div className="fixed inset-0 bg-[#10132b] text-white">
      <div className="absolute inset-x-0 top-0 z-30 flex items-center gap-2 px-3 py-3 sm:px-5">
        <Link to="/" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close reels">
          <X size={20} />
        </Link>
        <span className="font-display text-lg font-bold">Reels</span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setOnlySaved((s) => !s)} aria-pressed={onlySaved} className={`h-9 rounded-full px-3 text-sm ${onlySaved ? 'bg-white text-ink' : 'bg-white/10'}`}>
            Saved ({p.savedReels.length})
          </button>
          <button onClick={() => setAuto((a) => !a)} aria-pressed={auto} className={`h-9 rounded-full px-3 text-sm ${auto ? 'bg-white text-ink' : 'bg-white/10'}`}>
            Auto-scroll
          </button>
        </div>
      </div>

      <div ref={box} className="scrollbar-none h-dvh snap-y snap-mandatory overflow-y-scroll">
        {list.length === 0 && (
          <div className="grid h-dvh place-items-center px-8 text-center">
            <div>
              <p className="font-display text-3xl font-bold">No saved reels yet</p>
              <p className="mt-2 text-white/70">Tap Save on any reel to keep it here for quick revision.</p>
              <button className="btn mt-5 bg-white text-ink" onClick={() => setOnlySaved(false)}>
                Show all reels
              </button>
            </div>
          </div>
        )}
        {list.map((r, i) => (
          <div key={r.id} data-i={i}>
            <Reel r={r} index={i} active={started && i === active} saved={p.savedReels.includes(r.id)} onDone={() => auto && i < list.length - 1 && goto(i + 1)} />
          </div>
        ))}
      </div>

      <div className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-2 sm:flex">
        <button onClick={() => goto(active - 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Previous reel">
          <ChevronUp size={20} />
        </button>
        <button onClick={() => goto(active + 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Next reel">
          <ChevronDown size={20} />
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/60 to-transparent px-3 pb-4 pt-10 sm:px-5">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <motion.div animate={music.playing ? { rotate: 360 } : { rotate: 0 }} transition={music.playing ? { duration: 6, repeat: Infinity, ease: 'linear' } : {}} className="h-11 w-11 shrink-0 overflow-hidden rounded-full ring-2 ring-white/30">
            {music.current?.image ? <img src={music.current.image} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center bg-white/10"><Music2 size={18} /></span>}
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {music.playing && <Equalizer on color="#F2C14E" />}
              <span className="truncate">{music.loading ? 'Waking up the music server…' : (music.current?.title ?? 'Music is off')}</span>
            </div>
            <div className="truncate text-xs text-white/60">{music.error ?? music.current?.artist ?? 'Tap play for study music'}</div>
          </div>
          <select value={music.mood.id} onChange={(e) => music.setMood(e.target.value)} className="h-9 rounded-full bg-white/10 px-2 text-sm text-white" aria-label="Music mood">
            {MOODS.map((m) => (
              <option key={m.id} value={m.id} className="text-ink">
                {m.label}
              </option>
            ))}
          </select>
          <button onClick={music.toggle} className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink" aria-label={music.playing ? 'Pause music' : 'Play music'}>
            {music.loading ? <Loader2 size={18} className="animate-spin" /> : music.playing ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button onClick={music.next} className="grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Next song">
            <SkipForward size={18} />
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-white/45">
          {list.length ? `${Math.min(active + 1, list.length)} / ${list.length}` : ''} · Swipe or use ↑ ↓ · M toggles music
        </p>
      </div>

      <AnimatePresence>
        {!started && (
          <motion.div className="absolute inset-0 z-40 grid place-items-center bg-[#10132b]/80 px-6 backdrop-blur" exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="max-w-sm text-center">
              <div className="mx-auto flex w-fit gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <motion.span key={i} className="h-5 w-5 rounded-md" style={{ background: pcolor(i) }} animate={{ y: [0, -10, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.12 }} />
                ))}
              </div>
              <h1 className="mt-6 font-display text-4xl font-extrabold">{REELS.length} reels, one idea each</h1>
              <p className="mt-3 text-white/70">Each reel reveals lines straight from the course and research notes. Swipe up for the next one.</p>
              <button onClick={() => start(true)} className="btn mt-7 w-full justify-center bg-white !py-3 text-base text-ink">
                <Play size={18} /> Start with music
              </button>
              <button onClick={() => start(false)} className="mt-3 text-sm text-white/70 underline-offset-4 hover:underline">
                Start without music
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
