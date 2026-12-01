import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Eye, FileJson, HardDrive, Laptop, MemoryStick, Play, Server, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { pcolor } from '../ui'
import { DocNote, Frame, Pill, Seg, Slider, Stat, StepControls, useStepper, useTicker, type DocQuote } from './kit'

export const NOTES_PRODUCTION = {
  cli: [20, 'Anything passed here overrides everything else.'],
  builder: [20, 'Used only if not overridden by spark-submit.'],
  defaults: [20, 'Applies to: all applications unless overridden by 1 or 2'],
  internal: [20, 'Used only if nothing else is set.'],
  nested: [21, 'df.select("customer.customer_id","customer.name", "items",'],
  explode: [21, '# use exploded to convert list into rows'],
  schemaBest: [21, '# pass schema of your json (best practice)'],
  dict: [22, 'Dictionary encoding repeated values stored once'],
  rle: [22, 'Run Length Encoding repeating values compressed'],
  bitpack: [22, 'Bit packing store using minimal bits'],
  delta: [22, 'Delta encoding store difference between values'],
  pushdown: [22, 'If file chunk max = 500 skip file completely'],
  rowGroup: [22, 'Row group enables: parallel reading predicate pruning'],
  colChunk: [22, 'Inside each row group columns stored separately.'],
  atomLake: [23, 'Partial data is visible No rollback mechanism Readers see incomplete dataset'],
  isoLake: [23, 'Job B reads half written data Output depends on timing'],
  consLake: [23, 'Files with different schemas coexist No central schema enforcement'],
  deltaAcid: [23, 'Readers either see old version or new version No partial reads. No corrupted data.'],
  deltaSchema: [23, 'Enforces schema by default Prevents bad data from entering'],
  update: [23, 'Old files are marked as removed New files are written Transaction log is updated'],
  timeTravel: [23, 'SELECT * FROM orders VERSION AS OF 5'],
  vacuum: [23, 'This removes files older than retention period.'],
  log: [23, 'Every Delta table has a folder called . _delta_log'],
  fifo: [24, 'FIFO Scheduler: First In, First Out.'],
  capacity: [24, 'Capacity Scheduler: Guarantees a certain amount of capacity to different organizations/queues.'],
  fair: [24, 'Fair Scheduler: Tries to give every running application a fair share of resources over time.'],
  yarnCluster: [24, 'Spark driver is started inside the same JVM as the ApplicationMaster'],
  yarnClient: [24, 'Driver runs on the client machine ApplicationMaster runs on a YARN worker They are separate processes'],
  offheapGc: [25, "Off-heap memory is not part of the standard JVM heap space, meaning it is not subject to the JVM's garbage collection pauses"],
  offheapCfg: [25, 'Off-heap memory is disabled by default and must be explicitly enabled and configured using Spark properties:'],
  offheapTrade: [25, 'Accessing off-heap data is slightly slower than accessing on-heap data'],
  spill: [25, 'when data is too large to fit in memory, it gets written to disk. This is known as disk spill.'],
  spillCost: [25, 'Disk spill is very inefficient. Not only does Spark have to spend time writing the data to disk, but it also has to spend more time reading it back in when the data is needed again.'],
  fewParts: [25, 'Inappropriate Partitioning: When you have too few partitions, and the partition sizes are larger than the available memory, Spark will spill the parts of the partitions that don\'t fit to disk.'],
  skew: [25, 'Skewed Data: Data skew can cause some partitions to have a lot more data than others.'],
  driverRole: [25, 'collecting final results from the executors'],
  driverCrash: [25, 'most driver crashes are caused by pulling too much data to the driver.'],
} satisfies Record<string, DocQuote>
const N = NOTES_PRODUCTION

