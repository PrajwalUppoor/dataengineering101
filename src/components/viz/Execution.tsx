import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { Cpu, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { initialPartitions, planShape, rankings, taskWaves } from '../../lib/calc'
import { FACTS } from '../../lib/facts'
import { pcolor } from '../ui'
import { DocNote, Frame, Hint, Seg, Slider, Stat, StepControls, useStepper, type DocQuote } from './kit'

export const NOTES_EXECUTION = {
  mrLocal: [2, 'Reads its local data block from HDFS'],
  mrNoNet: [2, 'No data is sent across the network yet.'],
  mrSend: [2, 'Each mapper sends (over the network) the relevant key-value pairs to the appropriate reducer.'],
  mrExpensive: [2, "This cross-node movement is the shuffle -- and it's usually the most expensive phase"],
  mrSort: [2, 'Hadoop automatically sorts all the keys so that the reducer function receives keys in sorted order.'],
  mrGroup: [2, 'It also groups all values for the same key together.'],
  mrOnce: [2, 'Now, the reducer function runs once per unique key.'],
  mrSum: [2, 'Electronics [200, 400] sum = 600'],
  mrWrite: [2, 'Reducers write their final aggregated results back to HDFS.'],
  mrFile: [2, 'Each reducer writes one output file (e.g. part-r-00001'],
  nextRound: [4, 'If Spark has more tasks than cores, it waits and runs them in the next round.'],
  eightTasks: [4, 'Each executor can run 4 tasks at the same time.So in total, we can run 8 tasks in parallel'],
  mapElem: [6, 'map does element-wise transformation. No aggregation.'],
  mapN: [6, 'For N input elements it will give N output elements'],
  reduceAgg: [6, 'reduce is used for aggregation, like sum, max, product, etc. it produces single value output.'],
  lazyPlan: [8, 'Transformations are lazy and they build the logical plan. (DAG)'],
  actionJob: [8, 'Actions trigger actual execution. Every action creates one job.'],
  stages: [8, 'number of stages = 1 + number of wide transformations.'],
  formula: [13, 'Number of partitions will be max(number of cores , filesize/128mb)'],
  bySize: [8, 'Spark divides data into partitions based on file size'],
  mb128: [8, 'Each partition is roughly 128 MB by default'],
  narrow1: [8, 'Each output partition is derived from exactly one input partition.'],
  narrow2: [8, 'Data is processed locally within the same executor, so no data movement happens.'],
  wide1: [8, 'Each output partition depends on data from multiple input partitions.'],
  wide2: [8, 'Spark must redistribute data across executors, which triggers a shuffle.'],
  repart: [8, 'repartition reshuffles data, coalesce just merges partitions.'],
  files: [12, 'Number of output files = number of partitions'],
  rowNumber: [9, 'row_number Unique sequential number'],
  rank: [9, 'rank Gaps in ranking'],
  denseRank: [9, 'dense_rank No gaps'],
  jvmOnly: [10, 'All logic runs inside the Spark JVM Data never leaves the JVM No serialization'],
  everyTask: [10, 'This happens for every task (often row by row).'],
} satisfies Record<string, DocQuote>
const N = NOTES_EXECUTION

/* ---------- 02: MapReduce (the notes' Reducer 1 example) ---------- */
const MR_STEPS = ['Map', 'Shuffle', 'Sort', 'Reduce', 'Output']
const MR_PAIRS = [
  { k: 'Electronics', v: 200, m: 0 },
  { k: 'Electronics', v: 400, m: 1 },
  { k: 'Fashion', v: 100, m: 2 },
]
export function MapReduceViz() {
  const s = useStepper(MR_STEPS.length, 2000)
  const st = s.step
  const sorted = st >= 2
  const pairs = sorted ? [...MR_PAIRS].sort((a, b) => a.k.localeCompare(b.k) || a.v - b.v) : MR_PAIRS
  const keyColor = (k: string) => (k === 'Electronics' ? pcolor(0) : pcolor(1))
  const captions: DocQuote[][] = [
    [N.mrLocal, N.mrNoNet],
    [N.mrSend, N.mrExpensive],
    [N.mrSort, N.mrGroup],
    [N.mrOnce, N.mrSum],
    [N.mrWrite, N.mrFile],
  ]
  return (
    <Frame title="Total sales per category, MapReduce style" onReset={s.reset}>
      <StepControls s={s} labels={MR_STEPS} />
      <LayoutGroup>
        <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1.2fr]">
          <div className="space-y-3">
            {[0, 1, 2].map((m) => (
              <div key={m} className="flex min-h-14 items-center gap-3 rounded-2xl bg-canvas p-3">
                <span className="w-20 text-sm font-semibold">Mapper {m + 1}</span>
                {st === 0 &&
                  MR_PAIRS.filter((p) => p.m === m).map((p) => (
                    <motion.span layoutId={`mr-${p.m}`} key={p.m} className="rounded-lg px-2.5 py-1 font-mono text-xs text-white" style={{ background: keyColor(p.k) }}>
                      ({p.k}, {p.v})
                    </motion.span>
                  ))}
              </div>
            ))}
          </div>
          <div className="rounded-2xl border-2 border-ink p-4">
            <div className="text-sm font-semibold">Reducer 1</div>
            <div className="mt-3 flex min-h-24 flex-col gap-2">
              {st >= 1 && st < 3 &&
                pairs.map((p) => (
                  <motion.span layoutId={`mr-${p.m}`} key={p.m} className="w-fit rounded-lg px-2.5 py-1 font-mono text-xs text-white" style={{ background: keyColor(p.k) }}>
                    ({p.k}, {p.v})
                  </motion.span>
                ))}
              {st >= 3 &&
                ['Electronics', 'Fashion'].map((k) => {
                  const vals = MR_PAIRS.filter((p) => p.k === k).map((p) => p.v)
                  return (
                    <motion.div key={k} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 font-mono text-sm">
                      <span className="rounded-lg px-2.5 py-1 text-white" style={{ background: keyColor(k) }}>{k}</span>
                      <span>[{vals.join(', ')}]</span>
                      <span className="font-bold">→ {vals.reduce((a, b) => a + b, 0)}</span>
                    </motion.div>
                  )
                })}
            </div>
            {st === 4 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-lg bg-ink px-3 py-2 font-mono text-xs text-white">
                HDFS / part-r-00001
              </motion.div>
            )}
          </div>
        </div>
      </LayoutGroup>
      <DocNote q={captions[st]} />
    </Frame>
  )
}

