import { motion } from 'framer-motion'
import { ArrowRight, Briefcase, Check, Cpu, FlaskConical, Hammer, Server, TerminalSquare, Code2 } from 'lucide-react'
import { Navigate, Link, useSearchParams } from 'react-router-dom'
import { LabNav } from '../components/lab/LabNav'
import { pcolor } from '../components/ui'
import { VIZ } from '../components/viz'
import { CASES } from '../lib/engine/cases'
import { useProgress } from '../lib/progress'

function TwinPreview() {
  // a small looping picture of the digital twin: tasks flowing onto executor cores
  return (
    <div className="rounded-[28px] bg-ink p-5 text-white" aria-hidden="true">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Server size={15} /> Digital twin</div>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((e) => (
          <div key={e} className="rounded-xl bg-white/5 p-2.5">
            <div className="text-[0.7rem] text-white/60">Executor {e + 1}</div>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {[0, 1, 2, 3].map((c) => (
                <motion.div key={c} className="grid h-7 place-items-center rounded" animate={{ backgroundColor: [pcolor(c + e), 'rgba(255,255,255,0.08)', pcolor(c + e + 1), 'rgba(255,255,255,0.08)'] }} transition={{ duration: 2.4, repeat: Infinity, delay: (c + e * 4) * 0.18 }}>
                  <Cpu size={11} />
                </motion.div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-1.5">
        {[0, 1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <span className="w-14 text-[0.65rem] text-white/50">Stage {s}</span>
            <div className="flex flex-1 gap-0.5">
              {Array.from({ length: [8, 12, 4][s] }, (_, i) => (
                <motion.span key={i} className="h-3 flex-1 rounded-sm" style={{ background: pcolor(s) }} initial={{ opacity: 0.15 }} animate={{ opacity: [0.15, 1, 1, 0.15] }} transition={{ duration: 3, repeat: Infinity, delay: s * 0.9 + i * 0.05 }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function LabHub() {
  const [params] = useSearchParams()
  const p = useProgress()
  if (params.get('item')) return <Navigate to={`/lab/concepts?item=${params.get('item')}`} replace />
  const solved = CASES.filter((c) => p.solvedCases?.includes(c.id)).length
  const cards = [
    { to: '/lab/playground', icon: TerminalSquare, title: 'Playground', text: 'Write PySpark, run it on sample data and watch the digital twin turn it into jobs, stages and tasks.', color: 'var(--color-p1)' },
    { to: '/lab/builder', icon: Hammer, title: 'Scenario builder', text: 'Snap steps together (read, filter, join, aggregate, write), size the cluster, and see what each choice costs.', color: 'var(--color-p2)' },
    { to: '/lab/cases', icon: Briefcase, title: 'Case studies', text: `${CASES.length} real-world problems with automatic checks. ${solved ? `${solved} solved so far.` : 'Solve them with what you learned.'}`, color: 'var(--color-p4)' },
    { to: '/lab/code', icon: Code2, title: 'SQL and Python labs', text: 'Real DuckDB and Python exercises from the lessons, checked as you run them.', color: 'var(--color-p5)' },
    { to: '/lab/concepts', icon: FlaskConical, title: 'Concept simulators', text: `${Object.keys(VIZ).length} focused simulators, one per idea in the lessons.`, color: 'var(--color-p3)' },
  ]
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <LabNav />
      <section className="grid items-center gap-10 py-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 className="text-[clamp(2.4rem,5.5vw,4rem)] font-extrabold leading-[1]">Hands-on lab</h1>
          <p className="mt-5 max-w-xl text-lg text-ink/75">
            Run real PySpark code in your browser against sample data, and watch a digital twin of a Spark cluster execute it: partitions, shuffles, join strategies, memory, spill and skew, following the rules from the lessons.
          </p>
          <ul className="mt-5 space-y-1.5 text-[0.98rem]">
            {['Paste code from the course demos and it runs', 'Change executors, memory, shuffle partitions or AQE and compare', 'Every warning links to the lesson that explains it'].map((x) => (
              <li key={x} className="flex gap-2">
                <Check size={18} className="mt-0.5 shrink-0 text-good" /> {x}
              </li>
            ))}
          </ul>
          <Link to="/lab/playground" className="btn btn-primary mt-7 !px-6 !py-3 text-base">
            Open the playground
          </Link>
        </div>
        <TwinPreview />
      </section>
      <section className="grid gap-3 pb-12 sm:grid-cols-2" aria-label="Lab sections">
        {cards.map((c) => (
          <Link key={c.to} to={c.to} className="group flex items-start gap-4 rounded-3xl bg-white p-6 ring-1 ring-line hover:ring-2 hover:ring-ink">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: c.color }}>
              <c.icon size={22} aria-hidden="true" />
            </span>
            <span className="flex-1">
              <span className="block font-display text-2xl font-bold">{c.title}</span>
              <span className="text-[0.98rem] text-muted">{c.text}</span>
            </span>
            <ArrowRight className="mt-2 shrink-0 text-muted transition-transform group-hover:translate-x-1" size={18} />
          </Link>
        ))}
      </section>
      <p className="pb-10 text-sm text-muted">
        How faithful is the twin? Results are computed exactly on the sample rows. Partition counts, stage boundaries, shuffle partitions, join strategy and memory limits follow the rules in the notes. Data sizes stand in for the course files (orders_1gb.csv, products_12mb.csv ...), and timings are a simplified model, so read them as relative, not absolute.
      </p>
    </div>
  )
}
