import { AnimatePresence, motion } from 'framer-motion'
import { HardDrive, Plus, Search, Server, Zap } from 'lucide-react'
import { useCallback, useState } from 'react'
import { pcolor } from '../ui'
import { DocNote, Frame, Pill, Seg, Slider, Stat, StepControls, useStepper, useTicker, type DocQuote } from './kit'

export const NOTES_TUNING = {
  hash: [15, 'Hash = building an in memory hash table on the join key.'],
  bucketLoc: [15, 'Hash value decides bucket location'],
  o1: [15, 'Lookup becomes constant time (O1)'],
  smjShuffle: [15, 'Shuffle both tables'],
  smjSort: [15, 'Sort by join key'],
  smjMerge: [15, 'Merge matching rows sequentially'],
  smjWhy: [15, 'Sorting allows streaming Safer for very large datasets'],
  catalystVsTungsten: [17, 'Catalyst decides what to do Tungsten decides how fast it runs'],
  wscg: [17, 'Fuses multiple operators (filter, project, join) into one loop'],
  vector: [17, 'Processes data in batches instead of row by row'],
  staticPlan: [18, 'Once a plan is created, Spark cannot change it even if it is bad.'],
  wrongPick: [18, 'If estimates are wrong, Spark may pick: Sort Merge Join instead of Broadcast Join'],
  runtime: [18, 'during shuffle it calculates runtime stats and get the latest view of data count/size , skewness etc'],
  fatCons: [19, 'One executor failure loses all memory and all running tasks'],
  fatGc: [19, 'Very large heap long GC pauses'],
  thinPros: [19, 'Smaller JVM heaps faster GC Better fault isolation Failures affect fewer tasks'],
  veryThin: [19, 'You waste memory and CPU on managing executors, not on processing data.'],
  request: [19, 'requests more executors when there is pending work'],
  release: [19, 'releases executors when they stay idle'],
  exponential: [19, 'an application will add 1 executor in the first round, and then 2, 4, 8 and so on executors in the subsequent rounds.'],
  utilization: [19, 'Dynamic allocation optimizes cluster utilization, not individual job speed.'],
  essLost: [19, 'dynamic allocation may remove an executor before the shuffle completes, in which case the shuffle files written by that executor must be recomputed unnecessarily.'],
  essSaved: [19, 'If the service is enabled, Spark executors will fetch shuffle files from the service instead of from each other.'],
} satisfies Record<string, DocQuote>
const N = NOTES_TUNING

