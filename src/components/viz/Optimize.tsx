import { AnimatePresence, motion } from 'framer-motion'
import { HardDrive, MemoryStick, Server } from 'lucide-react'
import { useState } from 'react'
import { executorMemory, executorSizing, pickJoin, type JoinSize } from '../../lib/calc'
import { FACTS } from '../../lib/facts'
import { pcolor } from '../ui'
import { DocNote, Frame, Hint, Seg, Slider, Stat, StepControls, useStepper, type DocQuote } from './kit'

export const NOTES_OPTIMIZE = {
  recompute: [14, 'If the same DataFrame is used multiple times, Spark will: Recompute it again and again'],
  lazy: [14, 'Lazy operation (nothing happens immediately)'],
  afterAction: [14, 'Data is cached only after an action'],
  fromLineage: [14, 'Recompute the partition from lineage/DAG'],
  fromCache: [14, 'Reads from cache Avoids disk IO'],
  bhj1: [15, 'Small table converted into hash table'],
  bhj2: [15, 'Hash table broadcasted to all executors'],
  bhj3: [15, 'Large table scanned and probed against hash table'],
  shj1: [15, 'Both tables are shuffled by join key'],
  shj2: [15, 'Smaller side builds hash table per partition'],
  shj3: [15, 'Larger side probes that hash table'],
  smj1: [15, 'Shuffle both tables'],
  smj2: [15, 'Sort by join key'],
  smj3: [15, 'Merge matching rows sequentially'],
  noShuffle: [15, 'No shuffle'],
  fastest: [15, 'Fastest join strategy'],
  oom: [15, 'If hash table is too big OOM'],
  smjDefault: [15, 'Default strategy for big data joins.'],
  shjRare: [15, 'Less common in modern Spark, often replaced by Sort Merge Join.'],
  hashDefault: [16, 'This is the default and fastest approach in most cases.'],
  sortConsec: [16, 'Aggregates consecutive rows with same key'],
  sortFits: [16, 'Works even when hash tables cannot fit in memory'],
  analysis: [17, 'Analysis: In this stage, the Catalyst Optimizer analyzes the logical plan to resolve references to named expressions, like resolving column names or table names.'],
  logical: [17, 'Logical Optimization : The optimizer applies rule-based optimizations to the logical plan, such as predicate pushdown or constant folding.'],
  physical: [17, 'Physical Planning : The optimizer generates several physical plans from the logical plan and chooses the most efficient one based on cost estimation.'],
  codegen: [17, 'Code Generation : Finally, the optimizer generates executable bytecode to run the query.'],
  salted1: [18, 'now they will distributed accross 5 parttions intead of one'],
  salted2: [18, 'then we need to write a logic to combine the result for each key'],
  skew1: [18, 'Some tasks run very slow'],
  skew2: [18, 'Others finish quickly'],
  skew3: [18, 'Overall job waits for the slowest task'],
  coalesce: [18, 'it will remove empty partitions and it can also coalesce partititions which have less data'],
  default200: [18, 'by default 200 and some partitions can have empty or very less data.'],
  veryThin1: [19, 'Too many JVMs'],
  veryThin2: [19, 'High JVM startup overhead'],
  fat1: [19, 'Very large heap long GC pauses'],
  fat2: [19, 'Poor fault isolation'],
  ideal: [19, '4-5 cores per executor is ideal'],
  thin: [19, 'Smaller JVM heaps faster GC'],
  evict: [25, 'Execution memory can evict cached data if needed, but storage memory cannot take memory back from execution if execution memory is full.'],
  sharePool: [25, 'Both share the same heap pool.'],
} satisfies Record<string, DocQuote>
const N = NOTES_OPTIMIZE

