import { motion } from 'framer-motion'
import { CheckCircle2, Database, Eye, Loader2, Play, RotateCcw, XCircle } from 'lucide-react'
import { useState } from 'react'
import type { SqlLab as Lab } from '../content/types'
import { runLab, sameRows, type Cell, type QueryFn, type QueryResult } from '../lib/sql'
import { browserQuery } from '../lib/sqlBrowser'
import { CodeEditor } from './lab/CodeEditor'

function Grid({ columns, rows, label }: { columns: string[]; rows: Cell[][]; label: string }) {
  return (
    <div className="max-h-72 overflow-auto rounded-2xl ring-1 ring-line">
      <table className="w-full border-collapse bg-white text-left font-mono text-[0.82rem]" aria-label={label}>
        <thead className="sticky top-0">
          <tr className="bg-canvas">
            {columns.map((c, i) => (
              <th key={i} scope="col" className="px-3 py-2 font-semibold">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-1.5 ${c === null ? 'italic text-muted' : ''}`}>{c === null ? 'NULL' : String(c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="px-3 py-2 text-sm text-muted">0 rows</p>}
    </div>
  )
}

type State = { kind: 'idle' } | { kind: 'running'; first: boolean } | { kind: 'done'; result: QueryResult } | { kind: 'error'; message: string }

/** Runnable SQL exercise. `engine` is injectable for tests; the app uses DuckDB-WASM. */
export function SqlLab({ lab, engine = browserQuery }: { lab: Lab; engine?: () => Promise<QueryFn> }) {
  const [code, setCode] = useState(lab.start)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [started, setStarted] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [showExpected, setShowExpected] = useState(false)

  const run = async (sql = code) => {
    setState({ kind: 'running', first: !started })
    try {
      const q = await engine()
      setStarted(true)
      setState({ kind: 'done', result: await runLab(q, lab.setup, sql) })
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }
  const pass = state.kind === 'done' && sameRows(state.result.rows, lab.expect)
  const expectedCols = state.kind === 'done' && state.result.columns.length === lab.expect[0]?.length ? state.result.columns : lab.expect[0]?.map((_, i) => `col${i + 1}`) ?? []

  return (
    <figure className="my-6 overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-[#F7F8FC] px-5 py-3">
        <span className="inline-flex items-center gap-2 font-display text-base font-semibold">
          <Database size={16} aria-hidden="true" /> SQL lab: {lab.title}
        </span>
        <span className="text-sm text-muted">Runs real DuckDB in your browser</span>
      </figcaption>
      <div className="space-y-4 p-5 sm:p-6">
        <p className="text-[1.02rem]">{lab.task}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setShowSetup((v) => !v)} aria-expanded={showSetup}>
            <Eye size={15} /> {showSetup ? 'Hide' : 'Show'} the tables
          </button>
          <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setShowExpected((v) => !v)} aria-expanded={showExpected}>
            <Eye size={15} /> {showExpected ? 'Hide' : 'Show'} the expected result
          </button>
        </div>
        {showSetup && (
          <pre className="overflow-x-auto rounded-2xl bg-canvas p-4 font-mono text-[0.8rem] leading-relaxed" aria-label="Setup SQL">{lab.setup}</pre>
        )}
        {showExpected && <Grid columns={expectedCols} rows={lab.expect} label="Expected result" />}
        <CodeEditor value={code} onChange={setCode} onRun={() => run()} height="13rem" label="SQL query" />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" onClick={() => run()} disabled={state.kind === 'running'}>
            {state.kind === 'running' ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Run
          </button>
          <button className="btn btn-ghost" onClick={() => { setCode(lab.start); setState({ kind: 'idle' }) }}>
            <RotateCcw size={15} /> Reset
          </button>
          <button className="btn btn-ghost" onClick={() => { setCode(lab.solution); run(lab.solution) }}>
            Show solution
          </button>
          <span className="text-xs text-muted">Ctrl/⌘ + Enter runs</span>
        </div>
        <div aria-live="polite">
          {state.kind === 'running' && <p className="text-sm text-muted">{state.first ? 'Starting DuckDB (first run downloads the engine)…' : 'Running…'}</p>}
          {state.kind === 'error' && (
            <motion.pre initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="whitespace-pre-wrap rounded-2xl bg-bad/10 p-4 font-mono text-[0.8rem] text-bad" role="alert">
              {state.message}
            </motion.pre>
          )}
          {state.kind === 'done' && (
            <div className="space-y-3">
              <p className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${pass ? 'bg-good/15 text-good' : 'bg-canvas text-ink'}`}>
                {pass ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {pass ? 'Matches the expected result' : `Not yet: you got ${state.result.rows.length} row(s), expected ${lab.expect.length}`}
              </p>
              <Grid columns={state.result.columns} rows={state.result.rows} label="Your result" />
            </div>
          )}
        </div>
      </div>
    </figure>
  )
}
