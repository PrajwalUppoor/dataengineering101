import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Database, FlaskConical, Puzzle, Search, Terminal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { modules, trackOf } from '../content'
import { Exercise } from '../components/Exercise'
import { VIZ } from '../components/viz'
import { LabNav } from '../components/lab/LabNav'
import { PyLab } from '../components/PyLab'
import { SqlLab } from '../components/SqlLab'

type Kind = 'sim' | 'ex' | 'sql' | 'py'

const ICONS = { sim: [FlaskConical, 'simulator'], ex: [Puzzle, 'exercise'], sql: [Database, 'SQL lab'], py: [Terminal, 'Python lab'] } as const

interface Entry {
  key: string
  kind: Kind
  num: number
  slug: string
  lesson: string
  heading: string
  si: number
}

const ENTRIES: Entry[] = modules.flatMap((m) =>
  m.sections.flatMap((s, si) => [
    ...(s.viz ? [{ key: `${m.num}-${si}-sim`, kind: 'sim' as const, num: m.num, slug: m.slug, lesson: m.title, heading: s.heading, si }] : []),
    ...(s.exercise ? [{ key: `${m.num}-${si}-ex`, kind: 'ex' as const, num: m.num, slug: m.slug, lesson: m.title, heading: s.exercise.prompt, si }] : []),
    ...(s.lab ? [{ key: `${m.num}-${si}-sql`, kind: 'sql' as const, num: m.num, slug: m.slug, lesson: m.title, heading: s.lab.title, si }] : []),
    ...(s.pylab ? [{ key: `${m.num}-${si}-py`, kind: 'py' as const, num: m.num, slug: m.slug, lesson: m.title, heading: s.pylab.title, si }] : []),
  ]),
)

function EntryIcon({ kind }: { kind: Kind }) {
  const [Icon, label] = ICONS[kind]
  return <Icon size={14} className="mt-0.5 shrink-0" aria-label={label} />
}

const isCode = (e: Entry) => e.kind === 'sql' || e.kind === 'py'

/** The simulator and exercise gallery; with `code`, the same layout over the SQL and Python labs. */
export default function LabConcepts({ code = false }: { code?: boolean }) {
  const entries = useMemo(() => ENTRIES.filter((e) => isCode(e) === code), [code])
  const [params, setParams] = useSearchParams()
  const [kind, setKind] = useState<'all' | Kind>('all')
  const [q, setQ] = useState('')
  const list = useMemo(
    () => entries.filter((e) => (kind === 'all' || e.kind === kind) && `${e.heading} ${e.lesson}`.toLowerCase().includes(q.toLowerCase())),
    [entries, kind, q],
  )
  const selKey = params.get('item') ?? entries[0].key
  const sel = entries.find((e) => e.key === selKey) ?? entries[0]
  const section = modules.find((m) => m.num === sel.num)!.sections[sel.si]
  const Viz = sel.kind === 'sim' && section.viz ? VIZ[section.viz] : null
  const sims = Object.keys(VIZ).length
  const exs = ENTRIES.filter((e) => e.kind === 'ex').length

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <LabNav />
      <h1 className="mt-6 text-[clamp(2rem,4.5vw,3rem)] font-extrabold">{code ? 'Code labs' : 'Concept simulators'}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink/75">
        {code
          ? `${entries.length} SQL and Python labs from the lessons, running in your browser. Pick one, write the code, then jump to the full lesson.`
          : `${sims} simulators and ${exs} practice exercises, one place. Pick a concept, play with it, then jump to the full lesson.`}
      </p>
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <div className="flex items-center gap-2 rounded-full bg-white px-4 ring-1 ring-line">
            <Search size={16} className="text-muted" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={code ? 'Filter labs' : 'Filter concepts'} aria-label={code ? 'Filter labs' : 'Filter concepts'} className="h-10 flex-1 bg-transparent text-sm outline-none" />
          </div>
          <div className="mt-3 flex gap-1.5" role="radiogroup" aria-label="Show">
            {(code ? ([['all', 'All'], ['sql', 'SQL'], ['py', 'Python']] as const) : ([['all', 'All'], ['sim', 'Simulators'], ['ex', 'Exercises']] as const)).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={kind === v} onClick={() => setKind(v)} className={`rounded-full px-3 py-1 text-sm ${kind === v ? 'bg-ink text-white' : 'bg-white text-muted ring-1 ring-line'}`}>
                {l}
              </button>
            ))}
          </div>
          <ul aria-label={code ? 'Code labs' : 'Concepts'} className="mt-4 max-h-72 space-y-0.5 overflow-y-auto overscroll-contain pr-1 lg:max-h-[calc(100vh-16rem)]">
            {list.map((e, i) => {
              const newLesson = i === 0 || list[i - 1].num !== e.num
              return (
                <li key={e.key}>
                  {newLesson && (
                    <div className="mt-3 flex items-center gap-2 px-2 text-xs font-semibold text-muted">
                      <i className="h-2 w-2 rounded-[2px]" style={{ background: trackOf(e.num).color }} />
                      {e.num}. {e.lesson}
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setParams({ item: e.key })
                      if (window.innerWidth < 1024) setTimeout(() => document.getElementById('lab-item')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
                    }}
                    aria-current={e.key === sel.key ? 'true' : undefined}
                    className={`flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left text-sm ${e.key === sel.key ? 'bg-ink text-white' : 'hover:bg-white'}`}
                  >
                    <EntryIcon kind={e.kind} />
                    <span>{e.heading}</span>
                  </button>
                </li>
              )
            })}
            {!list.length && <li className="p-3 text-sm text-muted">{code ? 'No lab' : 'No concept'} matches "{q}".</li>}
          </ul>
        </aside>
        <section id="lab-item" className="min-w-0 scroll-mt-20">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={sel.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full px-3 py-1 text-sm font-semibold text-white" style={{ background: trackOf(sel.num).color }}>
                  Lesson {sel.num}
                </span>
                <Link to={`/learn/${sel.slug}#s${sel.si}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
                  Read this in the lesson <ArrowRight size={14} />
                </Link>
              </div>
              <h2 className="mt-3 text-3xl font-bold">{section.heading}</h2>
              {section.points.length > 0 && <p className="mt-2 max-w-3xl text-ink/75">{section.points[0]}</p>}
              {Viz && <Viz />}
              {sel.kind === 'ex' && section.exercise && <Exercise ex={section.exercise} seed={sel.num * 10 + sel.si} />}
              {sel.kind === 'sql' && section.lab && <SqlLab lab={section.lab} />}
              {sel.kind === 'py' && section.pylab && <PyLab lab={section.pylab} />}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </div>
  )
}