/* ---------- 20: configuration priority ---------- */
const LAYERS = [
  { id: 'cli', name: 'spark-submit --conf', v: '10', q: N.cli },
  { id: 'builder', name: 'SparkSession.builder.config()', v: '5', q: N.builder },
  { id: 'defaults', name: 'spark-defaults.conf', v: '50', q: N.defaults },
  { id: 'internal', name: 'Spark internal default', v: '200', q: N.internal },
] as const
export function ConfigPriorityViz() {
  const [on, setOn] = useState<Record<string, boolean>>({ cli: true, builder: true, defaults: false, internal: true })
  const winner = LAYERS.find((l) => on[l.id] || l.id === 'internal')!
  return (
    <Frame title="Who decides spark.sql.shuffle.partitions?" hint="Switch layers on and off; the highest one set wins">
      <div className="space-y-2">
        {LAYERS.map((l, i) => {
          const set = on[l.id] || l.id === 'internal'
          const win = winner.id === l.id
          return (
            <motion.div key={l.id} layout className={`flex items-center gap-3 rounded-2xl px-4 py-3 ring-2 ${win ? 'bg-ink text-white ring-ink' : set ? 'bg-white ring-line' : 'bg-canvas text-muted ring-transparent'}`}>
              <span className="w-6 font-display text-lg font-bold">{i + 1}</span>
              <span className="flex-1 font-mono text-sm">{l.name}</span>
              <span className="font-mono text-sm">{set ? `= ${l.v}` : 'not set'}</span>
              {l.id !== 'internal' && (
                <button onClick={() => setOn((o) => ({ ...o, [l.id]: !o[l.id] }))} aria-pressed={on[l.id]} className={`rounded-full px-3 py-1 text-xs font-semibold ${win ? 'bg-white text-ink' : 'bg-canvas text-ink ring-1 ring-line'}`}>{on[l.id] ? 'Unset' : 'Set'}</button>
              )}
              {win && <motion.span layoutId="cfg-win"><Pill color="var(--color-p3)">wins</Pill></motion.span>}
            </motion.div>
          )
        })}
      </div>
      <div className="mt-4 rounded-xl bg-canvas px-4 py-2 font-mono text-sm">effective value: <b>{winner.v}</b></div>
      <DocNote q={winner.q} />
    </Frame>
  )
}