/* ---------- 04: what happens when Spark runs ---------- */
export function SparkRunViz() {
  const executors = FACTS.sparkExampleExecutors.value
  const cores = FACTS.sparkExampleCores.value
  const [tasks, setTasks] = useState(8)
  const [round, setRound] = useState(0)
  const slots = executors * cores
  const waves = taskWaves(tasks, slots)
  const shown = (r: number) => Array.from({ length: Math.min(slots, tasks - r * slots) }, (_, i) => r * slots + i)
  return (
    <Frame title={`${executors} executors × ${cores} cores`} hint="Tasks run in rounds of 8" onReset={() => { setTasks(8); setRound(0) }}>
      <div className="flex flex-wrap items-end gap-6">
        <div className="min-w-56 flex-1">
          <Slider label="Tasks in the stage" value={tasks} min={1} max={24} onChange={(v) => { setTasks(v); setRound(0) }} />
        </div>
        <button className="btn btn-primary" onClick={() => setRound((r) => (r + 1) % waves)} disabled={waves < 2}>
          Next round ({round + 1}/{waves})
        </button>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-ink px-3 py-1 text-white">SparkSession</span>→<span className="rounded-full bg-ink px-3 py-1 text-white">Driver</span>→
        <span className="rounded-full bg-ink px-3 py-1 text-white">DAG → stages → {tasks} tasks</span>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: executors }, (_, e) => (
          <div key={e} className="rounded-2xl bg-canvas p-4">
            <div className="text-sm font-semibold">Executor {e + 1}</div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {Array.from({ length: cores }, (_, c) => {
                const t = shown(round)[e * cores + c]
                return (
                  <div key={c} className="relative grid h-16 place-items-center rounded-xl bg-white ring-1 ring-line">
                    <Cpu size={14} className="absolute left-1.5 top-1.5 text-muted" aria-hidden="true" />
                    <AnimatePresence mode="popLayout">
                      {t !== undefined && (
                        <motion.span key={`${round}-${t}`} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} className="rounded-md px-2 py-1 text-xs font-semibold text-white" style={{ background: pcolor(t) }}>
                          T{t + 1}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <DocNote q={tasks > slots ? N.nextRound : N.eightTasks} />
    </Frame>
  )
}

/* ---------- 06: map & reduce ---------- */
export function LambdaViz() {
  const [mode, setMode] = useState<'map' | 'reduce'>('map')
  const [i, setI] = useState(0)
  const nums = mode === 'map' ? [1, 2, 3] : [1, 2, 3, 4]
  const max = nums.length
  const acc = nums.slice(0, i).reduce((a, b) => a + b, 0)
  const expr = nums.slice(0, i).reduce((e, n, k) => (k === 0 ? String(n) : `(${e} + ${n})`), '')
  return (
    <Frame title={mode === 'map' ? 'map(lambda x: x * 2, nums)' : 'reduce(lambda x, y: x + y, nums)'} onReset={() => setI(0)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Function" value={mode} onChange={(v) => { setMode(v); setI(0) }} options={[{ value: 'map', label: 'map()' }, { value: 'reduce', label: 'reduce()' }]} />
        <button className="btn btn-primary" onClick={() => setI((x) => (x >= max ? 0 : x + 1))}>{i >= max ? 'Start again' : 'Apply to next element'}</button>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {nums.map((n, k) => (
          <motion.span key={k} animate={{ scale: k === i - 1 ? 1.15 : 1, opacity: mode === 'reduce' && k < i ? 0.35 : 1 }} className="grid h-12 w-12 place-items-center rounded-xl font-mono text-lg font-bold text-white" style={{ background: pcolor(k) }}>
            {n}
          </motion.span>
        ))}
        <span className="mx-2 text-2xl text-muted" aria-hidden="true">→</span>
        {mode === 'map' ? (
          <div className="flex gap-3">
            {nums.slice(0, i).map((n, k) => (
              <motion.span key={k} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="grid h-12 w-12 place-items-center rounded-xl bg-ink font-mono text-lg font-bold text-white">
                {n * 2}
              </motion.span>
            ))}
          </div>
        ) : (
          <motion.div key={i} initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="rounded-xl bg-ink px-4 py-2 font-mono text-lg text-white">
            {i ? `${expr} = ${acc}` : 'accumulator'}
          </motion.div>
        )}
      </div>
      <DocNote q={mode === 'map' ? [N.mapElem, N.mapN] : N.reduceAgg} />
    </Frame>
  )
}

/* ---------- 07: lazy DAG builder ---------- */
type Op = { name: string; kind: 'narrow' | 'wide' | 'action' }
const OPS: Op[] = [
  { name: 'filter', kind: 'narrow' },
  { name: 'select', kind: 'narrow' },
  { name: 'withColumn', kind: 'narrow' },
  { name: 'groupBy', kind: 'wide' },
  { name: 'join', kind: 'wide' },
  { name: 'orderBy', kind: 'wide' },
  { name: 'show', kind: 'action' },
  { name: 'count', kind: 'action' },
  { name: 'write', kind: 'action' },
]
const KIND_COLOR = { narrow: 'var(--color-p3)', wide: 'var(--color-p2)', action: 'var(--color-p4)' }
export function LazyDagViz() {
  const [plan, setPlan] = useState<Op[]>([{ name: 'read', kind: 'narrow' }, { name: 'filter', kind: 'narrow' }])
  const lastAction = plan.map((p) => p.kind).lastIndexOf('action')
  const shape = planShape(plan.slice(0, lastAction + 1).filter((p) => p.name !== 'read') as { kind: 'narrow' | 'wide' | 'action' }[])
  let stage = 1
  return (
    <Frame title="Build a plan. Nothing runs until an action." onReset={() => setPlan([{ name: 'read', kind: 'narrow' }, { name: 'filter', kind: 'narrow' }])}>
      <div className="flex flex-wrap gap-2">
        {OPS.map((o) => (
          <button key={o.name} onClick={() => setPlan((p) => [...p, o].slice(0, 12))} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 font-mono text-sm hover:bg-white hover:ring-1 hover:ring-line">
            <Plus size={13} aria-hidden="true" />
            <i className="h-2 w-2 rounded-full" style={{ background: KIND_COLOR[o.kind] }} aria-hidden="true" />
            {o.name}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-p3" />narrow</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-p2" />wide (new stage)</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-p4" />action (new job)</span>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <AnimatePresence>
          {plan.map((p, i) => {
            if (p.kind === 'wide' && i <= lastAction) stage++
            const executed = i <= lastAction
            return (
              <motion.div key={i} layout initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} className="flex items-center gap-2">
                {i > 0 && <span className={`h-0.5 w-5 ${executed ? 'bg-ink' : 'bg-line'}`} aria-hidden="true" />}
                <span
                  className={`group relative rounded-xl px-3 py-2 font-mono text-sm ${executed ? 'text-white' : 'border-2 border-dashed bg-white text-ink'}`}
                  style={executed ? { background: KIND_COLOR[p.kind] } : { borderColor: KIND_COLOR[p.kind] }}
                >
                  {p.name}
                  {executed && p.kind !== 'action' && <span className="ml-1.5 text-[0.65rem] opacity-80">S{p.kind === 'wide' ? stage : stage}</span>}
                  {i > 0 && (
                    <button onClick={() => setPlan((pl) => pl.filter((_, k) => k !== i))} className="absolute -right-2 -top-2 hidden rounded-full bg-ink p-0.5 text-white group-hover:block" aria-label={`Remove ${p.name}`}>
                      <X size={11} />
                    </button>
                  )}
                </span>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:max-w-md">
        <Stat label="Jobs (= actions)" value={shape.jobs} />
        <Stat label="Stages (1 + wide)" value={lastAction >= 0 ? shape.stages : 0} />
      </div>
      {lastAction < 0 && <Hint>Dashed boxes are only planned. Add an action to run them.</Hint>}
      <DocNote q={lastAction < 0 ? N.lazyPlan : [N.actionJob, N.stages]} />
    </Frame>
  )
}

/* ---------- 08/13: initial partitions ---------- */
export function PartitionsViz() {
  const [size, setSize] = useState(300)
  const [cores, setCores] = useState(4)
  const parts = initialPartitions(size, cores)
  const waves = taskWaves(parts, cores)
  const bySize = Math.ceil(size / FACTS.maxPartitionBytesMB.value)
  return (
    <Frame title="How many partitions will Spark create?" onReset={() => { setSize(300); setCores(4) }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="File size" value={size} min={10} max={2000} step={10} onChange={setSize} format={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} GB` : `${v} MB`)} />
        <Slider label="Cores (defaultParallelism)" value={cores} min={1} max={16} onChange={setCores} />
      </div>
      <div className="mt-4 rounded-2xl bg-ink px-4 py-3 font-mono text-sm text-white">
        max({cores} cores, ⌈{size} MB / {FACTS.maxPartitionBytesMB.value} MB⌉ = {bySize}) = <b className="text-p5">{parts} partitions</b>
      </div>
      <div className="mt-5 flex flex-wrap gap-1.5">
        <AnimatePresence>
          {Array.from({ length: Math.min(parts, 64) }, (_, i) => (
            <motion.span key={i} layout initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ delay: i * 0.01 }} className="grid h-8 w-8 place-items-center rounded-md text-[0.65rem] font-semibold text-white" style={{ background: pcolor(i % cores) }} title={`Partition ${i + 1} runs on core ${(i % cores) + 1}`}>
              P{i + 1}
            </motion.span>
          ))}
        </AnimatePresence>
        {parts > 64 && <span className="self-center text-sm text-muted">+{parts - 64} more</span>}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Partitions = tasks" value={parts} />
        <Stat label="Run in parallel" value={cores} />
        <Stat label="Rounds of tasks" value={waves} />
      </div>
      <Hint>{bySize < cores ? 'Small file: the core count wins, so every core still gets a partition.' : 'Big file: the file size wins.'}</Hint>
      <DocNote q={bySize < cores ? N.formula : [N.bySize, N.mb128]} />
    </Frame>
  )
}

/* ---------- 08: narrow vs wide ---------- */
const ROWS = [
  { id: 1, k: 'Goa' },
  { id: 2, k: 'Assam' },
  { id: 3, k: 'Punjab' },
  { id: 4, k: 'Goa' },
  { id: 5, k: 'Punjab' },
  { id: 6, k: 'Assam' },
  { id: 7, k: 'Goa' },
  { id: 8, k: 'Assam' },
  { id: 9, k: 'Punjab' },
]
const KEYS = ['Goa', 'Assam', 'Punjab']
export function NarrowWideViz() {
  const [kind, setKind] = useState<'narrow' | 'wide'>('narrow')
  const [ran, setRan] = useState(false)
  const inParts = [ROWS.slice(0, 3), ROWS.slice(3, 6), ROWS.slice(6, 9)]
  const outParts = !ran ? inParts : kind === 'narrow' ? inParts.map((p) => p.filter((r) => r.k !== 'Assam')) : KEYS.map((k) => ROWS.filter((r) => r.k === k))
  return (
    <Frame title={kind === 'narrow' ? "filter(state != 'Assam')" : 'groupBy("state")'} hint="Colour = state key" onReset={() => setRan(false)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Transformation" value={kind} onChange={(v) => { setKind(v); setRan(false) }} options={[{ value: 'narrow', label: 'Narrow: filter' }, { value: 'wide', label: 'Wide: groupBy' }]} />
        <button className="btn btn-primary" onClick={() => setRan((r) => !r)}>{ran ? 'Undo' : 'Run it'}</button>
      </div>
      <LayoutGroup>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {outParts.map((p, i) => (
            <div key={i} className="min-h-40 rounded-2xl bg-canvas p-3">
              <div className="mb-2 text-xs font-semibold text-muted">{ran && kind === 'wide' ? `Shuffle partition ${i + 1}` : `Partition ${i + 1}`}</div>
              <div className="flex flex-col gap-1.5">
                <AnimatePresence>
                  {p.map((r) => (
                    <motion.span key={r.id} layoutId={`nw-${r.id}`} exit={{ opacity: 0, scale: 0.5 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }} className="rounded-lg px-2 py-1 text-xs font-semibold text-white" style={{ background: pcolor(KEYS.indexOf(r.k)) }}>
                      row {r.id} · {r.k}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          ))}
        </div>
      </LayoutGroup>
      <DocNote q={kind === 'narrow' ? [N.narrow1, N.narrow2] : [N.wide1, N.wide2]} />
    </Frame>
  )
}

/* ---------- 08: repartition vs coalesce ---------- */
const START = [9, 2, 6, 1, 7, 3]
export function RepartitionViz() {
  const [parts, setParts] = useState(START)
  const [last, setLast] = useState<string>('6 partitions after a filter')
  const total = START.reduce((a, b) => a + b, 0)
  const repartition = (n: number) => {
    const base = Math.floor(total / n)
    setParts(Array.from({ length: n }, (_, i) => base + (i < total % n ? 1 : 0)))
    setLast(`repartition(${n}): full shuffle, even sizes`)
  }
  const coalesce = (n: number) => {
    if (n >= parts.length) return
    const out = Array.from({ length: n }, () => 0)
    parts.forEach((p, i) => (out[Math.floor((i * n) / parts.length)] += p))
    setParts(out)
    setLast(`coalesce(${n}): merged neighbours, no shuffle`)
  }
  const max = Math.max(...parts)
  return (
    <Frame title="Rebalance or merge?" onReset={() => { setParts(START); setLast('6 partitions after a filter') }}>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost" onClick={() => repartition(8)}>repartition(8)</button>
        <button className="btn btn-ghost" onClick={() => repartition(3)}>repartition(3)</button>
        <button className="btn btn-ghost" onClick={() => coalesce(3)} disabled={parts.length <= 3}>coalesce(3)</button>
        <button className="btn btn-ghost" onClick={() => coalesce(2)} disabled={parts.length <= 2}>coalesce(2)</button>
      </div>
      <p className="mt-4 font-mono text-sm text-muted">{last}</p>
      <div className="mt-3 flex h-48 items-end gap-2">
        {parts.map((p, i) => (
          <motion.div key={`${parts.length}-${i}`} layout initial={{ height: 0 }} animate={{ height: `${(p / max) * 100}%` }} className="flex flex-1 items-start justify-center rounded-t-xl pt-1 text-xs font-semibold text-white" style={{ background: pcolor(i) }}>
            {p}
          </motion.div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-center text-xs text-muted">
        {parts.map((_, i) => (
          <span key={i} className="flex-1">P{i + 1}</span>
        ))}
      </div>
      <DocNote q={[N.repart, N.files]} />
    </Frame>
  )
}

/* ---------- 09: window ranking (employee data from the notes) ---------- */
const EMP = [
  [1, 'Ankit', 100, 10000],
  [2, 'Mohit', 100, 15000],
  [3, 'Vikas', 100, 10000],
  [4, 'Rohit', 100, 5000],
  [5, 'Mudit', 200, 12000],
  [6, 'Agam', 200, 12000],
  [7, 'Sanjay', 200, 9000],
  [8, 'Ashish', 200, 5000],
  [9, 'Mukesh', 300, 6000],
  [10, 'Rakesh', 500, 7000],
] as const
export function WindowViz() {
  const [dept, setDept] = useState<'100' | '200'>('100')
  const rows = useMemo(() => EMP.filter((e) => String(e[2]) === dept).sort((a, b) => b[3] - a[3] || a[0] - b[0]), [dept])
  const r = rankings(rows.map((e) => e[3]))
  return (
    <Frame title='Window.partitionBy("dept_id").orderBy(col("salary").desc())' hint="employee_df from the notes">
      <Seg label="Department" value={dept} onChange={setDept} options={[{ value: '100', label: 'dept_id 100' }, { value: '200', label: 'dept_id 200' }]} />
      <div className="mt-5 overflow-x-auto rounded-2xl ring-1 ring-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas">
            <tr>
              {['emp_name', 'salary', 'row_number', 'rank', 'dense_rank'].map((h) => (
                <th key={h} scope="col" className="px-4 py-2 font-mono font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <AnimatePresence mode="popLayout">
              {rows.map((e, i) => {
                const tie = i > 0 && rows[i - 1][3] === e[3]
                return (
                  <motion.tr key={e[0]} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: i * 0.06 }} className="border-t border-line bg-white">
                    <td className="px-4 py-2">{e[1]}</td>
                    <td className="px-4 py-2 font-mono">{e[3]}</td>
                    <td className="px-4 py-2 font-mono font-semibold">{r[i].row_number}</td>
                    <td className={`px-4 py-2 font-mono font-semibold ${tie ? 'text-p4' : ''}`}>{r[i].rank}</td>
                    <td className={`px-4 py-2 font-mono font-semibold ${tie ? 'text-p1' : ''}`}>{r[i].dense_rank}</td>
                  </motion.tr>
                )
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
      <DocNote pre="Look at the tied salaries:" q={[N.rowNumber, N.rank, N.denseRank]} />
    </Frame>
  )
}

/* ---------- 10: Python UDF round trip ---------- */
export const UDF_STEPS = ['Serialize data from the JVM', 'Send it to a Python process', 'Deserialize it in Python', 'Run your Python function', 'Serialize the result in Python', 'Send it back to the JVM', 'Deserialize it again']
export function UdfViz() {
  const [mode, setMode] = useState<'builtin' | 'udf'>('udf')
  const s = useStepper(UDF_STEPS.length, 1100)
  const inPython = mode === 'udf' && s.step >= 1 && s.step <= 5
  return (
    <Frame title="Where does your function run?" onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Function type" value={mode} onChange={(v) => { setMode(v); s.reset() }} options={[{ value: 'builtin', label: 'Built-in function' }, { value: 'udf', label: 'Python UDF' }]} />
      </div>
      {mode === 'udf' && <div className="mt-4"><StepControls s={s} labels={UDF_STEPS.map((_, i) => `${i + 1}`)} /></div>}
      <div className="relative mt-6 grid grid-cols-2 gap-4">
        <div className="min-h-36 rounded-2xl border-2 border-p1 p-4">
          <div className="text-sm font-semibold text-p1">Spark JVM (executor)</div>
          {!inPython && (
            <motion.div layoutId="udf-row" className="mt-4 w-fit rounded-xl bg-p1 px-3 py-2 font-mono text-xs text-white">
              {mode === 'builtin' ? 'df.filter(col("qty") > 10)' : s.step === 0 ? 'row → bytes' : 'bytes → row'}
            </motion.div>
          )}
        </div>
        <div className={`min-h-36 rounded-2xl border-2 p-4 ${mode === 'udf' ? 'border-p2' : 'border-line opacity-40'}`}>
          <div className="text-sm font-semibold text-p2">Python process</div>
          {inPython && (
            <motion.div layoutId="udf-row" className="mt-4 w-fit rounded-xl bg-p2 px-3 py-2 font-mono text-xs text-white">
              {s.step === 3 ? 'my_udf(qty)' : s.step === 4 ? 'result → bytes' : 'bytes ↔ object'}
            </motion.div>
          )}
        </div>
      </div>
      <DocNote q={mode === 'builtin' ? N.jvmOnly : [[10, UDF_STEPS[s.step]] as DocQuote, N.everyTask]} />
    </Frame>
  )
}
