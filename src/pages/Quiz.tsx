import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Quote, RotateCcw, Shuffle, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { moduleBySlug, modules, sourceLabel, trackOf } from '../content'
import type { QuizQuestion } from '../content/types'
import { shuffle } from '../lib/music'
import { progress, useProgress } from '../lib/progress'
import { Bar, pcolor } from '../components/ui'

interface Q extends QuizQuestion {
  num: number
  file: string
  order: number[]
}

function build(qs: { q: QuizQuestion; num: number; file: string }[]): Q[] {
  return qs.map(({ q, num, file }) => ({ ...q, num, file, order: shuffle(q.options.map((_, i) => i)) }))
}

function Burst() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => {
        const angle = (i / 22) * Math.PI * 2
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/3 h-3 w-3 rounded-[3px]"
            style={{ background: pcolor(i) }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{ x: Math.cos(angle) * (140 + (i % 4) * 30), y: Math.sin(angle) * (110 + (i % 3) * 30), opacity: 0, rotate: 200 }}
            transition={{ duration: 1.3, ease: 'easeOut' }}
          />
        )
      })}
    </div>
  )
}

function Runner({ title, questions, quizKey, onRestart }: { title: string; questions: Q[]; quizKey: string; onRestart: () => void }) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [missed, setMissed] = useState<Q[]>([])
  const done = i >= questions.length
  const q = questions[i]

  const choose = useCallback(
    (opt: number) => {
      if (picked !== null || !q) return
      setPicked(opt)
      if (opt === q.answer) setScore((s) => s + 1)
      else setMissed((m) => [...m, q])
    },
    [picked, q],
  )
  const next = useCallback(() => {
    setPicked(null)
    setI((x) => x + 1)
  }, [])

  useEffect(() => {
    if (done) progress.recordQuiz(quizKey, score)
    // record once when finishing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q) return
      const n = Number(e.key)
      if (n >= 1 && n <= q.order.length && picked === null) choose(q.order[n - 1])
      if (e.key === 'Enter' && picked !== null) next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [q, picked, choose, next])

  if (done) {
    const pct = score / questions.length
    return (
      <div className="relative mt-8 overflow-hidden rounded-[28px] bg-white p-8 text-center ring-1 ring-line">
        {pct >= 0.6 && <Burst />}
        <p className="text-muted">{title}</p>
        <p className="mt-2 font-display text-6xl font-extrabold">
          {score}/{questions.length}
        </p>
        <p className="mt-2 text-lg">{pct === 1 ? 'Perfect score.' : pct >= 0.6 ? 'Solid. Review the misses below.' : 'Worth another pass through the lesson.'}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button className="btn btn-primary" onClick={onRestart}>
            <RotateCcw size={16} /> Try again
          </button>
          <Link className="btn btn-ghost" to="/flashcards">
            Review flashcards
          </Link>
          <Link className="btn btn-ghost" to="/quiz">
            Choose another quiz
          </Link>
        </div>
        {missed.length > 0 && (
          <div className="mt-8 space-y-3 text-left">
            <h2 className="text-xl font-bold">What to revisit</h2>
            {missed.map((m, k) => (
              <div key={k} className="rounded-2xl bg-canvas p-4">
                <p className="font-semibold">{m.q}</p>
                <p className="mt-1 text-good">{m.options[m.answer]}</p>
                <Link to={`/learn/${modules.find((x) => x.num === m.num)!.slug}`} className="mt-1 inline-block text-sm text-muted underline">
                  Lesson {m.num}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  const right = picked !== null && picked === q.answer
  return (
    <div className="mt-6">
      <Bar value={i / questions.length} label="Quiz progress" color="var(--color-p3)" />
      <div className="mt-1.5 flex justify-between text-sm text-muted">
        <span>
          Question {i + 1} of {questions.length}
        </span>
        <span>Score {score}</span>
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={i} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }} className="mt-6">
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: trackOf(q.num).color }} />
            Lesson {q.num}
          </div>
          <h2 className="mt-2 text-[clamp(1.5rem,3.4vw,2.1rem)] font-bold leading-tight">{q.q}</h2>
          <ul className="mt-6 space-y-2.5">
            {q.order.map((oi, k) => {
              const isAns = oi === q.answer
              const isPicked = oi === picked
              const state = picked === null ? 'idle' : isAns ? 'right' : isPicked ? 'wrong' : 'dim'
              return (
                <li key={oi}>
                  <motion.button
                    onClick={() => choose(oi)}
                    disabled={picked !== null}
                    animate={state === 'wrong' ? { x: [0, -8, 8, -5, 5, 0] } : state === 'right' ? { scale: [1, 1.02, 1] } : {}}
                    transition={{ duration: 0.4 }}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-[1.02rem] ring-2 transition-colors ${
                      state === 'right' ? 'bg-good/10 ring-good' : state === 'wrong' ? 'bg-bad/10 ring-bad' : state === 'dim' ? 'bg-white opacity-50 ring-line' : 'bg-white ring-line hover:ring-ink'
                    }`}
                  >
                    <kbd className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-canvas text-sm font-semibold">{k + 1}</kbd>
                    <span className="flex-1">{q.options[oi]}</span>
                    {state === 'right' && <Check className="text-good" size={20} aria-label="correct" />}
                    {state === 'wrong' && <X className="text-bad" size={20} aria-label="incorrect" />}
                  </motion.button>
                </li>
              )
            })}
          </ul>
          <AnimatePresence>
            {picked !== null && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 rounded-2xl bg-ink p-5 text-white">
                <p className="font-display text-xl font-bold">{right ? 'Correct.' : 'Not quite.'}</p>
                <div className="mt-3 flex gap-3">
                  <Quote size={18} className="mt-1 shrink-0 text-p5" aria-hidden="true" />
                  <div>
                    <p className="leading-relaxed">{q.evidence}</p>
                    <p className="mt-2 text-sm text-white/55">{q.file}</p>
                  </div>
                </div>
                <button onClick={next} className="btn mt-5 bg-white text-ink hover:bg-canvas">
                  {i + 1 < questions.length ? 'Next question' : 'See results'} <ArrowRight size={16} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export default function Quiz() {
  const { slug } = useParams()
  const p = useProgress()
  const [run, setRun] = useState(0)
  const [mixed, setMixed] = useState(false)
  const m = slug ? moduleBySlug(slug) : undefined

  const questions = useMemo(() => {
    if (m) return build(m.quiz.map((q) => ({ q, num: m.num, file: sourceLabel(m) })))
    if (mixed) return build(shuffle(modules.flatMap((x) => x.quiz.map((q) => ({ q, num: x.num, file: sourceLabel(x) })))).slice(0, 10))
    return []
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, mixed, run])

  useEffect(() => setMixed(false), [slug])

  if (m || mixed) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link to="/quiz" onClick={() => setMixed(false)} className="text-sm text-muted hover:text-ink">
          All quizzes
        </Link>
        <h1 className="mt-2 text-[clamp(2rem,4.5vw,3rem)] font-extrabold">{m ? `${m.num}. ${m.title}` : 'Mixed quiz'}</h1>
        <Runner key={`${slug}-${run}`} title={m ? m.title : 'Mixed quiz'} quizKey={m ? m.slug : 'mixed'} questions={questions} onRestart={() => setRun((r) => r + 1)} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-[clamp(2.2rem,5vw,3.4rem)] font-extrabold">Quiz</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink/75">Every answer is shown with the exact line from the course notes or research notes that proves it.</p>
      <button onClick={() => { setMixed(true); setRun((r) => r + 1) }} className="mt-8 flex w-full items-center gap-5 rounded-[28px] bg-ink p-6 text-left text-white hover:bg-ink-2">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10">
          <Shuffle size={24} />
        </span>
        <span className="min-w-0">
          <span className="block font-display text-2xl font-bold">Mixed quiz</span>
          <span className="text-white/70">10 random questions from all {modules.length} lessons{p.quizBest.mixed !== undefined ? `. Best: ${p.quizBest.mixed}/10` : ''}</span>
        </span>
        <ArrowRight className="ml-auto shrink-0" />
      </button>
      <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {modules.map((x) => {
          const best = p.quizBest[x.slug]
          return (
            <li key={x.num} className="min-w-0">
              <Link to={`/quiz/${x.slug}`} className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-line hover:ring-2 hover:ring-ink">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-display font-bold text-white" style={{ background: trackOf(x.num).color }}>
                  {x.num}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{x.title}</span>
                  <span className="text-sm text-muted">
                    {x.quiz.length} questions{best !== undefined ? `, best ${best}/${x.quiz.length}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
