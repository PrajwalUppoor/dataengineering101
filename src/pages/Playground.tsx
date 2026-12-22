import { Loader2, Play, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ClusterPanel } from '../components/lab/ClusterPanel'
import { CodeEditor } from '../components/lab/CodeEditor'
import { Console } from '../components/lab/Console'
import { DatasetBrowser } from '../components/lab/DatasetBrowser'
import { LabNav } from '../components/lab/LabNav'
import { TwinView } from '../components/lab/TwinView'
import { EXAMPLES } from '../lib/engine/examples'
import { runScript, type RunResult } from '../lib/engine/runner'
import { DEFAULT_CLUSTER, type ClusterConfig } from '../lib/engine/twin'
import { reveal } from '../lib/reveal'

const KEY = 'de101-playground'

export default function Playground() {
  const loc = useLocation()
  const incoming = (loc.state as { code?: string; cluster?: ClusterConfig } | null) ?? null
  const [code, setCode] = useState<string>(() => incoming?.code ?? localStorage.getItem(KEY) ?? EXAMPLES[0].code)
  const [cfg, setCfg] = useState<ClusterConfig>(incoming?.cluster ?? DEFAULT_CLUSTER)
  const [res, setRes] = useState<RunResult | null>(null)
  const [busy, setBusy] = useState(false)

  const consoleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    localStorage.setItem(KEY, code)
  }, [code])

  const run = useCallback(
    (src = code, c = cfg) => {
      setBusy(true)
      // let the spinner paint before the (synchronous) run
      setTimeout(() => {
        setRes(runScript(src, c))
        setBusy(false)
      }, 30)
    },
    [code, cfg],
  )

  // Run by the learner: the output is usually below the editor, so bring it into view
  const runAndShow = () => {
    run()
    reveal(consoleRef.current)
  }

  // re-simulate when the cluster changes after a run
  useEffect(() => {
    if (res) run(code, cfg)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg])

  useEffect(() => {
    if (incoming?.code) run(incoming.code, incoming.cluster ?? cfg)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="mx-auto max-w-[96rem] px-4 py-8 sm:px-6">
      <LabNav />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2rem,4.5vw,3rem)] font-extrabold">Playground</h1>
          <p className="mt-1 max-w-2xl text-ink/75">Write PySpark, press Run, and watch the digital twin execute it. Code from the course demos works as-is.</p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
          <label className="sr-only" htmlFor="example">
            Load an example
          </label>
          <select
            id="example"
            className="h-10 w-full min-w-0 max-w-full rounded-full bg-white px-4 text-sm ring-1 ring-line sm:w-64"
            value=""
            onChange={(e) => {
              const ex = EXAMPLES.find((x) => x.id === e.target.value)
              if (ex) {
                setCode(ex.code)
                run(ex.code, cfg)
              }
            }}
          >
            <option value="">Load an example…</option>
            {EXAMPLES.map((x) => (
              <option key={x.id} value={x.id}>
                Lesson {x.lesson}: {x.title}
              </option>
            ))}
          </select>
          <button className="btn btn-ghost" onClick={() => { setCode(EXAMPLES[0].code); setRes(null) }}>
            <RotateCcw size={15} /> Reset
          </button>
          <button className="btn btn-primary !px-5" onClick={runAndShow} disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Run <kbd className="ml-1 text-xs opacity-60">Ctrl ↵</kbd>
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <CodeEditor value={code} onChange={setCode} onRun={runAndShow} errorLine={res?.error?.line} height="min(28rem, 70vh)" />
          <Console ref={consoleRef} output={res?.output ?? []} ran={!!res} height="min(22rem, 60vh)" />
        </div>
        <aside className="min-w-0 space-y-4">
          <ClusterPanel cfg={cfg} onChange={setCfg} />
          <DatasetBrowser onInsert={(snip) => setCode((c) => `${c.trimEnd()}\n${snip}\n`)} />
        </aside>
      </div>

      <div className="mt-8 min-w-0">
        <h2 className="mb-3 text-2xl font-bold">Digital twin</h2>
        {res ? <TwinView report={res.report} /> : <p className="rounded-2xl bg-white p-6 text-muted ring-1 ring-line">Run the script to see its jobs, stages and tasks on the simulated cluster.</p>}
      </div>
    </div>
  )
}
