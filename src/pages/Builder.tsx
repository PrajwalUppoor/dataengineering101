import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, Database, Plus, Shuffle, TerminalSquare, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClusterPanel } from '../components/lab/ClusterPanel'
import { LabNav } from '../components/lab/LabNav'
import { TwinView } from '../components/lab/TwinView'
import { CodeBlock } from '../components/ui'
import { moduleByNum } from '../content'
import { PRESETS, STEP_LABEL, STEP_LESSON, WIDE_STEPS, generate, newStep, schemaTrail, type Scenario, type Sink, type Step } from '../lib/engine/builder'
import { datasets } from '../lib/engine/data'
import { formatShow } from '../lib/engine/frame'
import { runScript } from '../lib/engine/runner'
import { DEFAULT_CLUSTER, type ClusterConfig } from '../lib/engine/twin'

const field = 'h-9 max-w-full min-w-0 rounded-lg bg-white px-2 text-sm ring-1 ring-line'
const OPS = ['==', '!=', '>', '>=', '<', '<=']

function ColSelect({ cols, value, onChange, label }: { cols: string[]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select aria-label={label} className={field} value={value} onChange={(e) => onChange(e.target.value)}>
      {!cols.includes(value) && value && <option value={value}>{value} (missing)</option>}
      {cols.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </select>
  )
}
function Chips({ cols, value, onChange }: { cols: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {cols.map((c) => (
        <button key={c} onClick={() => onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c])} aria-pressed={value.includes(c)} className={`rounded-full px-2 py-0.5 font-mono text-xs ${value.includes(c) ? 'bg-ink text-white' : 'bg-canvas'}`}>
          {c}
        </button>
      ))}
    </div>
  )
}

