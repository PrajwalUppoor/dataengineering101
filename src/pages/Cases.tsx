import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleDashed, Eye, Lightbulb, Loader2, Play, RotateCcw, Trophy, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeEditor } from '../components/lab/CodeEditor'
import { Console } from '../components/lab/Console'
import { DatasetBrowser } from '../components/lab/DatasetBrowser'
import { reveal } from '../lib/reveal'
import { LabNav } from '../components/lab/LabNav'
import { TwinView } from '../components/lab/TwinView'
import { CodeBlock, pcolor } from '../components/ui'
import { moduleByNum } from '../content'
import { CASES, clusterFor, grade, type CheckOutcome } from '../lib/engine/cases'
import { runScript, type RunResult } from '../lib/engine/runner'
import { progress, useProgress } from '../lib/progress'
import NotFound from './NotFound'

function LessonChip({ n, short = false }: { n: number; short?: boolean }) {
  const m = moduleByNum(n)
  if (!m) return null
  return (
    <Link to={`/learn/${m.slug}`} title={m.title} className="inline-block rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold ring-1 ring-line hover:ring-ink">
      Lesson {n}
      {short ? '' : `: ${m.title}`}
    </Link>
  )
}

export function CaseList() {
  const p = useProgress()
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <LabNav />
      <h1 className="mt-6 text-[clamp(2rem,4.5vw,3rem)] font-extrabold">Case studies</h1>
      <p className="mt-2 max-w-2xl text-lg text-ink/75">
        Realistic problems built on the examples the course uses and on public data layouts. Each one checks your answer and how efficiently the twin runs it. The data is synthetic.
      </p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CASES.map((c, i) => {
          const solved = p.solvedCases.includes(c.id)
          return (
            <li key={c.id}>
              <Link to={`/lab/cases/${c.id}`} className="group flex h-full flex-col rounded-3xl bg-white p-5 ring-1 ring-line hover:ring-2 hover:ring-ink">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-8 rounded-full" style={{ background: pcolor(i) }} />
                  {solved && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 text-xs font-semibold text-good">
                      <CheckCircle2 size={13} /> Solved
                    </span>
                  )}
                </div>
                <h2 className="mt-3 font-display text-xl font-bold leading-snug">{c.title}</h2>
                <p className="mt-1 text-sm text-muted">Inspired by {c.inspiredBy}</p>
                <p className="mt-3 line-clamp-3 text-[0.95rem] text-ink/80">{c.context}</p>
                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4 text-xs text-muted">
                  {c.lessons.map((n) => (
                    <span key={n} className="rounded-full bg-canvas px-2 py-0.5">
                      L{n}
                    </span>
                  ))}
                  <span className="ml-auto inline-flex items-center gap-1 font-semibold text-ink">
                    {solved ? 'Review' : 'Start'} <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function CaseDetail() {
  const { id } = useParams()
  const c = CASES.find((x) => x.id === id)
  const p = useProgress()
  const key = `de101-case-${id}`
  const [code, setCode] = useState(() => (c ? (localStorage.getItem(key) ?? c.starter) : ''))
  const [res, setRes] = useState<RunResult | null>(null)
  const [checks, setChecks] = useState<CheckOutcome[] | null>(null)
  const [hints, setHints] = useState(0)
  const [showSol, setShowSol] = useState(false)
  const [busy, setBusy] = useState(false)

  const consoleRef = useRef<HTMLDivElement>(null)
  const verdictRef = useRef<HTMLDivElement>(null)

  // both results sit below the editor on most screens; the verdict mounts after the run
  useEffect(() => {
    if (checks) reveal(verdictRef.current)
  }, [checks])

  useEffect(() => {
    if (c) localStorage.setItem(key, code)
  }, [code, key, c])

  const run = useCallback(
    (andCheck: boolean) => {
      if (!c) return
      setBusy(true)
      if (!andCheck) reveal(consoleRef.current)
      setTimeout(() => {
        const r = runScript(code, clusterFor(c))
        setRes(r)
        if (andCheck) {
          const g = grade(c, r)
          setChecks(g)
          if (g.every((x) => x.ok)) progress.solveCase(c.id)
        } else setChecks(null)
        setBusy(false)
      }, 30)
    },
    [c, code],
  )

  if (!c) return <NotFound />
  const solved = p.solvedCases.includes(c.id)
  const allOk = checks?.every((x) => x.ok)
  const idx = CASES.indexOf(c)
  const next = CASES[idx + 1]

  return (
    <div className="mx-auto max-w-[96rem] px-4 py-8 sm:px-6">
      <LabNav />
      <Link to="/lab/cases" className="mt-6 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} /> All case studies
      </Link>
      <div className="mt-3 grid grid-cols-1 gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
          <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
            {solved && (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 text-xs font-semibold text-good">
                <CheckCircle2 size={13} /> Solved
              </span>
            )}
            <h1 className="font-display text-2xl font-extrabold leading-tight">{c.title}</h1>
            <p className="mt-1 text-sm text-muted">Inspired by {c.inspiredBy}. Data is synthetic.</p>
            <p className="mt-4 text-[0.97rem] leading-relaxed">{c.context}</p>
            <h2 className="mt-5 font-display text-lg font-bold">Your tasks</h2>
            <ol className="mt-2 space-y-2">
              {c.tasks.map((t, i) => (
                <li key={i} className="flex gap-2.5 text-[0.95rem]">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-canvas text-xs font-bold">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {c.lessons.map((n) => (
                <LessonChip key={n} n={n} />
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                <Lightbulb size={18} className="text-p5" /> Hints
              </h2>
              <span className="text-xs text-muted">
                {hints}/{c.hints.length}
              </span>
            </div>
            <AnimatePresence>
              {c.hints.slice(0, hints).map((h, i) => (
                <motion.p key={i} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 rounded-xl bg-p5/15 px-3 py-2 text-sm">
                  {h.text} <LessonChip n={h.lesson} short />
                </motion.p>
              ))}
            </AnimatePresence>
            {hints < c.hints.length && (
              <button className="btn btn-ghost mt-3 !py-1.5 text-sm" onClick={() => setHints((h) => h + 1)}>
                Show a hint
              </button>
            )}
            <button className="mt-3 block text-sm text-muted underline-offset-4 hover:underline" onClick={() => setShowSol((s) => !s)}>
              <Eye size={13} className="mr-1 inline" /> {showSol ? 'Hide' : 'Reveal'} the reference solution
            </button>
            {showSol && (
              <div className="mt-3">
                <CodeBlock code={c.solution.trimEnd()} />
              </div>
            )}
          </div>
          <DatasetBrowser />
        </aside>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-ghost" onClick={() => run(false)} disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} Run
            </button>
            <button className="btn btn-primary" onClick={() => run(true)} disabled={busy}>
              <Check size={15} /> Check my solution
            </button>
            <button className="btn btn-ghost" onClick={() => { setCode(c.starter); setRes(null); setChecks(null) }}>
              <RotateCcw size={15} /> Restore starter
            </button>
            <span className="text-xs text-muted">
              Cluster: {clusterFor(c).executors} executors × {clusterFor(c).executorCores} cores, {clusterFor(c).executorMemoryGB} GB each
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
            <CodeEditor value={code} onChange={setCode} onRun={() => run(false)} errorLine={res?.error?.line} height="min(26rem, 70vh)" />
            <Console ref={consoleRef} output={res?.output ?? []} ran={!!res} height="min(20rem, 60vh)" />
          </div>

          <AnimatePresence>
            {checks && (
              <motion.div ref={verdictRef} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`rounded-3xl p-5 ring-2 ${allOk ? 'bg-good/10 ring-good' : 'bg-white ring-line'}`}>
                <div className="flex items-center gap-2">
                  {allOk ? <Trophy className="text-good" size={22} /> : <CircleDashed size={22} className="text-muted" />}
                  <h2 className="font-display text-xl font-bold">{allOk ? 'Case solved. +100 XP' : `${checks.filter((x) => x.ok).length} of ${checks.length} checks pass`}</h2>
                  {allOk && next && (
                    <Link to={`/lab/cases/${next.id}`} className="btn btn-primary ml-auto !py-1.5 text-sm">
                      Next case <ArrowRight size={14} />
                    </Link>
                  )}
                </div>
                <ul className="mt-3 space-y-2">
                  {checks.map((x, i) => (
                    <motion.li key={x.label} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="flex min-w-0 gap-2.5 text-sm">
                      {x.ok ? <Check size={18} className="shrink-0 text-good" /> : <X size={18} className="shrink-0 text-bad" />}
                      <span className="min-w-0 flex-1 break-words">
                        <b>{x.label}</b>
                        {x.detail && <span className="block text-ink/75">{x.detail}</span>}
                      </span>
                      {x.lesson && <span className="shrink-0"><LessonChip n={x.lesson} short /></span>}
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <h2 className="mb-3 text-2xl font-bold">Digital twin</h2>
            {res ? <TwinView report={res.report} /> : <p className="rounded-2xl bg-white p-6 text-muted ring-1 ring-line">Run your script to see how the cluster executes it.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
