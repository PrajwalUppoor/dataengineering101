import { motion } from 'framer-motion'
import { Check, Clapperboard, Cpu, FlaskConical, Layers, ListChecks, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { modules, tracks } from '../content'
import { hdfsBlocks } from '../lib/calc'
import { isDue, useProgress } from '../lib/progress'
import { Bar, pcolor } from '../components/ui'

function HeroPipeline() {
  const [stage, setStage] = useState(0)
  const [run, setRun] = useState(0)
  const blocks = hdfsBlocks(300)
  useEffect(() => {
    setStage(0)
    const timers = [700, 1700, 2700, 3700].map((t, i) => setTimeout(() => setStage(i + 1), t))
    return () => timers.forEach(clearTimeout)
  }, [run])
  const captions = ['orders.csv lands in storage', 'Split into 128 MB blocks', 'Read as 3 partitions', 'Each partition becomes a task', 'Tasks run in parallel on cores']
  return (
    <div className="relative rounded-[28px] bg-ink p-5 text-white sm:p-7" aria-label="Animation: a 300 MB file becomes blocks, partitions and parallel tasks">
      <div className="flex items-center justify-between">
        <motion.p key={stage} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="font-display text-lg font-semibold" aria-live="polite">
          {captions[stage]}
        </motion.p>
        <button onClick={() => setRun((r) => r + 1)} className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Replay animation">
          <RotateCcw size={16} />
        </button>
      </div>

      <div className="mt-6 h-12">
        <div className="flex h-full gap-1.5">
          {blocks.map((b, i) => (
            <motion.div
              key={`${run}-${i}`}
              className="grid place-items-center rounded-xl text-sm font-semibold"
              style={{ flexGrow: b, background: stage === 0 ? 'rgba(255,255,255,0.14)' : pcolor(i) }}
              animate={{ marginRight: stage >= 1 ? 10 : 0, y: stage >= 2 ? [0, -6, 0] : 0 }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
            >
              {stage === 0 ? (i === 1 ? '300 MB' : '') : `${b} MB`}
            </motion.div>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {blocks.map((_, i) => (
          <motion.div
            key={`${run}-p${i}`}
            className="grid h-12 place-items-center rounded-xl border-2 border-dashed text-sm font-semibold"
            style={{ borderColor: stage >= 2 ? pcolor(i) : 'rgba(255,255,255,0.15)' }}
            animate={{ opacity: stage >= 2 ? 1 : 0.35 }}
          >
            {stage >= 3 ? `Task ${i + 1}` : `Partition ${i + 1}`}
          </motion.div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        {[0, 1].map((e) => (
          <div key={e} className="rounded-2xl bg-white/8 p-3" style={{ background: 'rgba(255,255,255,0.06)' }}>
            <div className="text-xs text-white/60">Executor {e + 1}</div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[0, 1, 2, 3].map((c) => {
                const slot = e * 4 + c
                const busy = stage >= 4 && slot < 3
                return (
                  <motion.div
                    key={`${run}-${slot}`}
                    className="grid h-9 place-items-center rounded-lg"
                    animate={{ background: busy ? pcolor(slot) : 'rgba(255,255,255,0.08)', scale: busy ? [1, 1.12, 1] : 1 }}
                    transition={{ delay: busy ? slot * 0.12 : 0, duration: 0.45 }}
                  >
                    <Cpu size={14} className={busy ? 'text-white' : 'text-white/30'} aria-hidden="true" />
                  </motion.div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm text-white/60">
        Number of partitions = max(cores, file size / 128 MB). Lessons 3, 4 and 8 explain every step.
      </p>
    </div>
  )
}

export default function Home() {
  const p = useProgress()
  const next = modules.find((m) => !p.completed.includes(m.num)) ?? modules[0]
  const cardsTotal = modules.reduce((a, m) => a + m.flashcards.length, 0)
  const due = modules.reduce((a, m) => a + m.flashcards.filter((_, i) => isDue(p.cards[`${m.num}-${i}`])).length, 0)
  const reels = modules.reduce((a, m) => a + m.reels.length, 0)
  const quizCount = modules.reduce((a, m) => a + m.quiz.length, 0)
  const started = p.completed.length > 0 || p.visited.length > 0
  const sims = new Set(modules.flatMap((m) => m.sections.map((s) => s.viz).filter(Boolean))).size
  const exercises = modules.reduce((a, m) => a + m.sections.filter((s) => s.exercise).length, 0)

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <section className="grid items-center gap-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:py-16">
        <div>
          <h1 className="text-[clamp(2.6rem,6vw,4.6rem)] font-extrabold leading-[0.98]">
            Learn Spark by watching data move.
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg text-ink/75">
            {modules.length} lessons: 25 built only from your course notes, from Big Data basics to Delta Lake and memory tuning, plus 23 tools and Python lessons from our cited research notes, with SQL and Python labs you can run. Every concept has a simulator or exercise to play with, then flashcards, a quiz and short reels with music.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={`/learn/${next.slug}`} className="btn btn-primary !px-6 !py-3 text-base">
              {started ? `Continue: ${next.num}. ${next.title}` : 'Start lesson 1'}
            </Link>
            <Link to="/reels" className="btn btn-ghost !px-6 !py-3 text-base">
              <Clapperboard size={18} /> Watch reels
            </Link>
          </div>
          <div className="mt-8 max-w-md">
            <div className="mb-1.5 flex justify-between text-sm">
              <span className="text-muted">Course progress</span>
              <span className="font-semibold">
                {p.completed.length} of {modules.length} lessons
              </span>
            </div>
            <Bar value={p.completed.length / modules.length} label="Course progress" />
            {p.streak.count > 1 && <p className="mt-2 text-sm text-muted">{p.streak.count}-day streak. Keep it going.</p>}
          </div>
        </div>
        <HeroPipeline />
      </section>

      <section className="grid gap-3 pb-12 sm:grid-cols-2 lg:grid-cols-4" aria-label="Practice">
        {[
          { to: '/lab', icon: FlaskConical, title: 'Lab', text: `${sims} simulators and ${exercises} hands-on exercises`, color: 'var(--color-p2)' },
          { to: '/flashcards', icon: Layers, title: 'Flashcards', text: due ? `${due} of ${cardsTotal} cards due for review` : 'All caught up. Come back tomorrow.', color: 'var(--color-p1)' },
          { to: '/reels', icon: Clapperboard, title: 'Reels', text: `${reels} one-minute concept reels with study music`, color: 'var(--color-p4)' },
          { to: '/quiz', icon: ListChecks, title: 'Quiz', text: `${quizCount} questions, each answer backed by a quote`, color: 'var(--color-p3)' },
        ].map((c) => (
          <Link key={c.to} to={c.to} className="group flex items-start gap-4 rounded-3xl bg-white p-5 ring-1 ring-line transition-shadow hover:ring-2 hover:ring-ink">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: c.color }}>
              <c.icon size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-xl font-bold">{c.title}</span>
              <span className="text-[0.95rem] text-muted">{c.text}</span>
            </span>
          </Link>
        ))}
      </section>

      <section className="pb-16" aria-labelledby="map-title">
        <h2 id="map-title" className="text-3xl font-bold">
          The course, in order
        </h2>
        <p className="mt-2 max-w-2xl text-muted">The lessons follow the order of the course documents. Each one builds on the previous.</p>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {tracks.map((t) => {
            const done = t.modules.filter((n) => p.completed.includes(n)).length
            return (
              <div key={t.id} className="min-w-0">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-xl font-bold">{t.title}</h3>
                  <span className="text-sm text-muted">
                    {done}/{t.modules.length}
                  </span>
                </div>
                <p className="mt-1 min-h-12 text-sm text-muted">{t.blurb}</p>
                <ol className="relative mt-4 space-y-1 border-l-[3px] pl-0" style={{ borderColor: t.color }}>
                  {t.modules.map((n) => {
                    const m = modules.find((x) => x.num === n)!
                    const isDone = p.completed.includes(n)
                    return (
                      <li key={n}>
                        <Link to={`/learn/${m.slug}`} className="group -ml-[3px] flex items-center gap-3 rounded-r-xl border-l-[3px] border-transparent py-2 pl-3 pr-2 hover:border-ink hover:bg-white">
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${isDone ? 'text-white' : 'bg-white ring-2'}`}
                            style={isDone ? { background: t.color } : { ['--tw-ring-color' as string]: t.color }}
                          >
                            {isDone ? <Check size={14} aria-label="completed" /> : n}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{m.title}</span>
                            <span className="text-xs text-muted">{m.minutes} min</span>
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