/* ---------- 14: cache / persist ---------- */
type Level = 'MEMORY_ONLY' | 'MEMORY_AND_DISK' | 'DISK_ONLY'
export function CacheViz() {
  const [level, setLevel] = useState<Level>('MEMORY_AND_DISK')
  const [mem, setMem] = useState(4)
  const [phase, setPhase] = useState<0 | 1 | 2 | 3>(0) // 0 none, 1 cache() called, 2 first action, 3 second action
  const P = 6
  const where = (i: number): 'memory' | 'disk' | 'dropped' => {
    if (level === 'DISK_ONLY') return 'disk'
    if (i < mem) return 'memory'
    return level === 'MEMORY_ONLY' ? 'dropped' : 'disk'
  }
  const reset = () => setPhase(0)
  const steps: DocQuote[] = [N.recompute, N.lazy, N.afterAction, level === 'MEMORY_ONLY' && mem < P ? N.fromLineage : N.fromCache]
  return (
    <Frame title="df.persist(StorageLevel...)" onReset={reset}>
      <div className="flex flex-wrap items-end gap-4">
        <Seg label="Storage level" value={level} onChange={(v) => { setLevel(v); reset() }} options={(['MEMORY_ONLY', 'MEMORY_AND_DISK', 'DISK_ONLY'] as Level[]).map((l) => ({ value: l, label: l }))} />
        <div className="w-56">
          <Slider label="Executor memory fits" value={mem} min={1} max={6} onChange={(v) => { setMem(v); reset() }} format={(v) => `${v} of ${P} partitions`} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-ghost" onClick={() => setPhase(1)} disabled={phase !== 0}>df.cache()</button>
        <button className="btn btn-ghost" onClick={() => setPhase(2)} disabled={phase !== 1}>df.count()</button>
        <button className="btn btn-ghost" onClick={() => setPhase(3)} disabled={phase !== 2}>df.filter(...).count()</button>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_1fr]">
        {(['memory', 'disk', 'dropped'] as const).map((zone) => (
          <div key={zone} className={`min-h-32 rounded-2xl p-3 ${zone === 'dropped' ? 'border-2 border-dashed border-line' : 'bg-canvas'}`}>
            <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              {zone === 'memory' ? <MemoryStick size={15} /> : zone === 'disk' ? <HardDrive size={15} /> : null}
              {zone === 'memory' ? 'Executor memory' : zone === 'disk' ? 'Local disk' : 'Not cached, recompute'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <AnimatePresence>
                {phase >= 2 &&
                  Array.from({ length: P }, (_, i) => i)
                    .filter((i) => where(i) === zone)
                    .map((i) => (
                      <motion.span
                        key={`${level}-${i}`}
                        initial={{ scale: 0, y: -16 }}
                        animate={{ scale: 1, y: 0, rotate: phase === 3 && zone === 'dropped' ? [0, 360] : 0 }}
                        transition={{ delay: i * 0.06, rotate: { duration: 0.8 } }}
                        className={`grid h-9 w-9 place-items-center rounded-lg text-xs font-semibold ${zone === 'dropped' ? 'border-2 border-dashed text-ink' : 'text-white'}`}
                        style={zone === 'dropped' ? { borderColor: pcolor(i) } : { background: pcolor(i) }}
                      >
                        P{i + 1}
                      </motion.span>
                    ))}
              </AnimatePresence>
            </div>
          </div>
        ))}
      </div>
      <DocNote q={steps[phase]} />
    </Frame>
  )
}