/* ---------- 21: nested JSON and explode ---------- */
const ORDERS_JSON = [
  { order_id: 1, customer: { id: 11, name: 'Asha' }, items: [{ product: 'Mobile', price: 20000 }, { product: 'Headphones', price: 2500 }] },
  { order_id: 2, customer: { id: 12, name: 'Ravi' }, items: [{ product: 'Rice', price: 50 }] },
]
export function ExplodeViz() {
  const s = useStepper(3, 1900)
  return (
    <Frame title="Flatten orders_nested.json" hint="Sample records" onReset={s.reset}>
      <StepControls s={s} labels={['Raw JSON', 'Select nested fields', 'explode("items")']} />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <pre className="overflow-x-auto rounded-2xl bg-ink p-4 font-mono text-xs leading-relaxed text-[#E6E8F5]">
          <FileJson size={14} className="mb-1 inline text-p5" /> {JSON.stringify(ORDERS_JSON, null, 1).replace(/\n\s*/g, ' ').replace(/}, {"order_id/g, '},\n{"order_id')}
        </pre>
        <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.table key={s.step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="w-full bg-white text-left text-xs sm:text-sm">
              {s.step === 0 ? (
                <tbody><tr><td className="p-3 text-muted">root<br />├ order_id: long<br />├ customer: struct (id, name)<br />└ items: array&lt;struct (product, price)&gt;</td></tr></tbody>
              ) : (
                <>
                  <thead className="bg-canvas"><tr>{(s.step === 1 ? ['order_id', 'customer.name', 'items'] : ['order_id', 'customer.name', 'item.product', 'item.price']).map((h) => <th key={h} className="px-3 py-1.5 font-mono">{h}</th>)}</tr></thead>
                  <tbody>
                    {s.step === 1
                      ? ORDERS_JSON.map((o) => <tr key={o.order_id} className="border-t border-line font-mono"><td className="px-3 py-1">{o.order_id}</td><td className="px-3 py-1">{o.customer.name}</td><td className="px-3 py-1">[{o.items.length} items]</td></tr>)
                      : ORDERS_JSON.flatMap((o) => o.items.map((it, k) => (
                          <motion.tr key={`${o.order_id}-${k}`} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: k * 0.15 }} className="border-t border-line font-mono">
                            <td className="px-3 py-1">{o.order_id}</td><td className="px-3 py-1">{o.customer.name}</td><td className="px-3 py-1" style={{ color: pcolor(k) }}>{it.product}</td><td className="px-3 py-1">{it.price}</td>
                          </motion.tr>
                        )))}
                  </tbody>
                </>
              )}
            </motion.table>
          </AnimatePresence>
        </div>
      </div>
      <DocNote q={[N.schemaBest, N.nested, N.explode][s.step]} />
    </Frame>
  )
}

/* ---------- 22: Parquet encodings ---------- */
const CITY = ['BLR', 'DEL', 'DEL', 'DEL', 'DEL', 'DEL', 'MYS', 'MYS', 'MYS', 'MYS', 'MYS', 'MYS']
export function EncodingViz() {
  const [enc, setEnc] = useState<'plain' | 'dict' | 'rle' | 'bit' | 'delta'>('plain')
  const ids = [1000, 1001, 1003, 1004, 1007]
  const dict: Record<string, number> = { BLR: 1, DEL: 2, MYS: 3 }
  const runs: [number, number][] = []
  CITY.forEach((c) => {
    const v = dict[c]
    if (runs.length && runs[runs.length - 1][0] === v) runs[runs.length - 1][1]++
    else runs.push([v, 1])
  })
  const sizes = { plain: CITY.length * 3 * 8, dict: CITY.length * 8 + 3 * 24, rle: runs.length * 16 + 3 * 24, bit: CITY.length * 2 + 3 * 24, delta: 32 + 4 * 4 }
  const tokens: string[] =
    enc === 'plain' ? CITY : enc === 'dict' ? CITY.map((c) => String(dict[c])) : enc === 'rle' ? runs.map(([v, n]) => (n > 1 ? `${v}×${n}` : String(v))) : enc === 'bit' ? CITY.map((c) => dict[c].toString(2).padStart(2, '0')) : [String(ids[0]), ...ids.slice(1).map((v, i) => `+${v - ids[i]}`)]
  const q = { plain: N.colChunk, dict: N.dict, rle: N.rle, bit: N.bitpack, delta: N.delta }[enc]
  return (
    <Frame title={enc === 'delta' ? 'Encoding an id column' : 'Encoding the city column'} hint="city values from the notes; sizes are illustrative bits">
      <Seg label="Encoding" value={enc} onChange={setEnc} options={[{ value: 'plain', label: 'Plain' }, { value: 'dict', label: 'Dictionary' }, { value: 'rle', label: 'Dictionary + RLE' }, { value: 'bit', label: 'Bit packing' }, { value: 'delta', label: 'Delta' }]} />
      {(enc === 'dict' || enc === 'rle' || enc === 'bit') && <p className="mt-3 font-mono text-sm text-muted">{'{BLR:1 , DEL:2 , MYS:3}'}</p>}
      <div className="mt-4 flex flex-wrap gap-1.5">
        <AnimatePresence mode="popLayout">
          {(enc === 'delta' ? ids.map(String) : []).map((v) => <motion.span key={`raw-${v}`} layout className="rounded-lg bg-canvas px-2 py-1.5 font-mono text-sm line-through decoration-muted/60">{v}</motion.span>)}
        </AnimatePresence>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <AnimatePresence mode="popLayout">
          {tokens.map((t, i) => (
            <motion.span key={`${enc}-${i}`} layout initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ delay: i * 0.03 }} className="rounded-lg px-2.5 py-1.5 font-mono text-sm font-semibold text-white" style={{ background: enc === 'delta' ? 'var(--color-p4)' : pcolor(dict[CITY[i]] ?? Number(t[0]) - 1) }}>
              {t}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      <div className="mt-5">
        <div className="mb-1 flex justify-between text-sm"><span className="text-muted">Stored size vs plain</span><b>{Math.round((sizes[enc] / (enc === 'delta' ? 5 * 32 : sizes.plain)) * 100)}%</b></div>
        <div className="h-3 overflow-hidden rounded-full bg-canvas"><motion.div className="h-full rounded-full bg-p3" animate={{ width: `${(sizes[enc] / (enc === 'delta' ? 5 * 32 : sizes.plain)) * 100}%` }} /></div>
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 22: row groups, footer stats and predicate pushdown ---------- */
const RG = [[1, 250], [251, 500], [501, 750], [751, 1000]]
export function RowGroupsViz() {
  const [x, setX] = useState(500)
  const [proj, setProj] = useState<'id' | 'all'>('id')
  const read = RG.filter(([, max]) => max > x)
  const cols = ['id', 'name', 'city']
  const bytes = read.length * (proj === 'id' ? 1 : 3)
  return (
    <Frame title={`select ${proj === 'id' ? 'id' : '*'} from table where id > ${x}`}>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Slider label="where id >" value={x} min={0} max={1000} step={50} onChange={setX} />
        <Seg label="Columns" value={proj} onChange={setProj} options={[{ value: 'id', label: 'select id' }, { value: 'all', label: 'select *' }]} />
      </div>
      <div className="mt-5 space-y-2">
        <div className="rounded-lg bg-canvas px-3 py-1.5 text-xs font-semibold text-muted">Header</div>
        {RG.map(([, max], i) => {
          const skip = max <= x
          return (
            <motion.div key={i} animate={{ opacity: skip ? 0.35 : 1 }} className="flex items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-line">
              <span className="w-24 text-xs font-semibold">Row Group {i + 1}</span>
              {cols.map((c, j) => {
                const hit = !skip && (proj === 'all' || c === 'id')
                return <motion.span key={c} animate={{ scale: hit ? 1 : 0.96 }} className={`flex-1 rounded-md px-2 py-1 text-center font-mono text-[0.7rem] ${hit ? 'text-white' : 'bg-canvas text-muted'}`} style={hit ? { background: pcolor(j) } : undefined}>{c} chunk</motion.span>
              })}
              <span className="w-24 text-right font-mono text-[0.7rem] text-muted">{skip ? 'skipped' : 'read'}</span>
            </motion.div>
          )
        })}
        <div className="rounded-lg bg-ink px-3 py-2 font-mono text-xs text-white">Footer (metadata): {RG.map(([a, b], i) => `RG${i + 1} id min ${a} max ${b}`).join(' | ')}</div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Stat label="Row groups read" value={`${read.length}/4`} />
        <Stat label="Column chunks read" value={`${bytes}/12`} tone={bytes < 6 ? 'var(--color-good)' : undefined} />
      </div>
      <DocNote q={read.length < 4 ? N.pushdown : N.rowGroup} />
    </Frame>
  )
}

/* ---------- 23: ACID failures in a data lake vs Delta ---------- */
export function AcidViz() {
  const [store, setStore] = useState<'lake' | 'delta'>('lake')
  const [sc, setSc] = useState<'atomic' | 'isolation' | 'consistency'>('atomic')
  const [ran, setRan] = useState(false)
  const files = [1, 2, 3, 4, 5]
  const failedTask = 3
  const visible = (f: number) => {
    if (!ran) return false
    if (store === 'delta') return sc === 'consistency' ? true : sc === 'atomic' ? false : f <= 5 && false
    if (sc === 'atomic') return f !== failedTask
    if (sc === 'isolation') return f <= 3
    return true
  }
  const q = store === 'delta' ? (sc === 'consistency' ? N.deltaSchema : N.deltaAcid) : { atomic: N.atomLake, isolation: N.isoLake, consistency: N.consLake }[sc]
  const title = { atomic: 'Task 3 of 5 fails during a write', isolation: 'Job B reads while Job A is still writing', consistency: 'Job B writes amount as STRING, Job A wrote INT' }[sc]
  return (
    <Frame title={title} onReset={() => setRan(false)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Storage" value={store} onChange={(v) => { setStore(v); setRan(false) }} options={[{ value: 'lake', label: 'Plain data lake' }, { value: 'delta', label: 'Delta Lake' }]} />
        <Seg label="Scenario" value={sc} onChange={(v) => { setSc(v); setRan(false) }} options={[{ value: 'atomic', label: 'Atomicity' }, { value: 'isolation', label: 'Isolation' }, { value: 'consistency', label: 'Consistency' }]} />
        <button className="btn btn-primary" onClick={() => setRan(true)} disabled={ran}><Play size={15} /> Run</button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-xs font-semibold text-muted">/data/orders/</div>
          <div className="flex flex-wrap gap-2">
            {files.map((f) => {
              const failed = ran && sc === 'atomic' && f === failedTask
              const typeClash = sc === 'consistency' && f > 3
              return (
                <motion.div key={f} initial={false} animate={{ opacity: ran ? (failed ? 0.3 : 1) : 0.25, y: ran ? 0 : 8 }} transition={{ delay: f * 0.15 }} className={`rounded-lg px-2 py-1.5 font-mono text-[0.7rem] text-white ${failed ? 'bg-bad' : ''}`} style={failed ? undefined : { background: typeClash && ran && store === 'lake' ? 'var(--color-p2)' : 'var(--color-p1)' }}>
                  file_{f}.parquet{failed ? ' ✕' : ''}{typeClash && ran && store === 'lake' ? ' (STRING)' : ''}
                </motion.div>
              )
            })}
          </div>
          {store === 'delta' && ran && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 rounded-lg bg-ink px-3 py-2 font-mono text-xs text-white">
              _delta_log: {sc === 'consistency' ? 'commit rejected: schema mismatch' : sc === 'atomic' ? 'no commit written (job failed)' : 'version 10 still current while A writes'}
            </motion.div>
          )}
        </div>
        <div className="rounded-2xl border-2 border-ink p-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold"><Eye size={15} /> What a reader sees</div>
          <div className="mt-2 flex flex-wrap gap-1">
            {ran && files.filter(visible).map((f) => <Pill key={f} color="var(--color-p1)">file_{f}</Pill>)}
            {ran && store === 'delta' && sc !== 'consistency' && <span className="text-sm">the previous complete version</span>}
            {ran && store === 'delta' && sc === 'consistency' && <span className="text-sm">only files with the table's schema</span>}
          </div>
          {ran && store === 'lake' && <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-bad"><AlertTriangle size={14} /> {sc === 'atomic' ? 'Incomplete dataset' : sc === 'isolation' ? 'Half-written data' : 'Mixed schemas'}</p>}
          {ran && store === 'delta' && <p className="mt-2 text-sm font-semibold text-good">Table stays correct</p>}
        </div>
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 23: Delta versions, time travel and VACUUM ---------- */
type Order = { id: number; status: string; amount: number }
const V0: Order[] = [{ id: 1, status: 'PLACED', amount: 100 }, { id: 2, status: 'SHIPPED', amount: 200 }, { id: 3, status: 'CANCELLED', amount: 50 }]
const OPS = [
  { name: 'INSERT INTO orders', apply: (r: Order[]) => [...r, { id: 4, status: 'PLACED', amount: 150 }] },
  { name: 'UPDATE orders SET amount = 120 WHERE order_id = 1', apply: (r: Order[]) => r.map((o) => (o.id === 1 ? { ...o, amount: 120 } : o)) },
  { name: "DELETE FROM orders WHERE order_status = 'CANCELLED'", apply: (r: Order[]) => r.filter((o) => o.status !== 'CANCELLED') },
  { name: 'MERGE INTO orders USING updates', apply: (r: Order[]) => [...r.map((o) => (o.id === 2 ? { ...o, status: 'DELIVERED' } : o)), { id: 5, status: 'PLACED', amount: 300 }] },
]
export function TimeTravelViz() {
  const [versions, setVersions] = useState<{ op: string; rows: Order[] }[]>([{ op: 'CREATE TABLE', rows: V0 }])
  const [view, setView] = useState(0)
  const [vacuumed, setVacuumed] = useState(0)
  const next = OPS[versions.length - 1]
  const apply = () => {
    if (!next) return
    const rows = next.apply(versions[versions.length - 1].rows)
    setVersions((v) => [...v, { op: next.name, rows }])
    setView(versions.length)
  }
  const reset = () => { setVersions([{ op: 'CREATE TABLE', rows: V0 }]); setView(0); setVacuumed(0) }
  const gone = view < vacuumed
  return (
    <Frame title="Every write is a new table version" hint="Sample orders table" onReset={reset}>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={apply} disabled={!next}>{next ? next.name.split(' ')[0] : 'All operations applied'}</button>
        <button className="btn btn-ghost" onClick={() => setVacuumed(versions.length - 1)} disabled={versions.length < 2}><Trash2 size={15} /> VACUUM orders</button>
      </div>
      {next && <p className="mt-2 font-mono text-xs text-muted">next: {next.name}</p>}
      <div className="mt-4">
        <Slider label="SELECT * FROM orders VERSION AS OF" value={view} min={0} max={versions.length - 1} onChange={setView} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1.2fr]">
        <ol className="space-y-1">
          {versions.map((v, i) => (
            <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: i < vacuumed ? 0.4 : 1, x: 0 }} className={`flex items-center gap-2 rounded-lg px-2 py-1 font-mono text-xs ${i === view ? 'bg-ink text-white' : 'bg-canvas'}`}>
              <span>{String(i).padStart(20, '0').slice(-6)}.json</span><span className="truncate opacity-70">{v.op.split(' ').slice(0, 2).join(' ')}</span>{i < vacuumed && <span className="ml-auto">files vacuumed</span>}
            </motion.li>
          ))}
        </ol>
        <div className="rounded-2xl ring-1 ring-line">
          {gone ? (
            <div className="p-4 text-sm text-bad">Version {view} can no longer be read: its old data files were removed by VACUUM.</div>
          ) : (
            <table className="w-full bg-white text-left text-sm">
              <thead className="bg-canvas"><tr><th className="px-3 py-1.5">order_id</th><th className="px-3 py-1.5">order_status</th><th className="px-3 py-1.5">amount</th></tr></thead>
              <tbody>
                <AnimatePresence mode="popLayout">
                  {versions[view].rows.map((o) => (
                    <motion.tr key={`${o.id}-${o.status}-${o.amount}`} layout initial={{ opacity: 0, backgroundColor: '#F2C14E55' }} animate={{ opacity: 1, backgroundColor: '#FFFFFF00' }} exit={{ opacity: 0 }} className="border-t border-line font-mono">
                      <td className="px-3 py-1">{o.id}</td><td className="px-3 py-1">{o.status}</td><td className="px-3 py-1">{o.amount}</td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          )}
        </div>
      </div>
      <DocNote q={vacuumed ? N.vacuum : versions.length > 1 && view < versions.length - 1 ? N.timeTravel : versions.length > 2 ? N.update : N.log} />
    </Frame>
  )
}

/* ---------- 24: YARN schedulers ---------- */
export function YarnSchedulersViz() {
  const [pol, setPol] = useState<'fifo' | 'capacity' | 'fair'>('fifo')
  const [t, setT] = useState(0)
  const [run, setRun] = useState(false)
  const SLOTS = 12
  const tick = useCallback(() => setT((x) => (x >= 10 ? x : x + 1)), [])
  useTicker(run, 600, tick)
  // App A arrives at t=0 wanting everything; App B (queue 2) arrives at t=3.
  const alloc = (time: number) => {
    const bHere = time >= 3
    if (pol === 'fifo') return { a: SLOTS, b: 0 }
    if (pol === 'capacity') return bHere ? { a: 8, b: 4 } : { a: 8, b: 0 }
    return bHere ? { a: 6, b: 6 } : { a: SLOTS, b: 0 }
  }
  const cur = alloc(t)
  const q = { fifo: N.fifo, capacity: N.capacity, fair: N.fair }[pol]
  return (
    <Frame title="App A runs a big job; App B arrives later" hint="Illustrative: 12 containers, queue A 2/3 and queue B 1/3 for Capacity" onReset={() => { setT(0); setRun(false) }}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Scheduler" value={pol} onChange={(v) => { setPol(v); setT(0) }} options={[{ value: 'fifo', label: 'FIFO' }, { value: 'capacity', label: 'Capacity' }, { value: 'fair', label: 'Fair' }]} />
        <button className="btn btn-primary" onClick={() => { if (t >= 10) setT(0); setRun(true) }}><Play size={15} /> Run</button>
        <span className="text-sm text-muted">t = {t}{t >= 3 ? ' (App B waiting/running)' : ''}</span>
      </div>
      <div className="mt-5 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
        {Array.from({ length: SLOTS }, (_, i) => {
          const owner = i < cur.a ? 'A' : i < cur.a + cur.b ? 'B' : null
          return <motion.div key={i} layout animate={{ background: owner === 'A' ? 'var(--color-p1)' : owner === 'B' ? 'var(--color-p2)' : 'var(--color-line)' }} className="grid h-12 place-items-center rounded-lg text-xs font-bold text-white">{owner}</motion.div>
        })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Stat label="App A containers" value={cur.a} tone="var(--color-p1)" />
        <Stat label="App B containers" value={t >= 3 ? cur.b : '-'} tone="var(--color-p2)" />
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 24: client vs cluster mode on YARN ---------- */
export function YarnModesViz() {
  const [mode, setMode] = useState<'cluster' | 'client'>('cluster')
  return (
    <Frame title="--master yarn --deploy-mode ...">
      <Seg label="Deploy mode" value={mode} onChange={setMode} options={[{ value: 'cluster', label: 'cluster' }, { value: 'client', label: 'client' }]} />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold"><Laptop size={15} /> Client machine</div>
          <div className="mt-3 min-h-12">{mode === 'client' && <motion.div layoutId="yd" className="w-fit rounded-xl bg-ink px-3 py-2 text-sm font-semibold text-white">Driver</motion.div>}</div>
        </div>
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold"><Server size={15} /> YARN worker</div>
          <motion.div layout className="mt-3 rounded-xl border-2 border-p1 p-2">
            <div className="text-xs font-semibold text-p1">ApplicationMaster container</div>
            {mode === 'cluster' && <motion.div layoutId="yd" className="mt-2 w-fit rounded-xl bg-ink px-3 py-2 text-sm font-semibold text-white">Driver (same JVM)</motion.div>}
          </motion.div>
        </div>
      </div>
      <DocNote q={mode === 'cluster' ? N.yarnCluster : N.yarnClient} />
    </Frame>
  )
}

/* ---------- 25: off-heap memory and GC pauses ---------- */
export function OffHeapViz() {
  const [off, setOff] = useState(false)
  const [cacheGb, setCacheGb] = useState(8)
  const pauses = Array.from({ length: 14 }, (_, i) => (off ? 0.15 + ((i * 7) % 5) * 0.04 : Math.min(1, (cacheGb / 16) * (0.4 + ((i * 7) % 5) * 0.15))))
  const heap = off ? 8 : 8 + cacheGb
  return (
    <Frame title="Big cached data: on-heap vs off-heap" hint="Illustrative pause lengths">
      <div className="flex flex-wrap items-end gap-4">
        <Seg label="Where cache lives" value={off ? 'off' : 'on'} onChange={(v) => setOff(v === 'off')} options={[{ value: 'on', label: 'On-heap (default)' }, { value: 'off', label: 'spark.memory.offHeap.enabled = true' }]} />
        <div className="w-56"><Slider label="Cached data" value={cacheGb} min={2} max={16} onChange={setCacheGb} format={(v) => `${v} GB`} /></div>
      </div>
      <div className="mt-5">
        <div className="mb-1 text-sm text-muted">Container memory</div>
        <div className="flex h-10 overflow-hidden rounded-xl ring-1 ring-line">
          <motion.div animate={{ flexGrow: heap }} className="grid place-items-center bg-p1 text-xs font-semibold text-white"><span className="flex items-center gap-1"><MemoryStick size={12} /> JVM heap {heap} GB</span></motion.div>
          <motion.div animate={{ flexGrow: off ? cacheGb : 0.001 }} className="grid place-items-center overflow-hidden bg-p3 text-xs font-semibold text-white">{off && `off-heap ${cacheGb} GB`}</motion.div>
          <div className="grid place-items-center bg-muted px-2 text-xs font-semibold text-white" style={{ flexGrow: 2 }}>overhead</div>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-1 text-sm text-muted">GC pauses over time</div>
        <div className="flex h-24 items-end gap-1.5 rounded-xl bg-canvas p-2">
          {pauses.map((p, i) => <motion.span key={i} animate={{ height: `${p * 100}%` }} className="flex-1 rounded-t" style={{ background: p > 0.6 ? 'var(--color-bad)' : 'var(--color-p2)' }} />)}
        </div>
      </div>
      <DocNote q={off ? N.offheapGc : cacheGb > 8 ? N.offheapCfg : N.offheapTrade} />
    </Frame>
  )
}

/* ---------- 25: disk spill ---------- */
export function SpillViz() {
  const [mem, setMem] = useState(100)
  const [parts, setParts] = useState(8)
  const [skew, setSkew] = useState(false)
  const TOTAL = 800
  const sizes = Array.from({ length: parts }, (_, i) => (skew ? (i === 0 ? TOTAL * 0.5 : (TOTAL * 0.5) / (parts - 1 || 1)) : TOTAL / parts))
  const spilled = sizes.map((s) => Math.max(0, s - mem))
  const totalSpill = spilled.reduce((a, b) => a + b, 0)
  const time = Math.max(...sizes.map((s, i) => Math.min(s, mem) + spilled[i] * 5))
  const q = totalSpill === 0 ? N.spill : skew && spilled[0] > 0 ? N.skew : parts < 6 ? N.fewParts : N.spillCost
  return (
    <Frame title="800 MB through executors with limited execution memory" hint="Illustrative cost: spilled MB is 5x slower">
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="Execution memory per task" value={mem} min={40} max={300} step={10} onChange={setMem} format={(v) => `${v} MB`} />
        <Slider label="Partitions" value={parts} min={2} max={16} onChange={setParts} />
        <div className="self-end"><button className="btn btn-ghost w-full justify-center" onClick={() => setSkew((s) => !s)} aria-pressed={skew}>{skew ? 'Remove skew' : 'Add a skewed key'}</button></div>
      </div>
      <div className="mt-5 flex h-48 items-end gap-1.5">
        {sizes.map((s, i) => {
          const max = Math.max(...sizes, mem)
          return (
            <div key={i} className="relative flex h-full flex-1 flex-col justify-end">
              <motion.div animate={{ height: `${(spilled[i] / max) * 100}%` }} className="flex items-center justify-center rounded-t-md bg-p2 text-[0.6rem] font-semibold text-white">{spilled[i] > 0 && <HardDrive size={11} />}</motion.div>
              <motion.div animate={{ height: `${(Math.min(s, mem) / max) * 100}%` }} className={`bg-p1 ${spilled[i] > 0 ? '' : 'rounded-t-md'}`} />
            </div>
          )
        })}
      </div>
      <div className="relative -mt-px border-t-2 border-dashed border-bad" aria-hidden="true" />
      <div className="mt-2 flex gap-4 text-xs text-muted"><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-p1" /> in memory</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-p2" /> spilled to disk</span></div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Spilled" value={`${Math.round(totalSpill)} MB`} tone={totalSpill ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Slowest task" value={`${Math.round(time)} units`} />
        <Stat label="Largest partition" value={`${Math.round(Math.max(...sizes))} MB`} />
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 25: driver OOM ---------- */
export function DriverOomViz() {
  const [driverMb, setDriverMb] = useState(1024)
  const [action, setAction] = useState<'show' | 'take' | 'collect'>('show')
  const [ran, setRan] = useState(false)
  const pulled = { show: 2, take: 1, collect: 1024 }[action] // MB of a 1 GB dataset
  const planning = 300
  const used = planning + (ran ? pulled : 0)
  const oom = ran && used > driverMb
  return (
    <Frame title="df_orders (1 GB) → driver" onReset={() => setRan(false)}>
      <div className="flex flex-wrap items-end gap-4">
        <Seg label="Action" value={action} onChange={(v) => { setAction(v); setRan(false) }} options={[{ value: 'show', label: '.show()' }, { value: 'take', label: '.take(10)' }, { value: 'collect', label: '.collect()' }]} />
        <div className="w-60"><Slider label="spark.driver.memory" value={driverMb} min={500} max={4096} step={100} onChange={(v) => { setDriverMb(v); setRan(false) }} format={(v) => `${v} MB`} /></div>
        <button className="btn btn-primary" onClick={() => setRan(true)} disabled={ran}><Play size={15} /> Run</button>
      </div>
      <div className="mt-6">
        <div className="mb-1 flex justify-between text-sm"><span className="text-muted">Driver heap: plans, DAGs, metadata + collected results</span><b className="tabular-nums">{Math.min(used, driverMb)} / {driverMb} MB</b></div>
        <motion.div animate={oom ? { x: [0, -8, 8, -6, 6, 0] } : {}} className={`flex h-10 overflow-hidden rounded-xl ring-2 ${oom ? 'ring-bad' : 'ring-line'}`}>
          <div className="bg-ink" style={{ width: `${(planning / driverMb) * 100}%` }} />
          <motion.div className={oom ? 'bg-bad' : 'bg-p3'} initial={{ width: 0 }} animate={{ width: ran ? `${Math.min(100 - (planning / driverMb) * 100, (pulled / driverMb) * 100)}%` : 0 }} transition={{ duration: 1 }} />
        </motion.div>
        <AnimatePresence>
          {oom && <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex items-center gap-2 rounded-xl bg-bad px-3 py-2 text-sm font-semibold text-white"><AlertTriangle size={16} /> java.lang.OutOfMemoryError: Java heap space (driver)</motion.p>}
          {ran && !oom && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 text-sm text-good">Fine: only {pulled === 1024 ? '1 GB' : `${pulled} MB`} came back to the driver.</motion.p>}
        </AnimatePresence>
      </div>
      <DocNote q={oom || action === 'collect' ? N.driverCrash : N.driverRole} />
    </Frame>
  )
}