function StepForm({ s, cols, set }: { s: Step; cols: string[]; set: (s: Step) => void }) {
  const u = <K extends Step>(patch: Partial<K>) => set({ ...s, ...patch } as Step)
  switch (s.k) {
    case 'filter':
      return (
        <div className="flex flex-wrap gap-2">
          <ColSelect label="column" cols={cols} value={s.col} onChange={(col) => u({ col })} />
          <select aria-label="operator" className={field} value={s.op} onChange={(e) => u({ op: e.target.value })}>
            {OPS.map((o) => <option key={o}>{o}</option>)}
          </select>
          <input aria-label="value" className={`${field} w-32`} value={s.val} onChange={(e) => u({ val: e.target.value })} />
        </div>
      )
    case 'select':
    case 'dedupe':
      return <Chips cols={cols} value={s.cols} onChange={(v) => u({ cols: v })} />
    case 'compute':
      return (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="new column name" className={`${field} w-28 font-mono`} value={s.name} onChange={(e) => u({ name: e.target.value })} />
          <span className="text-sm">=</span>
          <select aria-label="formula" className={field} value={s.mode} onChange={(e) => u({ mode: e.target.value as 'multiply' })}>
            <option value="multiply">a × b</option>
            <option value="subtract">a − b</option>
            <option value="when">when / otherwise</option>
            <option value="upper">upper(a)</option>
            <option value="round">round(a, 2)</option>
          </select>
          <ColSelect label="column a" cols={cols} value={s.a} onChange={(a) => u({ a })} />
          {(s.mode === 'multiply' || s.mode === 'subtract') && <ColSelect label="column b" cols={cols} value={s.b} onChange={(b) => u({ b })} />}
          {s.mode === 'when' && (
            <>
              <select aria-label="operator" className={field} value={s.op} onChange={(e) => u({ op: e.target.value })}>{OPS.map((o) => <option key={o}>{o}</option>)}</select>
              <input aria-label="value" className={`${field} w-20`} value={s.val} onChange={(e) => u({ val: e.target.value })} />
              <span className="text-sm">then</span>
              <input aria-label="then" className={`${field} w-20`} value={s.then} onChange={(e) => u({ then: e.target.value })} />
              <span className="text-sm">else</span>
              <input aria-label="otherwise" className={`${field} w-20`} value={s.other} onChange={(e) => u({ other: e.target.value })} />
            </>
          )}
        </div>
      )
    case 'groupBy':
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">by</span>
            <Chips cols={cols} value={s.keys} onChange={(keys) => u({ keys })} />
          </div>
          {s.aggs.map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <select aria-label="aggregate" className={field} value={a.fn} onChange={(e) => u({ aggs: s.aggs.map((x, j) => (j === i ? { ...x, fn: e.target.value } : x)) })}>
                {['count', 'sum', 'avg', 'min', 'max', 'countDistinct'].map((f) => <option key={f}>{f}</option>)}
              </select>
              {a.fn !== 'count' && <ColSelect label="column" cols={cols} value={a.col} onChange={(col) => u({ aggs: s.aggs.map((x, j) => (j === i ? { ...x, col } : x)) })} />}
              <span className="text-sm">as</span>
              <input aria-label="alias" className={`${field} w-28 font-mono`} value={a.alias} onChange={(e) => u({ aggs: s.aggs.map((x, j) => (j === i ? { ...x, alias: e.target.value } : x)) })} />
              {s.aggs.length > 1 && <button className="text-muted hover:text-bad" onClick={() => u({ aggs: s.aggs.filter((_, j) => j !== i) })} aria-label="remove aggregate"><Trash2 size={14} /></button>}
            </div>
          ))}
          <button className="text-sm font-semibold text-p1" onClick={() => u({ aggs: [...s.aggs, { fn: 'sum', col: cols[0] ?? '', alias: '' }] })}>+ another aggregate</button>
        </div>
      )
    case 'join': {
      const other = datasets().find((d) => d.name === s.dataset)!
      const common = cols.filter((c) => other.schema.some((f) => f.name === c))
      return (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="dataset" className={field} value={s.dataset} onChange={(e) => u({ dataset: e.target.value })}>
            {datasets().map((d) => <option key={d.name} value={d.name}>{d.title}</option>)}
          </select>
          <span className="text-sm">on</span>
          <ColSelect label="join key" cols={common.length ? common : cols} value={s.on} onChange={(on) => u({ on })} />
          <select aria-label="join type" className={field} value={s.how} onChange={(e) => u({ how: e.target.value })}>
            {['inner', 'left', 'right', 'full', 'left_semi', 'left_anti'].map((h) => <option key={h}>{h}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={s.broadcast} onChange={(e) => u({ broadcast: e.target.checked })} /> broadcast()
          </label>
        </div>
      )
    }
    case 'orderBy':
      return (
        <div className="flex flex-wrap gap-2">
          <ColSelect label="column" cols={cols} value={s.col} onChange={(col) => u({ col })} />
          <select aria-label="direction" className={field} value={s.desc ? 'desc' : 'asc'} onChange={(e) => u({ desc: e.target.value === 'desc' })}>
            <option value="desc">descending</option>
            <option value="asc">ascending</option>
          </select>
        </div>
      )
    case 'limit':
    case 'coalesce':
      return <input aria-label="number" type="number" min={1} className={`${field} w-24`} value={s.n} onChange={(e) => u({ n: Math.max(1, Number(e.target.value)) })} />
    case 'repartition':
      return (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="partitions" type="number" min={1} className={`${field} w-24`} value={s.n} onChange={(e) => u({ n: Math.max(1, Number(e.target.value)) })} />
          <span className="text-sm">by</span>
          <select aria-label="column" className={field} value={s.col} onChange={(e) => u({ col: e.target.value })}>
            <option value="">(round robin)</option>
            {cols.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      )
    case 'cache':
      return <p className="text-sm text-muted">Keeps this result in executor memory for later actions.</p>
  }
}

export default function Builder() {
  const nav = useNavigate()
  const [sc, setSc] = useState<Scenario>(PRESETS[0].scenario)
  const [cfg, setCfg] = useState<ClusterConfig>(DEFAULT_CLUSTER)
  const code = useMemo(() => generate(sc), [sc])
  const trail = useMemo(() => schemaTrail(sc), [sc])
  const [res, setRes] = useState(() => runScript(code, cfg))
  useEffect(() => {
    const t = setTimeout(() => setRes(runScript(code, cfg)), 150)
    return () => clearTimeout(t)
  }, [code, cfg])

  const setStep = (i: number, s: Step) => setSc((x) => ({ ...x, steps: x.steps.map((y, j) => (j === i ? s : y)) }))
  const move = (i: number, d: number) =>
    setSc((x) => {
      const j = i + d
      if (j < 0 || j >= x.steps.length) return x
      const steps = [...x.steps]
      ;[steps[i], steps[j]] = [steps[j], steps[i]]
      return { ...x, steps }
    })
  const lastCols = trail[trail.length - 1]?.cols ?? []
  const wide = sc.steps.filter((s) => WIDE_STEPS.has(s.k) && !(s.k === 'join' && s.broadcast)).length
  const preview = res.frames.df && !res.error ? formatShow(res.frames.df.plan.run(), 8) : null

  return (
    <div className="mx-auto max-w-[96rem] px-4 py-8 sm:px-6">
      <LabNav />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2rem,4.5vw,3rem)] font-extrabold">Scenario builder</h1>
          <p className="mt-1 max-w-2xl text-ink/75">Build a pipeline from steps, pick a cluster, and see what Spark does with it. Every change re-runs the digital twin.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.id} className="btn btn-ghost !py-1.5 text-sm" onClick={() => { setSc(p.scenario); setCfg({ ...DEFAULT_CLUSTER, ...p.cluster }) }}>
              {p.title}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-ink p-4 text-white">
            <Database size={18} />
            <span className="font-semibold">Read</span>
            <select aria-label="source dataset" className="h-9 min-w-0 max-w-full flex-1 rounded-lg bg-white px-2 text-sm text-ink sm:flex-none" value={sc.source} onChange={(e) => setSc({ ...sc, source: e.target.value, steps: [] })}>
              {datasets().map((d) => <option key={d.name} value={d.name}>{d.title} ({d.path})</option>)}
            </select>
            <span className="ml-auto text-xs text-white/60">{trail[0]?.cols.length ?? 0} columns</span>
          </div>

          <AnimatePresence initial={false}>
            {sc.steps.map((s, i) => {
              const before = trail[i]?.cols ?? []
              const err = trail[i + 1]?.error
              const m = moduleByNum(STEP_LESSON[s.k])
              return (
                <motion.div key={s.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} className={`rounded-2xl bg-white p-4 ring-2 ${err ? 'ring-bad' : WIDE_STEPS.has(s.k) && !(s.k === 'join' && s.broadcast) ? 'ring-p2' : 'ring-line'}`}>
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-canvas text-xs font-bold">{i + 1}</span>
                    <span className="font-semibold">{STEP_LABEL[s.k]}</span>
                    {WIDE_STEPS.has(s.k) && !(s.k === 'join' && s.broadcast) && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-p2/15 px-2 py-0.5 text-[0.7rem] font-semibold text-p2"><Shuffle size={11} /> shuffle: new stage</span>
                    )}
                    {m && <Link to={`/learn/${m.slug}`} className="text-xs text-muted hover:text-ink">lesson {m.num}</Link>}
                    <span className="ml-auto flex gap-1">
                      <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1 hover:bg-canvas disabled:opacity-30" aria-label="Move step up"><ArrowUp size={14} /></button>
                      <button onClick={() => move(i, 1)} disabled={i === sc.steps.length - 1} className="rounded p-1 hover:bg-canvas disabled:opacity-30" aria-label="Move step down"><ArrowDown size={14} /></button>
                      <button onClick={() => setSc({ ...sc, steps: sc.steps.filter((_, j) => j !== i) })} className="rounded p-1 text-muted hover:bg-bad/10 hover:text-bad" aria-label="Remove step"><Trash2 size={14} /></button>
                    </span>
                  </div>
                  <StepForm s={s} cols={before} set={(x) => setStep(i, x)} />
                  {err && <p className="mt-2 text-sm text-bad">{err}</p>}
                </motion.div>
              )
            })}
          </AnimatePresence>

          <div className="rounded-2xl border-2 border-dashed border-line p-3">
            <div className="mb-2 text-xs font-semibold text-muted">Add a step</div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(STEP_LABEL) as Step['k'][]).map((k) => (
                <button key={k} onClick={() => setSc({ ...sc, steps: [...sc.steps, newStep(k, lastCols)] })} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${WIDE_STEPS.has(k) ? 'bg-p2/10' : 'bg-canvas'} hover:ring-1 hover:ring-ink`}>
                  <Plus size={13} /> {STEP_LABEL[k]}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <div className="mb-2 font-semibold">Then</div>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="action" className={field} value={sc.sink.k} onChange={(e) => setSc({ ...sc, sink: (e.target.value === 'show' ? { k: 'show', n: 10 } : e.target.value === 'count' ? { k: 'count' } : { k: 'write', path: '/lake/output', format: 'parquet', mode: 'overwrite', partitionBy: '' }) as Sink })}>
                <option value="show">show()</option>
                <option value="count">count()</option>
                <option value="write">write</option>
              </select>
              {sc.sink.k === 'write' && (
                <>
                  <select aria-label="format" className={field} value={sc.sink.format} onChange={(e) => setSc({ ...sc, sink: { ...(sc.sink as Extract<Sink, { k: 'write' }>), format: e.target.value } })}>
                    {['parquet', 'csv', 'json', 'noop'].map((f) => <option key={f}>{f}</option>)}
                  </select>
                  <select aria-label="partition by" className={field} value={sc.sink.partitionBy} onChange={(e) => setSc({ ...sc, sink: { ...(sc.sink as Extract<Sink, { k: 'write' }>), partitionBy: e.target.value } })}>
                    <option value="">no partitionBy</option>
                    {lastCols.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <input aria-label="path" className={`${field} w-40 font-mono`} value={sc.sink.path} onChange={(e) => setSc({ ...sc, sink: { ...(sc.sink as Extract<Sink, { k: 'write' }>), path: e.target.value } })} />
                </>
              )}
              <label className="ml-auto flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={!!sc.aqe} onChange={(e) => setSc({ ...sc, aqe: e.target.checked })} /> AQE
              </label>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-line"><div className="text-xs text-muted">Stages in the job</div><div className="font-display text-xl font-bold">{1 + wide}</div></div>
            <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-line"><div className="text-xs text-muted">Shuffles</div><div className="font-display text-xl font-bold">{wide}</div></div>
            <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-line"><div className="text-xs text-muted">Simulated time</div><div className="font-display text-xl font-bold">{res.report.totals.time.toFixed(1)} s</div></div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-semibold">Generated PySpark</span>
              <button className="btn btn-ghost !py-1 text-sm" onClick={() => nav('/lab/playground', { state: { code, cluster: cfg } })}>
                <TerminalSquare size={14} /> Open in playground
              </button>
            </div>
            <CodeBlock code={code.trimEnd()} />
          </div>
          {res.error ? (
            <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{res.error.kind}: {res.error.message}</p>
          ) : (
            preview && (
              <div>
                <div className="mb-1 text-sm font-semibold">Result preview</div>
                <pre className="overflow-x-auto rounded-2xl bg-[#0F1226] p-4 font-mono text-[0.75rem] text-[#E6E8F5]">{preview}</pre>
              </div>
            )
          )}
          <ClusterPanel cfg={cfg} onChange={setCfg} compact />
        </div>
      </div>

      <div className="mt-8 min-w-0">
        <h2 className="mb-3 text-2xl font-bold">Digital twin</h2>
        <TwinView report={res.report} />
      </div>
    </div>
  )
}