/* ---------- 15: join strategies ---------- */
const SIZES: { value: JoinSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
]
const JOIN_TEXT = {
  broadcast: { name: 'Broadcast Hash Join', how: [N.bhj1, N.bhj2, N.bhj3] },
  'shuffle-hash': { name: 'Shuffle Hash Join', how: [N.shj1, N.shj2, N.shj3] },
  'sort-merge': { name: 'Shuffle Sort Merge Join', how: [N.smj1, N.smj2, N.smj3] },
}
export function JoinsViz() {
  const [a, setA] = useState<JoinSize>('large')
  const [b, setB] = useState<JoinSize>('small')
  const strat = pickJoin(a, b)
  const t = JOIN_TEXT[strat]
  return (
    <Frame title="orders ⋈ products" hint="Choose table sizes; Spark picks a strategy">
      <div className="flex flex-wrap gap-6">
        <div>
          <div className="mb-1 text-sm text-muted">orders</div>
          <Seg label="orders size" value={a} onChange={setA} options={SIZES} />
        </div>
        <div>
          <div className="mb-1 text-sm text-muted">products</div>
          <Seg label="products size" value={b} onChange={setB} options={SIZES} />
        </div>
      </div>
      <motion.h4 key={strat} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 text-2xl font-bold">
        {t.name}
      </motion.h4>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {[0, 1, 2].map((e) => (
          <div key={e} className="rounded-2xl bg-canvas p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold"><Server size={13} /> Executor {e + 1}</div>
            <div className="flex flex-wrap gap-1">
              {strat === 'broadcast' ? (
                <>
                  <motion.span key={`h${strat}${e}`} initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 + e * 0.15 }} className="rounded-md bg-p2 px-2 py-1 text-[0.7rem] font-semibold text-white">
                    hash table (copy)
                  </motion.span>
                  <span className="rounded-md bg-p1 px-2 py-1 text-[0.7rem] font-semibold text-white">orders part {e + 1}</span>
                </>
              ) : (
                [0, 1].map((side) => (
                  <motion.span
                    key={`${strat}${e}${side}`}
                    initial={{ x: (side ? 60 : -60) * (e - 1), opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ delay: 0.15 * e + side * 0.1, type: 'spring' }}
                    className="rounded-md px-2 py-1 text-[0.7rem] font-semibold text-white"
                    style={{ background: side ? 'var(--color-p2)' : 'var(--color-p1)' }}
                  >
                    {side ? 'products' : 'orders'} keys {['A–H', 'I–P', 'Q–Z'][e]}
                    {strat === 'sort-merge' ? ' ↑sorted' : side ? ' #hash' : ''}
                  </motion.span>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
      <ol className="mt-4 space-y-1">
        {t.how.map(([, h], i) => (
          <motion.li key={h} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="flex gap-2 text-[0.95rem]">
            <span className="font-semibold text-muted">{i + 1}.</span> {h}
          </motion.li>
        ))}
      </ol>
      <DocNote q={strat === 'broadcast' ? [N.noShuffle, N.fastest, N.oom] : strat === 'sort-merge' ? N.smjDefault : N.shjRare} />
    </Frame>
  )
}

/* ---------- 16: hash vs sort aggregate ---------- */
const AGG_ROWS = ['Electronics', 'Fashion', 'Electronics', 'Grocery', 'Fashion', 'Electronics', 'Grocery', 'Fashion']
export function AggregateViz() {
  const [mode, setMode] = useState<'hash' | 'sort'>('hash')
  const [n, setN] = useState(0)
  const cats = ['Electronics', 'Fashion', 'Grocery']
  const rows = mode === 'sort' ? [...AGG_ROWS].sort() : AGG_ROWS
  const seen = rows.slice(0, n)
  const counts = cats.map((c) => seen.filter((r) => r === c).length)
  return (
    <Frame title="groupBy(category).count()" onReset={() => setN(0)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Strategy" value={mode} onChange={(v) => { setMode(v); setN(0) }} options={[{ value: 'hash', label: 'HashAggregate' }, { value: 'sort', label: 'SortAggregate' }]} />
        <button className="btn btn-primary" onClick={() => setN((x) => (x >= rows.length ? 0 : x + 1))}>{n >= rows.length ? 'Start again' : 'Process next row'}</button>
      </div>
      {mode === 'sort' && <p className="mt-3 text-sm text-muted">Sort operator ran first: rows are now ordered by key.</p>}
      <div className="mt-5 flex flex-wrap gap-1.5">
        {rows.map((r, i) => (
          <motion.span layout key={`${mode}-${i}`} animate={{ opacity: i < n ? 0.35 : 1, scale: i === n - 1 ? 1.1 : 1 }} className="rounded-lg px-2 py-1 text-xs font-semibold text-white" style={{ background: pcolor(cats.indexOf(r)) }}>
            {r}
          </motion.span>
        ))}
      </div>
      <div className="mt-5 rounded-2xl bg-ink p-4 font-mono text-sm text-white">
        {mode === 'hash' ? (
          <div>
            {'{ '}
            {cats.map((c, i) => (
              <motion.span key={c} animate={{ color: seen[seen.length - 1] === c ? '#F2C14E' : '#FFFFFF' }}>
                "{c}" → {counts[i]}
                {i < 2 ? ', ' : ''}
              </motion.span>
            ))}
            {' }'}
            <div className="mt-1 text-xs text-white/60">in-memory hash table: every key is held at once</div>
          </div>
        ) : (
          <div>
            current key: {seen.length ? seen[seen.length - 1] : '—'} · count {seen.length ? seen.filter((r) => r === seen[seen.length - 1]).length : 0}
            <div className="mt-1 text-xs text-white/60">emitted: {cats.filter((c, i) => counts[i] && seen[seen.length - 1] !== c && seen.includes(c)).map((c) => `${c}=${counts[cats.indexOf(c)]}`).join(', ') || 'nothing yet'}</div>
          </div>
        )}
      </div>
      <DocNote q={mode === 'hash' ? N.hashDefault : [N.sortConsec, N.sortFits]} />
    </Frame>
  )
}

/* ---------- 17: Catalyst ---------- */
const CAT_STEPS = ['Analysis', 'Logical Optimization', 'Physical Planning', 'Code Generation']
const CAT_PLAN = [
  "Filter (state = 'Goa')\n+- Project [order_id, state]\n   +- Filter (order_status = 'PLACED')\n      +- Relation orders [order_id#0, ..., order_status#5, state#6]",
  "Project [order_id, state]\n+- Filter (order_status = 'PLACED' AND state = 'Goa')\n   +- Relation orders",
  "Candidate A: Scan → Filter → Project\nCandidate B: Scan(PushedFilters) → Project   ← cheapest",
  'WholeStageCodegen\n+- Project [order_id, state]\n   +- Filter ...\n      +- FileScan csv [PushedFilters: ...]',
]
const CAT_TEXT: DocQuote[] = [N.analysis, N.logical, N.physical, N.codegen]
export function CatalystViz() {
  const s = useStepper(4, 2400)
  const [typo, setTypo] = useState(false)
  return (
    <Frame title="One query through Catalyst" hint="Simplified plans for illustration" onReset={() => { s.reset(); setTypo(false) }}>
      <pre className="overflow-x-auto rounded-xl bg-canvas px-4 py-3 font-mono text-xs sm:text-sm">
        {typo ? 'df_orders.select("oort").show()' : `df_orders.filter(col("order_status") =='PLACED')\n  .select("order_id","state")\n  .filter(col("state") == 'Goa').explain(True)`}
      </pre>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <StepControls s={s} labels={CAT_STEPS} />
        <button className="btn btn-ghost" onClick={() => { setTypo((t) => !t); s.reset() }} aria-pressed={typo}>
          {typo ? 'Fix the typo' : 'Try a typo'}
        </button>
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-4">
        {CAT_STEPS.map((c, i) => (
          <motion.div key={c} animate={{ opacity: i <= s.step ? 1 : 0.35, y: i === s.step ? -4 : 0 }} className="rounded-xl px-3 py-2 text-center text-sm font-semibold text-white" style={{ background: typo && i === 0 ? 'var(--color-bad)' : pcolor(i) }}>
            {c}
          </motion.div>
        ))}
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.pre key={`${s.step}${typo}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 overflow-x-auto rounded-xl bg-ink p-4 font-mono text-xs leading-relaxed text-white sm:text-sm">
          {typo ? 'AnalysisException: cannot resolve column "oort"' : CAT_PLAN[s.step]}
        </motion.pre>
      </AnimatePresence>
      {typo && <Hint>AnalysisException: there is no column called "oort".</Hint>}
      <DocNote q={typo ? N.analysis : CAT_TEXT[s.step]} />
    </Frame>
  )
}

/* ---------- 18: AQE skew + salting, coalescing ---------- */
export function AqeViz() {
  const [tab, setTab] = useState<'skew' | 'coalesce'>('skew')
  const [salted, setSalted] = useState(false)
  const [aqe, setAqe] = useState(false)
  const skew = salted ? [20, 20, 20, 20, 20, 9, 7, 8] : [100, 9, 7, 8]
  const shuffle = [14, 0, 2, 0, 0, 11, 1, 0, 0, 3, 0, 12, 0, 0, 2, 0]
  const coalesced = [14, 13, 12, 15]
  const parts = tab === 'skew' ? skew : aqe ? coalesced : shuffle
  const max = Math.max(...parts, 1)
  return (
    <Frame title={tab === 'skew' ? 'One hot key (product_id = 1)' : 'Shuffle partitions after groupBy'} hint="Illustrative sizes" onReset={() => { setSalted(false); setAqe(false) }}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Problem" value={tab} onChange={setTab} options={[{ value: 'skew', label: 'Partition skew' }, { value: 'coalesce', label: 'Too many tiny partitions' }]} />
        {tab === 'skew' ? (
          <button className="btn btn-primary" onClick={() => setSalted((x) => !x)}>{salted ? 'Remove salt' : 'Salt the hot key'}</button>
        ) : (
          <button className="btn btn-primary" onClick={() => setAqe((x) => !x)}>{aqe ? 'Disable AQE' : 'spark.sql.adaptive.enabled = True'}</button>
        )}
      </div>
      <div className="mt-6 flex h-52 items-end gap-1.5">
        {parts.map((p, i) => (
          <motion.div key={`${tab}-${salted}-${aqe}-${i}`} initial={{ height: 0 }} animate={{ height: `${Math.max(2, (p / max) * 100)}%` }} transition={{ delay: i * 0.03 }} className="flex flex-1 items-start justify-center rounded-t-lg pt-1 text-[0.65rem] font-semibold text-white" style={{ background: p === 0 ? 'var(--color-line)' : tab === 'skew' && (salted ? i < 5 : i === 0) ? 'var(--color-p4)' : pcolor(i + 1) }}>
            {tab === 'skew' && (salted ? i < 5 : i === 0) ? (salted ? `key_${i + 1}` : 'key 1') : p || ''}
          </motion.div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Partitions" value={parts.length} />
        <Stat label="Largest" value={max} />
        <Stat label="Empty" value={parts.filter((p) => p === 0).length} />
      </div>
      <DocNote q={tab === 'skew' ? (salted ? [N.salted1, N.salted2] : [N.skew1, N.skew2, N.skew3]) : aqe ? N.coalesce : N.default200} />
    </Frame>
  )
}

/* ---------- 19: executor sizing ---------- */
export function ExecutorsViz() {
  const [nodes, setNodes] = useState(6)
  const [cpn, setCpn] = useState(16)
  const [mpn, setMpn] = useState(64)
  const [cpe, setCpe] = useState(FACTS.idealCoresPerExecutor.value)
  const r = executorSizing({ nodes, coresPerNode: cpn, memPerNodeGB: mpn, coresPerExecutor: cpe })
  const verdict: { label: string; q: DocQuote[] } = cpe === 1 ? { label: 'Very thin:', q: [N.veryThin1, N.veryThin2] } : cpe >= 8 ? { label: 'Fat-leaning:', q: [N.fat1, N.fat2] } : cpe >= 4 && cpe <= 5 ? { label: 'Recommended:', q: [N.ideal] } : { label: 'Thin executors:', q: [N.thin] }
  return (
    <Frame title="Size your executors" hint="Defaults are the worked example from the notes" onReset={() => { setNodes(6); setCpn(16); setMpn(64); setCpe(5) }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Slider label="Nodes" value={nodes} min={1} max={12} onChange={setNodes} />
        <Slider label="Cores per node" value={cpn} min={4} max={32} onChange={setCpn} />
        <Slider label="Memory per node" value={mpn} min={16} max={256} step={8} onChange={setMpn} format={(v) => `${v} GB`} />
        <Slider label="Cores per executor" value={cpe} min={1} max={Math.max(1, cpn - 1)} onChange={setCpe} />
      </div>
      <div className="mt-5 rounded-2xl bg-canvas p-4">
        <div className="mb-2 text-sm font-semibold">One node: {cpn} cores, {mpn} GB · reserve {FACTS.osReservedCores.value} core + {FACTS.reservedNodeMemGB.value} GB for OS & daemons</div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: Math.min(r.executorsPerNode, 15) }, (_, e) => (
            <motion.div key={`${cpe}-${e}`} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: e * 0.04 }} className="rounded-xl p-2 text-white" style={{ background: pcolor(e) }}>
              <div className="text-[0.7rem] font-semibold">Executor {e + 1}</div>
              <div className="mt-1 flex max-w-36 flex-wrap gap-0.5">
                {Array.from({ length: cpe }, (_, c) => (
                  <i key={c} className="block h-2.5 w-2.5 rounded-sm bg-white/85" />
                ))}
              </div>
              <div className="mt-1 text-[0.7rem]">{r.memPerExecutor.toFixed(1)} GB</div>
            </motion.div>
          ))}
          <div className="rounded-xl border-2 border-dashed border-muted/40 p-2 text-[0.7rem] text-muted">OS · 1 core</div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Executors per node" value={r.executorsPerNode} />
        <Stat label="Total executors" value={r.totalExecutors} />
        <Stat label="Total cores" value={r.totalCores} />
        <Stat label="Heap per executor" value={`~${Math.floor(r.memPerExecutor)} GB`} />
      </div>
      <DocNote pre={verdict.label} q={verdict.q} />
    </Frame>
  )
}

/* ---------- 25: executor memory regions ---------- */
export function MemoryViz() {
  const [gb, setGb] = useState(4)
  const [execUse, setExecUse] = useState(0.5)
  const mb = gb * 1024
  const m = executorMemory(mb)
  const total = mb + m.overhead
  const pct = (v: number) => `${(v / total) * 100}%`
  const exec = m.unified * execUse
  const storage = m.unified - exec
  const regions = [
    { label: 'Reserved', v: m.reserved, color: 'var(--color-ink)' },
    { label: 'User', v: m.user, color: 'var(--color-p5)' },
    { label: 'Execution', v: exec, color: 'var(--color-p2)' },
    { label: 'Storage', v: storage, color: 'var(--color-p1)' },
    { label: 'Overhead', v: m.overhead, color: 'var(--color-muted)' },
  ]
  return (
    <Frame title="Inside one executor" onReset={() => { setGb(4); setExecUse(0.5) }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="spark.executor.memory" value={gb} min={1} max={32} onChange={setGb} format={(v) => `${v} GB`} />
        <Slider label="Execution demand (shuffles, joins, sorts)" value={execUse} min={0.1} max={0.95} step={0.05} onChange={setExecUse} format={(v) => `${Math.round(v * 100)}% of unified`} />
      </div>
      <div className="mt-6 flex h-16 w-full overflow-hidden rounded-2xl ring-1 ring-line">
        {regions.map((r) => (
          <motion.div key={r.label} animate={{ width: pct(r.v) }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} className="grid place-items-center overflow-hidden text-[0.7rem] font-semibold text-white" style={{ background: r.color }} title={`${r.label}: ${Math.round(r.v)} MB`}>
            <span className="truncate px-1">{r.label}</span>
          </motion.div>
        ))}
      </div>
      <div className="mt-2 flex text-[0.7rem] text-muted">
        <span style={{ width: pct(mb) }} className="border-t-2 border-ink pt-1">on-heap: spark.executor.memory</span>
        <span className="flex-1 border-t-2 border-muted pt-1 pl-1">overhead</span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        {regions.map((r) => (
          <Stat key={r.label} label={r.label} value={`${Math.round(r.v)} MB`} tone={r.label === 'Reserved' ? undefined : r.color} />
        ))}
      </div>
      <p className="mt-4 font-mono text-xs text-muted sm:text-sm">
        unified = ({mb} − {FACTS.reservedMB.value}) × {FACTS.memoryFraction.value} = {Math.round(m.unified)} MB · user = ({mb} − {FACTS.reservedMB.value}) × {(1 - FACTS.memoryFraction.value).toFixed(1)} = {Math.round(m.user)} MB · overhead = max(10%, 384 MB) = {Math.round(m.overhead)} MB
      </p>
      <DocNote q={execUse > 0.7 ? N.evict : N.sharePool} />
    </Frame>
  )
}
