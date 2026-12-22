import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BookOpen, Check, Clock, Layers, ListChecks } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { isResearch, moduleBySlug, modules, trackOf } from '../content'
import type { Flashcard } from '../content/types'
import { progress, useProgress } from '../lib/progress'
import { CodeBlock, DataTable, SourceBadge, pcolor } from '../components/ui'
import { VIZ } from '../components/viz'
import { Exercise } from '../components/Exercise'
import { SqlLab } from '../components/SqlLab'
import { PyLab } from '../components/PyLab'
import NotFound from './NotFound'

function MiniCard({ card, i }: { card: Flashcard; i: number }) {
  const [flip, setFlip] = useState(false)
  return (
    <button onClick={() => setFlip((f) => !f)} className="perspective h-44 w-full text-left" aria-label={flip ? `Answer: ${card.back}` : `Question: ${card.front}. Click to reveal the answer`}>
      <motion.div className="preserve-3d relative h-full w-full" animate={{ rotateY: flip ? 180 : 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
        <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-2xl bg-white p-4 ring-1 ring-line">
          <span className="h-1.5 w-8 rounded-full" style={{ background: pcolor(i) }} />
          <span className="font-display text-lg font-semibold leading-snug">{card.front}</span>
          <span className="text-xs text-muted">Click to flip</span>
        </div>
        <div className="backface-hidden absolute inset-0 overflow-y-auto rounded-2xl p-4 text-white" style={{ transform: 'rotateY(180deg)', background: 'var(--color-ink)' }}>
          <span className="text-[0.95rem] leading-snug">{card.back}</span>
        </div>
      </motion.div>
    </button>
  )
}

export default function Lesson() {
  const { slug } = useParams()
  const m = moduleBySlug(slug ?? '')
  const p = useProgress()
  const loc = useLocation()
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (m) progress.visit(m.num)
  }, [m])

  useEffect(() => {
    if (!loc.hash) return
    const el = document.getElementById(loc.hash.slice(1))
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }, [loc.hash, slug])

  useEffect(() => {
    if (!m || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (vis) setActive(Number(vis.target.id.slice(1)))
      },
      { rootMargin: '-20% 0px -60% 0px' },
    )
    m.sections.forEach((_, i) => {
      const el = document.getElementById(`s${i}`)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [m])

  if (!m) return <NotFound />
  const track = trackOf(m.num)
  const prev = modules.find((x) => x.num === m.num - 1)
  const next = modules.find((x) => x.num === m.num + 1)
  const done = p.completed.includes(m.num)

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 py-10" aria-label="Lesson sections">
            <Link to="/learn" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
              <ArrowLeft size={14} /> All lessons
            </Link>
            <ol className="mt-6 space-y-0.5 border-l-2 border-line">
              {m.sections.map((s, i) => (
                <li key={i}>
                  <a href={`#s${i}`} className={`-ml-0.5 block border-l-2 py-1.5 pl-4 text-sm ${active === i ? 'border-ink font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
                    {s.heading}
                  </a>
                </li>
              ))}
              <li>
                <a href="#practice" className="-ml-0.5 block border-l-2 border-transparent py-1.5 pl-4 text-sm text-muted hover:text-ink">
                  Practice
                </a>
              </li>
            </ol>
          </nav>
        </aside>

        <article className="min-w-0 py-10">
          <header className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full px-3 py-1 font-semibold text-white" style={{ background: track.color }}>
                {track.title}
              </span>
              <span className="text-muted">Lesson {m.num} of {modules.length}</span>
              <span className="inline-flex items-center gap-1 text-muted">
                <Clock size={14} aria-hidden="true" /> {m.minutes} min
              </span>
            </div>
            <h1 className="mt-4 text-[clamp(2.1rem,4.5vw,3.4rem)] font-extrabold">{m.title}</h1>
            <p className="mt-4 text-xl leading-relaxed text-ink/80">{m.summary}</p>
            <div className="mt-4">
              {isResearch(m) ? (
                <span className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-white px-3 py-1.5 text-[0.8rem] text-muted ring-1 ring-line" title="Everything in this lesson is quoted from our research note, which cites these books by chapter and section">
                  <BookOpen size={14} aria-hidden="true" /> From our research notes on: {m.books!.join('; ')}
                </span>
              ) : (
                <SourceBadge file={m.file} />
              )}
            </div>
          </header>

          {m.sections.map((s, i) => {
            const Viz = s.viz ? VIZ[s.viz] : null
            return (
              <section key={i} id={`s${i}`} className="mt-14 scroll-mt-24">
                <h2 className="max-w-3xl text-[1.75rem] font-bold">{s.heading}</h2>
                {s.cite && <p className="mt-1 max-w-3xl text-sm text-muted">Source: {s.cite}</p>}
                {s.points.length > 0 && (
                  <ul className="mt-5 max-w-3xl space-y-3">
                    {s.points.map((pt, j) => (
                      <li key={j} className="flex gap-3.5 text-[1.075rem] leading-relaxed">
                        <span className="mt-[0.55rem] h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: pcolor(i + j) }} aria-hidden="true" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {s.callout && (
                  <blockquote className="mt-6 max-w-3xl rounded-2xl border-l-4 border-ink bg-white px-5 py-4 font-display text-xl font-semibold leading-snug">
                    {s.callout}
                  </blockquote>
                )}
                {s.table && (
                  <div className="mt-6 max-w-3xl">
                    <DataTable table={s.table} />
                  </div>
                )}
                {s.code && (
                  <div className="mt-6 max-w-3xl">
                    <CodeBlock code={s.code} />
                  </div>
                )}
                {Viz && <Viz />}
                {s.exercise && <Exercise ex={s.exercise} seed={m.num * 10 + i} />}
                {s.lab && <SqlLab lab={s.lab} />}
                {s.pylab && <PyLab lab={s.pylab} />}
              </section>
            )
          })}

          <section id="practice" className="mt-16 scroll-mt-24">
            <h2 className="text-[1.75rem] font-bold">Practice</h2>
            <p className="mt-2 text-muted">Flip a few cards, then take the quiz.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {m.flashcards.slice(0, 3).map((c, i) => (
                <MiniCard key={i} card={c} i={i} />
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to={`/quiz/${m.slug}`} className="btn btn-primary">
                <ListChecks size={17} /> Take the quiz ({m.quiz.length} questions)
              </Link>
              <Link to={`/flashcards?m=${m.num}`} className="btn btn-ghost">
                <Layers size={17} /> All {m.flashcards.length} flashcards
              </Link>
              <button onClick={() => progress.toggleComplete(m.num)} className={`btn ${done ? 'bg-good text-white' : 'btn-ghost'}`} aria-pressed={done}>
                <Check size={17} /> {done ? 'Completed' : 'Mark lesson complete'}
              </button>
            </div>
            {p.quizBest[m.slug] !== undefined && (
              <p className="mt-3 text-sm text-muted">
                Best quiz score: {p.quizBest[m.slug]} / {m.quiz.length}
              </p>
            )}
          </section>

          <nav className="mt-16 grid gap-3 border-t border-line pt-8 sm:grid-cols-2" aria-label="Lesson navigation">
            {prev ? (
              <Link to={`/learn/${prev.slug}`} className="rounded-2xl p-4 ring-1 ring-line hover:bg-white">
                <span className="flex items-center gap-1 text-sm text-muted">
                  <ArrowLeft size={14} /> Previous
                </span>
                <span className="font-display text-lg font-semibold">
                  {prev.num}. {prev.title}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link to={`/learn/${next.slug}`} className="rounded-2xl p-4 text-right ring-1 ring-line hover:bg-white">
                <span className="flex items-center justify-end gap-1 text-sm text-muted">
                  Next <ArrowRight size={14} />
                </span>
                <span className="font-display text-lg font-semibold">
                  {next.num}. {next.title}
                </span>
              </Link>
            )}
          </nav>
        </article>
      </div>
    </div>
  )
}
