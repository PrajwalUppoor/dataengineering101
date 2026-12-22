import { motion } from 'framer-motion'
import { CheckCircle2, Eye, Loader2, Play, RotateCcw, Terminal, XCircle } from 'lucide-react'
import { useState } from 'react'
import type { PyLab as Lab } from '../content/types'
import { runPy, sameOutput, type PyEngine } from '../lib/py'
import { browserPython } from '../lib/pyBrowser'
import { CodeEditor } from './lab/CodeEditor'

type State = { kind: 'idle' } | { kind: 'running'; first: boolean } | { kind: 'done'; out: string } | { kind: 'error'; message: string }

const Out = ({ text, label }: { text: string; label: string }) => (
  <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-ink p-4 font-mono text-[0.8rem] leading-relaxed text-[#E6E8F5]" aria-label={label}>
    {text || '(no output)'}
  </pre>
)

/** Runnable Python exercise. `engine` is injectable for tests; the app uses Pyodide. */
export function PyLab({ lab, engine = browserPython }: { lab: Lab; engine?: PyEngine }) {
  const [code, setCode] = useState(lab.start)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [started, setStarted] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [showExpected, setShowExpected] = useState(false)

  const run = async (src = code) => {
    setState({ kind: 'running', first: !started })
    try {
      const py = await engine()
      setStarted(true)
      setState({ kind: 'done', out: await runPy(py, src, lab.setup, lab.packages) })
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }
  const pass = state.kind === 'done' && sameOutput(state.out, lab.expect)

  return (
    <figure className="my-6 overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-[#F7F8FC] px-5 py-3">
        <span className="inline-flex items-center gap-2 font-display text-base font-semibold">
          <Terminal size={16} aria-hidden="true" /> Python lab: {lab.title}
        </span>
        <span className="text-sm text-muted">Runs real Python (Pyodide) in your browser{lab.packages?.length ? ` with ${lab.packages.join(', ')}` : ''}</span>
      </figcaption>
      <div className="space-y-4 p-5 sm:p-6">
        <p className="text-[1.02rem]">{lab.task}</p>
        <div className="flex flex-wrap gap-2">
          {lab.setup && (
            <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setShowSetup((v) => !v)} aria-expanded={showSetup}>
              <Eye size={15} /> {showSetup ? 'Hide' : 'Show'} the setup code
            </button>
          )}
          <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setShowExpected((v) => !v)} aria-expanded={showExpected}>
            <Eye size={15} /> {showExpected ? 'Hide' : 'Show'} the expected output
          </button>
        </div>
        {showSetup && lab.setup && (
          <pre className="overflow-x-auto rounded-2xl bg-canvas p-4 font-mono text-[0.8rem] leading-relaxed" aria-label="Setup code">{lab.setup}</pre>
        )}
        {showExpected && <Out text={lab.expect} label="Expected output" />}
        <CodeEditor value={code} onChange={setCode} onRun={() => run()} height="15rem" label="Python code" />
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
          {state.kind === 'running' && <p className="text-sm text-muted">{state.first ? 'Starting Python (first run downloads the runtime)…' : 'Running…'}</p>}
          {state.kind === 'error' && (
            <motion.pre initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="whitespace-pre-wrap rounded-2xl bg-bad/10 p-4 font-mono text-[0.8rem] text-bad" role="alert">
              {state.message}
            </motion.pre>
          )}
          {state.kind === 'done' && (
            <div className="space-y-3">
              <p className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${pass ? 'bg-good/15 text-good' : 'bg-canvas text-ink'}`}>
                {pass ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {pass ? 'Matches the expected output' : 'Not yet: the output differs from the expected output'}
              </p>
              <Out text={state.out} label="Your output" />
            </div>
          )}
        </div>
      </div>
    </figure>
  )
}