/* ---------- 15: hashing ---------- */
const KEYS0 = ['Goa', 'Assam', 'Punjab', 'Delhi', 'Kerala', 'Bihar']
function hash(s: string) {
  let h = 7
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1000
  return h
}
export function HashingViz() {
  const [buckets, setBuckets] = useState(4)
  const [keys, setKeys] = useState(KEYS0.slice(0, 4))
  const [input, setInput] = useState('Kerala')
  const [find, setFind] = useState<string | null>(null)
  const b = (k: string) => hash(k) % buckets
  const add = () => {
    const k = input.trim()
    if (k && !keys.includes(k)) setKeys((x) => [...x, k].slice(-10))
  }
  return (
    <Frame title="Build a hash table on the join key" onReset={() => { setKeys(KEYS0.slice(0, 4)); setFind(null) }}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="text-muted">Key</span>
          <input value={input} onChange={(e) => setInput(e.target.value)} className="mt-1 block h-10 w-40 rounded-full bg-white px-4 ring-1 ring-line" />
        </label>
        <button className="btn btn-primary" onClick={add}><Plus size={15} /> Insert</button>
        <button className="btn btn-ghost" onClick={() => setFind(input.trim())}><Search size={15} /> Look up</button>
        <div className="w-44"><Slider label="Buckets" value={buckets} min={2} max={6} onChange={setBuckets} /></div>
      </div>
      <div className="mt-4 rounded-xl bg-ink px-4 py-2 font-mono text-xs text-white sm:text-sm">
        hash("{input}") = {hash(input)} → {hash(input)} mod {buckets} = <b className="text-p5">bucket {b(input)}</b>
      </div>
      <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${buckets}, minmax(0,1fr))` }}>
        {Array.from({ length: buckets }, (_, i) => {
          const hit = find !== null && b(find) === i
          return (
            <motion.div key={i} animate={{ scale: hit ? 1.04 : 1 }} className={`min-h-24 rounded-xl p-2 ${hit ? 'bg-p5/30 ring-2 ring-p5' : 'bg-canvas'}`}>
              <div className="text-[0.7rem] font-semibold text-muted">bucket {i}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                <AnimatePresence>
                  {keys.filter((k) => b(k) === i).map((k) => (
                    <motion.span key={k} layout initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
                      <Pill color={find === k ? 'var(--color-good)' : pcolor(KEYS0.indexOf(k) + 1)}>{k}</Pill>
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )
        })}
      </div>
      {find !== null && <p className="mt-3 text-sm">{keys.includes(find) ? `Found "${find}" by checking one bucket, not ${keys.length} keys.` : `"${find}" is not in bucket ${b(find)}, so it is not in the table.`}</p>}
      <DocNote q={find !== null ? N.o1 : N.hash} />
    </Frame>
  )
}

/* ---------- 15: sort-merge join, step by step ---------- */
const LEFT = [101, 101, 205, 318, 412, 507]
const RIGHT = [101, 205, 205, 412, 640]
export function SortMergeViz() {
  const [i, setI] = useState(0)
  const [j, setJ] = useState(0)
  const [out, setOut] = useState<string[]>([])
  const done = i >= LEFT.length || j >= RIGHT.length
  const step = () => {
    if (done) return
    const a = LEFT[i], b = RIGHT[j]
    if (a === b) {
      let jj = j
      const m: string[] = []
      while (jj < RIGHT.length && RIGHT[jj] === a) { m.push(`${a}⋈${RIGHT[jj]}`); jj++ }
      setOut((o) => [...o, ...m])
      setI(i + 1)
    } else if (a < b) setI(i + 1)
    else setJ(j + 1)
  }
  const reset = () => { setI(0); setJ(0); setOut([]) }
  const Row = ({ vals, p, c, name }: { vals: number[]; p: number; c: string; name: string }) => (
    <div>
      <div className="mb-1 text-xs font-semibold text-muted">{name} (sorted by product_id)</div>
      <div className="flex gap-1.5">
        {vals.map((v, k) => (
          <motion.span key={k} animate={{ y: k === p ? -6 : 0, opacity: k < p ? 0.35 : 1 }} className={`grid h-10 w-12 place-items-center rounded-lg font-mono text-sm text-white ${k === p ? 'ring-4 ring-p5' : ''}`} style={{ background: c }}>{v}</motion.span>
        ))}
      </div>
    </div>
  )
  return (
    <Frame title="Merge two sorted partitions" hint="After shuffle + sort, one pass with two pointers" onReset={reset}>
      <button className="btn btn-primary" onClick={step} disabled={done}>{done ? 'Merge finished' : 'Advance pointers'}</button>
      <div className="mt-5 space-y-4">
        <Row vals={LEFT} p={i} c="var(--color-p1)" name="orders" />
        <Row vals={RIGHT} p={j} c="var(--color-p2)" name="products" />
      </div>
      <div className="mt-4 flex min-h-10 flex-wrap gap-1.5 rounded-xl bg-canvas p-2">
        <span className="text-xs text-muted">output:</span>
        {out.map((o, k) => <motion.span key={k} initial={{ scale: 0 }} animate={{ scale: 1 }}><Pill color="var(--color-good)">{o}</Pill></motion.span>)}
      </div>
      <DocNote q={done ? N.smjWhy : N.smjMerge} />
    </Frame>
  )
}

/* ---------- 17: Tungsten code generation ---------- */
export function CodegenViz() {
  const [mode, setMode] = useState<'volcano' | 'wscg' | 'vector'>('volcano')
  const [n, setN] = useState(0)
  const ROWS = 8
  const ops = ['Scan', 'Filter', 'Project', 'Aggregate']
  const callsPerRow = mode === 'volcano' ? ops.length : 1
  const batch = mode === 'vector' ? 4 : 1
  const processed = Math.min(n * batch, ROWS)
  const calls = mode === 'vector' ? Math.ceil(processed / 4) : processed * callsPerRow
  return (
    <Frame title="Same query, three ways to execute it" hint="Illustrative call counts" onReset={() => setN(0)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Execution" value={mode} onChange={(v) => { setMode(v); setN(0) }} options={[{ value: 'volcano', label: 'Operator by operator' }, { value: 'wscg', label: 'WholeStageCodegen' }, { value: 'vector', label: 'Vectorized batches' }]} />
        <button className="btn btn-primary" onClick={() => setN((x) => (processed >= ROWS ? 0 : x + 1))}>{processed >= ROWS ? 'Start again' : mode === 'vector' ? 'Process a batch' : 'Process a row'}</button>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {mode === 'volcano'
          ? ops.map((o, k) => <span key={o} className="flex items-center gap-2">{k > 0 && <span className="text-muted">→</span>}<Pill color={pcolor(k)}>{o}()</Pill></span>)
          : <Pill color="var(--color-ink)">one fused loop: scan + filter + project + aggregate</Pill>}
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {Array.from({ length: ROWS }, (_, k) => (
          <motion.span key={`${mode}-${k}`} animate={{ background: k < processed ? 'var(--color-p3)' : 'var(--color-line)', scale: k >= processed - batch && k < processed ? 1.15 : 1 }} className="grid h-9 w-9 place-items-center rounded-lg text-xs font-semibold text-white">r{k + 1}</motion.span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Stat label="Rows processed" value={`${processed}/${ROWS}`} />
        <Stat label="Function calls" value={calls} tone={mode === 'volcano' ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <DocNote q={mode === 'volcano' ? N.catalystVsTungsten : mode === 'wscg' ? N.wscg : N.vector} />
    </Frame>
  )
}

/* ---------- 18: AQE switching join strategy at runtime ---------- */
export function AqeSwitchViz() {
  const [aqe, setAqe] = useState(false)
  const s = useStepper(3, 1800)
  const switched = aqe && s.step >= 2
  return (
    <Frame title="df_skewed.join(df_products_filtered, product_id)" hint="products is filtered to product_id <= 100, so it ends up tiny" onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="AQE" value={aqe ? 'on' : 'off'} onChange={(v) => { setAqe(v === 'on'); s.reset() }} options={[{ value: 'off', label: 'AQE off (static plan)' }, { value: 'on', label: 'spark.sql.adaptive.enabled = True' }]} />
      </div>
      <div className="mt-4"><StepControls s={s} labels={['Plan from estimates', 'Shuffle stage runs', aqe ? 'Re-plan with runtime stats' : 'Keep the plan']} /></div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-4">
          <div className="text-xs font-semibold text-muted">products size</div>
          <div className="mt-2 space-y-2 text-sm">
            <div className="flex items-center justify-between">estimate before running <b>12 MB file, unknown after filter</b></div>
            {s.step >= 1 && <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center justify-between">runtime stats after filter <b className="text-good">100 rows</b></motion.div>}
          </div>
        </div>
        <motion.div key={String(switched)} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 18 }} className={`rounded-2xl p-4 text-white ${switched ? 'bg-good' : 'bg-ink'}`}>
          <div className="text-xs opacity-75">Physical join</div>
          <div className="font-display text-2xl font-bold">{switched ? 'BroadcastHashJoin' : 'SortMergeJoin'}</div>
          <div className="mt-1 text-sm opacity-85">{switched ? 'small side broadcast, no further shuffle' : 'both sides shuffled and sorted'}</div>
        </motion.div>
      </div>
      <DocNote q={s.step === 0 ? N.wrongPick : aqe ? N.runtime : N.staticPlan} />
    </Frame>
  )
}

/* ---------- 19: fat vs thin vs very thin executors ---------- */
export function FatThinViz() {
  const [kind, setKind] = useState<'fat' | 'thin' | 'very'>('thin')
  const [crash, setCrash] = useState(false)
  const cfg = { fat: { n: 1, cores: 15, mem: 58 }, thin: { n: 3, cores: 5, mem: 19 }, very: { n: 15, cores: 1, mem: 3.5 } }[kind]
  const q = crash && kind === 'fat' ? N.fatCons : kind === 'fat' ? N.fatGc : kind === 'very' ? N.veryThin : N.thinPros
  return (
    <Frame title="One node: 16 cores, 64 GB" hint="1 core and ~6 GB reserved for the OS" onReset={() => setCrash(false)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Layout" value={kind} onChange={(v) => { setKind(v); setCrash(false) }} options={[{ value: 'fat', label: 'Fat (1 executor)' }, { value: 'thin', label: 'Thin (5 cores each)' }, { value: 'very', label: 'Very thin (1 core each)' }]} />
        <button className="btn btn-ghost" onClick={() => setCrash(true)} disabled={crash}><Zap size={15} /> Crash one executor</button>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 rounded-2xl bg-canvas p-3">
        {Array.from({ length: cfg.n }, (_, e) => {
          const dead = crash && e === 0
          return (
            <motion.div key={`${kind}-${e}`} layout initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: dead ? 0.35 : 1 }} transition={{ delay: e * 0.03 }} className={`rounded-xl p-2 text-white ${dead ? 'ring-2 ring-bad' : ''}`} style={{ background: dead ? 'var(--color-bad)' : pcolor(e), flexBasis: kind === 'fat' ? '100%' : kind === 'thin' ? 'calc(33% - 0.5rem)' : '3.6rem' }}>
              <div className="text-[0.7rem] font-semibold">{kind === 'very' ? `E${e + 1}` : `Executor ${e + 1}`}</div>
              <div className="mt-1 flex flex-wrap gap-0.5">{Array.from({ length: cfg.cores }, (_, c) => <i key={c} className="block h-2.5 w-2.5 rounded-sm bg-white/85" />)}</div>
              {kind !== 'very' && <div className="mt-1 text-[0.7rem]">{cfg.mem} GB heap</div>}
            </motion.div>
          )
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="JVMs per node" value={cfg.n} />
        <Stat label="Tasks lost in a crash" value={crash ? cfg.cores : '-'} tone={crash ? 'var(--color-bad)' : undefined} />
        <Stat label="GC pause (relative)" value={kind === 'fat' ? 'long' : kind === 'thin' ? 'short' : 'tiny'} />
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 19: dynamic allocation ---------- */
interface DaState { t: number; queue: number; execs: number; idle: number[]; round: number; backlog: number; history: number[] }
const DA0: DaState = { t: 0, queue: 0, execs: 1, idle: [0], round: 1, backlog: 0, history: [1] }
export function DynAllocViz() {
  const [dynamic, setDynamic] = useState(true)
  const [maxE, setMaxE] = useState(8)
  const [st, setSt] = useState<DaState>(DA0)
  const [run, setRun] = useState(false)
  const MIN = 1
  const tick = useCallback(() => {
    setSt((s) => {
      let { queue, execs, idle, round, backlog } = s
      const work = Math.min(queue, execs * 2)
      queue -= work
      if (!dynamic) {
        execs = 4
      } else {
        if (queue > 0) backlog += 1
        else { backlog = 0; round = 1 }
        if (backlog >= 2 && execs < maxE) {
          execs = Math.min(maxE, execs + round)
          round *= 2
          backlog = 0
        }
        idle = Array.from({ length: execs }, (_, i) => (work > i * 2 ? 0 : (idle[i] ?? 0) + 1))
        const removable = idle.filter((x) => x >= 4).length
        if (queue === 0 && removable > 0 && execs > MIN) execs = Math.max(MIN, execs - removable)
        idle = idle.slice(0, execs)
      }
      return { t: s.t + 1, queue, execs, idle, round, backlog, history: [...s.history, execs].slice(-40) }
    })
  }, [dynamic, maxE])
  useTicker(run, 450, tick)
  const reset = () => { setSt({ ...DA0, execs: dynamic ? 1 : 4, history: [dynamic ? 1 : 4] }); setRun(false) }
  const q = !dynamic ? N.utilization : st.queue > 0 ? (st.round > 2 ? N.exponential : N.request) : st.t > 0 ? N.release : N.request
  return (
    <Frame title="Executors follow the workload" hint="Illustrative: each executor clears 2 tasks per tick, idle timeout = 4 ticks" onReset={reset}>
      <div className="flex flex-wrap items-end gap-3">
        <Seg label="Allocation" value={dynamic ? 'dyn' : 'static'} onChange={(v) => { setDynamic(v === 'dyn'); setSt({ ...DA0, execs: v === 'dyn' ? 1 : 4, history: [v === 'dyn' ? 1 : 4] }) }} options={[{ value: 'static', label: 'Static (4 executors)' }, { value: 'dyn', label: 'Dynamic allocation' }]} />
        <button className="btn btn-primary" onClick={() => { setSt((s) => ({ ...s, queue: s.queue + 60 })); setRun(true) }}><Plus size={15} /> Submit 60 tasks</button>
        <button className="btn btn-ghost" onClick={() => setRun((r) => !r)}>{run ? 'Pause clock' : 'Run clock'}</button>
        {dynamic && <div className="w-48"><Slider label="maxExecutors" value={maxE} min={2} max={16} onChange={setMaxE} /></div>}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_1.4fr]">
        <div className="space-y-3">
          <div className="rounded-2xl bg-canvas p-3">
            <div className="text-xs text-muted">Pending tasks</div>
            <div className="mt-1 flex flex-wrap gap-0.5">{Array.from({ length: Math.min(st.queue, 80) }, (_, i) => <i key={i} className="block h-2 w-2 rounded-sm bg-p2" />)}</div>
            <div className="mt-1 font-display text-xl font-bold">{st.queue}</div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <AnimatePresence>
              {Array.from({ length: st.execs }, (_, i) => (
                <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1, opacity: (st.idle[i] ?? 0) > 1 ? 0.45 : 1 }} exit={{ scale: 0 }} className="grid h-9 w-9 place-items-center rounded-lg text-white" style={{ background: pcolor(i) }}><Server size={14} /></motion.span>
              ))}
            </AnimatePresence>
          </div>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="text-xs text-muted">Executors over time</div>
          <div className="mt-2 flex h-28 items-end gap-[3px]">
            {st.history.map((h, i) => <motion.span key={i} initial={{ height: 0 }} animate={{ height: `${(h / 16) * 100}%` }} className="flex-1 rounded-t-sm bg-p1" />)}
          </div>
        </div>
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 19: external shuffle service ---------- */
export function ShuffleServiceViz() {
  const [ess, setEss] = useState(false)
  const s = useStepper(3, 1700)
  const removed = s.step >= 1
  const fetched = s.step >= 2
  return (
    <Frame title="An executor is removed mid-job" onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="External shuffle service" value={ess ? 'on' : 'off'} onChange={(v) => { setEss(v === 'on'); s.reset() }} options={[{ value: 'off', label: 'No shuffle service' }, { value: 'on', label: 'External shuffle service' }]} />
      </div>
      <div className="mt-4"><StepControls s={s} labels={['Stage 1 writes shuffle files', 'Executor A goes idle and is removed', 'Stage 2 fetches the files']} /></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="text-xs font-semibold text-muted">Node 1</div>
          <motion.div animate={{ opacity: removed ? 0.25 : 1 }} className="mt-2 rounded-xl bg-p1 px-3 py-2 text-sm font-semibold text-white">Executor A {removed && '(removed)'}</motion.div>
          <div className={`mt-2 rounded-xl p-2 ${ess ? 'bg-p3/15 ring-1 ring-p3' : ''}`}>
            {ess && <div className="mb-1 text-[0.7rem] font-semibold text-p3">shuffle service (long-running)</div>}
            <div className="flex gap-1">
              {[0, 1, 2].map((f) => (
                <motion.span key={f} animate={{ opacity: removed && !ess ? 0.2 : 1 }} className="flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-mono text-[0.65rem] ring-1 ring-line"><HardDrive size={10} /> shuffle_{f}</motion.span>
              ))}
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="text-xs font-semibold text-muted">Node 2</div>
          <div className="mt-2 rounded-xl bg-p2 px-3 py-2 text-sm font-semibold text-white">Executor B (stage 2)</div>
          {fetched && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`mt-2 rounded-xl px-3 py-2 text-sm font-semibold ${ess ? 'bg-good/15 text-good' : 'bg-bad/15 text-bad'}`}>
              {ess ? 'Fetched shuffle files from the service' : 'Files gone: recompute stage 1'}
            </motion.div>
          )}
        </div>
      </div>
      <DocNote q={fetched ? (ess ? N.essSaved : N.essLost) : N.release} />
    </Frame>
  )
}
