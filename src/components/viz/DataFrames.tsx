import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { AlertTriangle, Cpu, Database, FileText, Folder, Play } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { pcolor } from '../ui'
import { DocNote, Frame, Pill, Seg, Slider, Stat, StepControls, useStepper, useTicker, type DocQuote } from './kit'

export const NOTES_DATAFRAMES = {
  rdd: [8, 'Raw distributed data without schema or metadata'],
  df: [8, 'Distributed data with schema and metadata'],
  sql: [8, 'Data stored on disk + metadata in metastore'],
  partial: [8, 'Spark aggregates data locally within each partition to reduce shuffle size.'],
  shuffleKey: [8, 'data is partitioned by key (hash partitioning by default)'],
  final: [8, 'Shuffled data is merged and final results are computed.'],
  permissive: [9, 'Loads all records and replaces malformed fields with null values.'],
  drop: [9, 'Drops rows that do not match the schema.'],
  failfast: [9, 'Stops the job immediately when a bad record is encountered.'],
  withColumn: [9, 'Used to add a new column or modify an existing column in a DataFrame.'],
  filter: [9, 'Used to filter rows based on a condition.'],
  when: [9, 'Equivalent to CASE WHEN in SQL'],
  rename: [9, 'Used to rename an existing column in a DataFrame.'],
  drop2: [9, 'Used to remove columns from a DataFrame.'],
  orderBy: [9, 'Used to order rows of a DataFrame based on one or more columns.'],
  union: [9, 'In dataframe api : union == unionAll Both: Keep duplicates'],
  position: [9, 'Column names are not used for matching, only position.'],
  intersect: [9, 'Returns common rows between two DataFrames.'],
  subtract: [9, 'Returns rows present in df1 but not in df2.'],
  distinct: [9, 'Used to give uniques values of a DataFrame . It is a wide transformation.'],
  inner: [9, 'inner Matching rows only'],
  left: [9, 'left / left_outer All left + matches'],
  right: [9, 'right / right_outer All right + matches'],
  full: [9, 'full / full_outer All rows'],
  semi: [9, 'left_semi Rows from left that have a match'],
  anti: [9, 'left_anti Rows from left with NO match'],
  cross: [9, 'cross Cartesian product'],
  py4j: [10, 'Python (PySpark) Py4J (acts as a bridge) Spark JVM'],
  threads: [10, 'Inside that one JVM: Multiple threads run Each thread executes one task Number of concurrent tasks = executor cores'],
  gcGood: [10, 'Executors keep enough free memory Tasks run smoothly No long pauses'],
  gcBad: [10, 'Long task durations Executors appear "slow" High JVM GC Time in Spark UI'],
  gcOom: [10, 'Without GC: Memory would keep growing Executors would crash with OOM'],
  serialize: [10, 'Converting an in-memory object into a stream of bytes so it can be sent or stored.'],
  deserialize: [10, 'Converting that byte stream back into an in-memory object.'],
  shuffleSer: [10, 'Executor Executor (shuffle)'],
  udfSer: [10, 'JVM Python (UDF)'],
  taskSer: [10, 'Driver Executor (task metadata)'],
  bucket: [12, 'Bucketing distributes data into fixed number of buckets.'],
  bucketJoin: [15, 'You should create bucket on same column and same number of buckets for both the datasets'],
  bucketScan: [15, 'While performing the join, Spark does not need to scan the entire data set to find the correct record.'],
  openCost: [13, 'Initial number of partitions when we are reading multiple small files .'],
  recompute: [14, 'If the same DataFrame is used multiple times, Spark will: Recompute it again and again Read data again from source Repeat transformations'],
  cacheHelps: [14, 'Caching avoids this by storing intermediate results in memory or disk.'],
  wmError: [12, 'Fails if path exists'],
  wmOverwrite: [12, 'Deletes existing data'],
  wmAppend: [12, 'Adds new data'],
  wmIgnore: [12, 'Skips write if path exists'],
} satisfies Record<string, DocQuote>
const N = NOTES_DATAFRAMES

/* ---------- 08: RDD vs DataFrame vs Spark SQL ---------- */
const TUPLES = [
  [1, '2025-01-01', 100, 'Fashion'],
  [2, '2025-01-02', 200, 'Electronics'],
  [3, '2025-01-01', 300, 'Electronics'],
] as const
export function ApiLevelsViz() {
  const [api, setApi] = useState<'rdd' | 'df' | 'sql'>('rdd')
  const cols = ['order_id int', 'order_date string', 'sales int', 'category string']
  return (
    <Frame title="The same three rows through each API" hint="data_list from the notes">
      <Seg label="API" value={api} onChange={setApi} options={[{ value: 'rdd', label: 'RDD' }, { value: 'df', label: 'DataFrame' }, { value: 'sql', label: 'Spark SQL table' }]} />
      <div className="mt-5 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl bg-canvas p-4">
          <AnimatePresence mode="popLayout" initial={false}>
            {api === 'rdd' ? (
              <motion.div key="rdd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-1.5 font-mono text-sm">
                {TUPLES.map((t, i) => <div key={i}>({t.map((v) => (typeof v === 'string' ? `'${v}'` : v)).join(', ')})</div>)}
                <div className="pt-2 text-xs text-muted">Spark sees opaque Python objects</div>
              </motion.div>
            ) : (
              <motion.table key="tbl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-full text-left text-sm">
                <thead>
                  <tr>{cols.map((c) => <th key={c} className="pb-2 pr-2 font-mono text-xs"><span className="rounded bg-ink px-1.5 py-0.5 text-white">{c}</span></th>)}</tr>
                </thead>
                <tbody>{TUPLES.map((t, i) => <tr key={i} className="border-t border-line">{t.map((v, j) => <td key={j} className="py-1.5 pr-2 font-mono">{v}</td>)}</tr>)}</tbody>
              </motion.table>
            )}
          </AnimatePresence>
        </div>
        <div className="space-y-2">
          {[
            ['Schema known', api !== 'rdd'],
            ['Catalyst can optimize', api !== 'rdd'],
            ['Survives the session', api === 'sql'],
          ].map(([l, ok]) => (
            <motion.div key={String(l)} layout className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${ok ? 'bg-good/10' : 'bg-canvas text-muted'}`}>
              {l} <b>{ok ? 'yes' : 'no'}</b>
            </motion.div>
          ))}
          {api === 'sql' && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 rounded-xl bg-ink px-3 py-2 text-xs text-white">
              <Database size={14} /> metastore: orders → /spark-warehouse/orders
            </motion.div>
          )}
        </div>
      </div>
      <DocNote q={N[api]} />
    </Frame>
  )
}

/* ---------- 08: inside groupBy (partial + final aggregation) ---------- */
const GB_PARTS = [
  [['Goa', 100], ['Assam', 50], ['Goa', 200]],
  [['Goa', 50], ['Punjab', 300], ['Assam', 100]],
  [['Punjab', 100], ['Goa', 100], ['Punjab', 50]],
] as [string, number][][]
const GB_KEYS = ['Goa', 'Assam', 'Punjab']
export function GroupByInternalsViz() {
  const s = useStepper(3, 2000)
  const [partial, setPartial] = useState(true)
  const local = GB_PARTS.map((p) => {
    if (!partial) return p
    const m = new Map<string, number>()
    p.forEach(([k, v]) => m.set(k, (m.get(k) ?? 0) + v))
    return [...m.entries()]
  })
  const shuffled = local.flat().length
  const reducers = [['Goa', 'Assam'], ['Punjab']]
  const finals = GB_KEYS.map((k) => [k, GB_PARTS.flat().filter(([kk]) => kk === k).reduce((a, [, v]) => a + v, 0)] as const)
  return (
    <Frame title='groupBy("state").sum("sales")' onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <StepControls s={s} labels={['Partial (map-side)', 'Shuffle by key', 'Final (reduce-side)']} />
        <button className="btn btn-ghost" onClick={() => { setPartial((p) => !p); s.reset() }} aria-pressed={!partial}>{partial ? 'Turn off partial aggregation' : 'Turn on partial aggregation'}</button>
      </div>
      <LayoutGroup>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {local.map((p, i) => (
            <div key={i} className="min-h-28 rounded-2xl bg-canvas p-3">
              <div className="mb-2 text-xs font-semibold text-muted">Input partition {i + 1}</div>
              <div className="flex flex-wrap gap-1">
                {s.step === 0 && p.map(([k, v], j) => (
                  <motion.span key={`${i}-${j}-${partial}`} layoutId={`gb-${i}-${j}`} className="rounded-md px-1.5 py-0.5 text-[0.7rem] font-semibold text-white" style={{ background: pcolor(GB_KEYS.indexOf(k)) }}>{k} {v}</motion.span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {reducers.map((keys, r) => (
            <div key={r} className="min-h-28 rounded-2xl border-2 border-ink p-3">
              <div className="mb-2 text-xs font-semibold">Shuffle partition {r + 1} (keys: {keys.join(', ')})</div>
              <div className="flex flex-wrap gap-1">
                {s.step === 1 && local.flatMap((p, i) => p.map(([k, v], j) => keys.includes(k) && (
                  <motion.span key={`${i}-${j}-${partial}`} layoutId={`gb-${i}-${j}`} className="rounded-md px-1.5 py-0.5 text-[0.7rem] font-semibold text-white" style={{ background: pcolor(GB_KEYS.indexOf(k)) }}>{k} {v}</motion.span>
                )))}
                {s.step === 2 && finals.filter(([k]) => keys.includes(k)).map(([k, v]) => (
                  <motion.span key={k} initial={{ scale: 0 }} animate={{ scale: 1 }} className="rounded-lg px-2 py-1 text-sm font-bold text-white" style={{ background: pcolor(GB_KEYS.indexOf(k)) }}>{k} = {v}</motion.span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </LayoutGroup>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Stat label="Records shuffled" value={shuffled} tone={partial ? 'var(--color-good)' : 'var(--color-bad)'} />
        <Stat label="Output partitions" value={2} />
      </div>
      <DocNote q={[N.partial, N.shuffleKey, N.final][s.step]} />
    </Frame>
  )
}

/* ---------- 09: read modes ---------- */
const CSV = [
  ['1', 'PLACED', 'Goa', '2'],
  ['2', 'SHIPPED', 'Assam', 'two'],
  ['3', 'DELIVERED', 'Punjab', '1'],
  ['x4', 'PLACED', 'Goa', '3'],
  ['5', 'DELIVERED', 'Delhi', '5'],
]
const bad = (r: string[]) => isNaN(Number(r[0])) || isNaN(Number(r[3]))
export function ReadModesViz() {
  const [mode, setMode] = useState<'PERMISSIVE' | 'DROPMALFORMED' | 'FAILFAST'>('PERMISSIVE')
  const [corrupt, setCorrupt] = useState(false)
  const failed = mode === 'FAILFAST'
  const rows = mode === 'DROPMALFORMED' ? CSV.filter((r) => !bad(r)) : CSV
  return (
    <Frame title="Reading a CSV with two bad rows" hint="schema: order_id int, order_status string, state string, quantity int">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Read mode" value={mode} onChange={setMode} options={[{ value: 'PERMISSIVE', label: 'PERMISSIVE' }, { value: 'DROPMALFORMED', label: 'DROPMALFORMED' }, { value: 'FAILFAST', label: 'FAILFAST' }]} />
        {mode === 'PERMISSIVE' && <button className="btn btn-ghost" onClick={() => setCorrupt((c) => !c)} aria-pressed={corrupt}>{corrupt ? 'Remove' : 'Add'} _corrupt_record column</button>}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3 font-mono text-xs sm:text-sm">
          <div className="mb-2 flex items-center gap-1 font-sans text-xs font-semibold text-muted"><FileText size={13} /> orders.csv</div>
          {CSV.map((r, i) => <div key={i} className={bad(r) ? 'rounded bg-bad/10 text-bad' : ''}>{r.join(',')}</div>)}
        </div>
        <AnimatePresence mode="popLayout" initial={false}>
          {failed ? (
            <motion.div key="fail" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1, x: [0, -6, 6, 0] }} exit={{ opacity: 0 }} className="flex items-start gap-2 rounded-2xl bg-bad p-4 text-sm text-white">
              <AlertTriangle size={18} className="shrink-0" /> SparkException: Malformed records are detected in record parsing. Job aborted at row 2.
            </motion.div>
          ) : (
            <motion.table key={mode + corrupt} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-full self-start text-left text-xs sm:text-sm">
              <thead className="text-muted"><tr><th>order_id</th><th>status</th><th>state</th><th>qty</th>{corrupt && <th>_corrupt_record</th>}</tr></thead>
              <tbody>
                <AnimatePresence>
                  {rows.map((r) => {
                    const b = bad(r)
                    return (
                      <motion.tr key={r.join()} layout exit={{ opacity: 0, x: 30 }} className="border-t border-line font-mono">
                        {r.map((c, j) => <td key={j} className={`py-1 ${b && isNaN(Number(c)) && (j === 0 || j === 3) ? 'text-bad' : ''}`}>{b && (j === 0 || j === 3) && isNaN(Number(c)) ? 'null' : b && corrupt ? 'null' : c}</td>)}
                        {corrupt && <td className="py-1 text-p4">{b ? r.join(',') : 'null'}</td>}
                      </motion.tr>
                    )
                  })}
                </AnimatePresence>
              </tbody>
            </motion.table>
          )}
        </AnimatePresence>
      </div>
      <DocNote q={mode === 'PERMISSIVE' ? N.permissive : mode === 'DROPMALFORMED' ? N.drop : N.failfast} />
    </Frame>
  )
}

/* ---------- 09: DataFrame transformation playground ---------- */
type Row = Record<string, string | number | null>
const BASE: Row[] = [
  { order_id: 1, order_date: '2025-01-01', sales: 100, category: 'Fashion' },
  { order_id: 2, order_date: '2025-01-02', sales: 200, category: 'Electronics' },
  { order_id: 3, order_date: '2025-01-01', sales: 300, category: 'Electronics' },
  { order_id: 4, order_date: '2025-01-03', sales: 400, category: 'Fashion' },
]
const OPS = [
  { id: 'filter', code: '.filter(col("sales") > 150)', q: N.filter, f: (r: Row[]) => r.filter((x) => Number(x.sales) > 150) },
  { id: 'withColumn', code: '.withColumn("sales_x2", col("sales") * 2)', q: N.withColumn, f: (r: Row[]) => r.map((x) => ({ ...x, sales_x2: Number(x.sales) * 2 })) },
  { id: 'when', code: '.withColumn("flag", when(col("sales") >= 300, "HIGH").otherwise("LOW"))', q: N.when, f: (r: Row[]) => r.map((x) => ({ ...x, flag: Number(x.sales) >= 300 ? 'HIGH' : 'LOW' })) },
  { id: 'rename', code: '.withColumnRenamed("category", "cat")', q: N.rename, f: (r: Row[]) => r.map(({ category, ...x }) => ({ ...x, cat: category })) },
  { id: 'drop', code: '.drop("order_date")', q: N.drop2, f: (r: Row[]) => r.map(({ order_date: _d, ...x }) => x) },
  { id: 'orderBy', code: '.orderBy(col("sales").desc())', q: N.orderBy, f: (r: Row[]) => [...r].sort((a, b) => Number(b.sales) - Number(a.sales)) },
] as const
export function DfPlaygroundViz() {
  const [on, setOn] = useState<string[]>([])
  const active = OPS.filter((o) => on.includes(o.id))
  const rows = active.reduce((r, o) => o.f(r), BASE)
  const cols = rows.length ? Object.keys(rows[0]) : Object.keys(BASE[0])
  const last = OPS.find((o) => o.id === on[on.length - 1])
  return (
    <Frame title="Chain DataFrame transformations" hint="Toggle operations; data_list from the notes" onReset={() => setOn([])}>
      <div className="flex flex-wrap gap-2">
        {OPS.map((o) => (
          <button key={o.id} onClick={() => setOn((cur) => (cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id]))} aria-pressed={on.includes(o.id)} className={`rounded-full px-3 py-1.5 font-mono text-sm ${on.includes(o.id) ? 'bg-ink text-white' : 'bg-canvas hover:bg-white hover:ring-1 hover:ring-line'}`}>
            {o.id}
          </button>
        ))}
      </div>
      <pre className="mt-4 overflow-x-auto rounded-xl bg-ink px-4 py-3 font-mono text-xs text-[#9FE3C9] sm:text-sm">df{active.map((o) => `\n  ${o.code}`).join('')}{'\n  .show()'}</pre>
      <div className="mt-4 overflow-x-auto rounded-2xl ring-1 ring-line">
        <table className="w-full bg-white text-left text-sm">
          <thead className="bg-canvas"><tr>{cols.map((c) => <motion.th layout key={c} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="px-3 py-2 font-mono">{c}</motion.th>)}</tr></thead>
          <tbody>
            <AnimatePresence initial={false}>
              {rows.map((r) => (
                <motion.tr key={String(r.order_id)} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: 40 }} className="border-t border-line">
                  {cols.map((c) => <td key={c} className={`px-3 py-1.5 font-mono ${c === 'flag' ? (r[c] === 'HIGH' ? 'font-bold text-p4' : 'text-muted') : ''}`}>{String(r[c])}</td>)}
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
      {last ? <DocNote q={last.q} /> : <p className="mt-4 text-sm text-muted">Pick an operation above. Each one returns a new DataFrame; nothing runs until .show().</p>}
    </Frame>
  )
}

/* ---------- 09: set operations (data1/data2 from the notes) ---------- */
type R3 = [number, string, number]
const D1: R3[] = [[1, 'PLACED', 100], [2, 'SHIPPED', 200], [3, 'DELIVERED', 300]]
const D2: R3[] = [[3, 'DELIVERED', 300], [4, 'PLACED', 150]]
const key = (r: R3) => r.join('|')
export function SetOpsViz() {
  const [op, setOp] = useState<'union' | 'distinct' | 'intersect' | 'subtract'>('union')
  const res: { r: R3; src: 1 | 2 }[] =
    op === 'union' ? [...D1.map((r) => ({ r, src: 1 as const })), ...D2.map((r) => ({ r, src: 2 as const }))]
      : op === 'distinct' ? [...D1.map((r) => ({ r, src: 1 as const })), ...D2.filter((r) => !D1.some((x) => key(x) === key(r))).map((r) => ({ r, src: 2 as const }))]
        : op === 'intersect' ? D1.filter((r) => D2.some((x) => key(x) === key(r))).map((r) => ({ r, src: 1 as const }))
          : D1.filter((r) => !D2.some((x) => key(x) === key(r))).map((r) => ({ r, src: 1 as const }))
  const code = { union: 'df1.union(df2)', distinct: 'df1.union(df2).distinct()', intersect: 'df1.intersect(df2)', subtract: 'df1.subtract(df2)' }[op]
  const q = { union: N.union, distinct: N.distinct, intersect: N.intersect, subtract: N.subtract }[op]
  const Tbl = ({ rows, name, c }: { rows: R3[]; name: string; c: string }) => (
    <div className="rounded-2xl bg-canvas p-3">
      <div className="mb-2 text-xs font-semibold">{name}</div>
      {rows.map((r) => <div key={key(r)} className="mb-1 rounded-md px-2 py-1 font-mono text-xs text-white" style={{ background: c }}>{r.join(', ')}</div>)}
    </div>
  )
  return (
    <Frame title="Combine two DataFrames" hint="order_id, order_status, amount">
      <Seg label="Operation" value={op} onChange={setOp} options={[{ value: 'union', label: 'union' }, { value: 'distinct', label: 'union + distinct' }, { value: 'intersect', label: 'intersect' }, { value: 'subtract', label: 'subtract' }]} />
      <div className="mt-5 grid gap-3 md:grid-cols-[1fr_1fr_1.3fr]">
        <Tbl rows={D1} name="df1" c="var(--color-p1)" />
        <Tbl rows={D2} name="df2" c="var(--color-p2)" />
        <div className="rounded-2xl border-2 border-ink p-3">
          <div className="mb-2 font-mono text-xs font-semibold">{code}</div>
          <AnimatePresence mode="popLayout">
            {res.map(({ r, src }, i) => (
              <motion.div key={`${op}-${i}-${key(r)}`} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: i * 0.07 }} className="mb-1 rounded-md px-2 py-1 font-mono text-xs text-white" style={{ background: src === 1 ? 'var(--color-p1)' : 'var(--color-p2)' }}>
                {r.join(', ')}{op === 'union' && D1.some((x) => key(x) === key(r)) && src === 2 ? '  ← duplicate kept' : ''}
              </motion.div>
            ))}
          </AnimatePresence>
          <div className="mt-2 text-xs text-muted">{res.length} rows</div>
        </div>
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 09: join types on employee/dept from the notes ---------- */
const EMP: [string, number][] = [['Ankit', 100], ['Mohit', 100], ['Vikas', 100], ['Rohit', 100], ['Mudit', 200], ['Agam', 200], ['Sanjay', 200], ['Ashish', 200], ['Mukesh', 300], ['Rakesh', 500]]
const DEPT: [number, string][] = [[100, 'Analytics'], [200, 'IT'], [300, 'HR'], [400, 'Text Analytics']]
type JT = 'inner' | 'left' | 'right' | 'full' | 'semi' | 'anti' | 'cross'
export function JoinTypesViz() {
  const [jt, setJt] = useState<JT>('inner')
  const dn = (id: number) => DEPT.find((d) => d[0] === id)?.[1] ?? null
  const rows: (string | number | null)[][] = useMemo(() => {
    const matched = EMP.filter(([, d]) => dn(d)).map(([e, d]) => [e, d, dn(d)])
    const leftOnly = EMP.filter(([, d]) => !dn(d)).map(([e, d]) => [e, d, null])
    const rightOnly = DEPT.filter(([d]) => !EMP.some(([, ed]) => ed === d)).map(([d, n]) => [null, d, n])
    switch (jt) {
      case 'inner': return matched
      case 'left': return [...matched, ...leftOnly]
      case 'right': return [...matched, ...rightOnly]
      case 'full': return [...matched, ...leftOnly, ...rightOnly]
      case 'semi': return EMP.filter(([, d]) => dn(d)).map(([e, d]) => [e, d])
      case 'anti': return EMP.filter(([, d]) => !dn(d)).map(([e, d]) => [e, d])
      case 'cross': return EMP.flatMap(([e, d]) => DEPT.map(([, n]) => [e, d, n]))
    }
  }, [jt])
  const shown = rows.slice(0, 12)
  const venn = { inner: [0, 1, 0], left: [1, 1, 0], right: [0, 1, 1], full: [1, 1, 1], semi: [0, 1, 0], anti: [1, 0, 0], cross: [1, 1, 1] }[jt]
  const q = { inner: N.inner, left: N.left, right: N.right, full: N.full, semi: N.semi, anti: N.anti, cross: N.cross }[jt]
  return (
    <Frame title="employee_df.join(dept_df, dept_id)" hint="Rakesh is in dept 500 (no match); Text Analytics (400) has nobody">
      <Seg label="Join type" value={jt} onChange={setJt} options={(['inner', 'left', 'right', 'full', 'semi', 'anti', 'cross'] as JT[]).map((v) => ({ value: v, label: v === 'semi' ? 'left_semi' : v === 'anti' ? 'left_anti' : v }))} />
      <div className="mt-5 grid gap-5 md:grid-cols-[12rem_1fr]">
        <svg viewBox="0 0 200 130" className="w-full max-w-52" role="img" aria-label={`Venn diagram for ${jt} join`}>
          <defs>
            <clipPath id="vl"><circle cx="75" cy="65" r="55" /></clipPath>
          </defs>
          <circle cx="75" cy="65" r="55" fill={venn[0] ? 'var(--color-p1)' : 'var(--color-canvas)'} opacity={0.85} />
          <circle cx="125" cy="65" r="55" fill={venn[2] ? 'var(--color-p2)' : 'var(--color-canvas)'} opacity={0.85} />
          <circle cx="125" cy="65" r="55" clipPath="url(#vl)" fill={venn[1] ? 'var(--color-ink)' : 'var(--color-line)'} />
          <circle cx="75" cy="65" r="55" fill="none" stroke="var(--color-ink)" strokeWidth="1.5" />
          <circle cx="125" cy="65" r="55" fill="none" stroke="var(--color-ink)" strokeWidth="1.5" />
          <text x="26" y="70" fontSize="11" fill={venn[0] ? 'white' : 'var(--color-muted)'}>employee</text>
          <text x="138" y="70" fontSize="11" fill={venn[2] ? 'white' : 'var(--color-muted)'}>dept</text>
        </svg>
        <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
          <table className="w-full bg-white text-left text-sm">
            <thead className="bg-canvas"><tr><th className="px-3 py-1.5">emp_name</th><th className="px-3 py-1.5">dept_id</th>{jt !== 'semi' && jt !== 'anti' && <th className="px-3 py-1.5">dept_name</th>}</tr></thead>
            <tbody>
              <AnimatePresence mode="popLayout">
                {shown.map((r, i) => (
                  <motion.tr key={`${jt}-${i}`} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: i * 0.025 }} className="border-t border-line">
                    {r.map((c, j) => <td key={j} className={`px-3 py-1 font-mono ${c === null ? 'italic text-p4' : ''}`}>{c === null ? 'null' : String(c)}</td>)}
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          <div className="bg-canvas px-3 py-1.5 text-xs text-muted">{rows.length} rows{rows.length > shown.length ? `, first ${shown.length} shown` : ''}</div>
        </div>
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 10: JVMs, Py4J and task threads ---------- */
export function JvmViz() {
  const [cores, setCores] = useState(4)
  const [tasks, setTasks] = useState(0)
  useEffect(() => setTasks(0), [cores])
  return (
    <Frame title="Who runs where in PySpark" onReset={() => setTasks(0)}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-56"><Slider label="Executor cores (threads)" value={cores} min={1} max={8} onChange={setCores} /></div>
        <button className="btn btn-primary" onClick={() => setTasks((t) => t + 3)}>Send 3 tasks</button>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-2">
          {[['Python (PySpark)', 'your code', 'var(--color-p5)'], ['Py4J', 'socket bridge', 'var(--color-muted)'], ['Driver JVM', 'DAG, stages, tasks', 'var(--color-ink)']].map(([t, s, c], i) => (
            <motion.div key={t} initial={{ x: -10, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.12 }} className="rounded-xl px-3 py-2 text-white" style={{ background: c }}>
              <div className="text-sm font-semibold" style={{ color: i === 0 ? 'var(--color-ink)' : undefined }}>{t}</div>
              <div className="text-xs opacity-80" style={{ color: i === 0 ? 'var(--color-ink)' : undefined }}>{s}</div>
            </motion.div>
          ))}
        </div>
        <div className="rounded-2xl border-2 border-p1 p-3">
          <div className="text-sm font-semibold text-p1">Executor JVM: one process, {cores} threads</div>
          <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cores, 4)}, minmax(0,1fr))` }}>
            {Array.from({ length: cores }, (_, i) => {
              const running = Array.from({ length: tasks }, (_, t) => t).filter((t) => t % cores === i)
              return (
                <div key={i} className="min-h-20 rounded-xl bg-canvas p-2">
                  <div className="flex items-center gap-1 text-[0.7rem] text-muted"><Cpu size={11} /> thread {i + 1}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {running.map((t) => <motion.span key={t} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: t >= tasks - (tasks % cores || cores) ? 1 : 0.35 }} className="rounded px-1.5 text-[0.65rem] font-semibold text-white" style={{ background: pcolor(t) }}>T{t + 1}</motion.span>)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <DocNote q={tasks ? N.threads : N.py4j} />
    </Frame>
  )
}

/* ---------- 10: garbage collection ---------- */
export function GcViz() {
  const [pressure, setPressure] = useState(3)
  const [heap, setHeap] = useState<{ id: number; live: boolean }[]>([])
  const [gcs, setGcs] = useState(0)
  const [paused, setPaused] = useState(false)
  const [oom, setOom] = useState(false)
  const [run, setRun] = useState(false)
  const CAP = 40
  const tick = useCallback(() => {
    if (paused || oom) return
    setHeap((h) => {
      const add = Array.from({ length: pressure }, (_, i) => ({ id: Date.now() + i + Math.random(), live: Math.random() < 0.12 * pressure }))
      const next = [...h.map((o) => ({ ...o, live: o.live && Math.random() < 0.9 })), ...add]
      if (next.length >= CAP) {
        const survivors = next.filter((o) => o.live)
        if (survivors.length >= CAP * 0.85) {
          setOom(true)
          setRun(false)
          return next.slice(0, CAP)
        }
        setGcs((g) => g + 1)
        setPaused(true)
        setTimeout(() => setPaused(false), 250 + survivors.length * 25)
        return survivors
      }
      return next
    })
  }, [pressure, paused, oom])
  useTicker(run, 260, tick)
  const reset = () => { setHeap([]); setGcs(0); setOom(false); setRun(false); setPaused(false) }
  const q = oom ? N.gcOom : gcs > 6 || pressure >= 6 ? N.gcBad : N.gcGood
  return (
    <Frame title="An executor heap under memory pressure" hint="Illustrative: each square is a temporary object" onReset={reset}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-64"><Slider label="Objects created per tick (shuffle, UDFs, aggregations)" value={pressure} min={1} max={8} onChange={(v) => { setPressure(v); reset() }} /></div>
        <button className="btn btn-primary" onClick={() => setRun((r) => !r)} disabled={oom}>{run ? 'Pause' : 'Run tasks'}</button>
      </div>
      <div className={`mt-5 grid grid-cols-10 gap-1 rounded-2xl p-3 ring-2 ${oom ? 'bg-bad/10 ring-bad' : paused ? 'bg-p5/20 ring-p5' : 'bg-canvas ring-transparent'}`}>
        {Array.from({ length: CAP }, (_, i) => {
          const o = heap[i]
          return <motion.span key={o ? o.id : `e${i}`} initial={{ scale: 0 }} animate={{ scale: 1 }} className="aspect-square rounded" style={{ background: o ? (o.live ? 'var(--color-p1)' : 'var(--color-line)') : 'white' }} />
        })}
      </div>
      <div className="mt-2 flex gap-4 text-xs text-muted"><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-p1" /> still in use</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-line" /> garbage</span></div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Heap used" value={`${Math.round((heap.length / CAP) * 100)}%`} />
        <Stat label="GC runs" value={gcs} />
        <Stat label="State" value={oom ? 'OOM' : paused ? 'GC pause' : run ? 'running' : 'idle'} tone={oom ? 'var(--color-bad)' : paused ? 'var(--color-p2)' : undefined} />
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 10: serialization ---------- */
export function SerdeViz() {
  const [path, setPath] = useState<'shuffle' | 'udf' | 'task'>('shuffle')
  const s = useStepper(3, 1300)
  const ends = { shuffle: ['Executor', 'Executor'], udf: ['JVM', 'Python'], task: ['Driver', 'Executor'] }[path]
  const bits = '0101011001010101'
  return (
    <Frame title="Objects can't travel, bytes can" onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Where data moves" value={path} onChange={(v) => { setPath(v); s.reset() }} options={[{ value: 'shuffle', label: 'Shuffle' }, { value: 'udf', label: 'Python UDF' }, { value: 'task', label: 'Task launch' }]} />
      </div>
      <div className="mt-4"><StepControls s={s} labels={['In memory', 'Serialize', 'Deserialize']} /></div>
      <div className="mt-5 grid items-center gap-3 sm:grid-cols-[1fr_1.2fr_1fr]">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="text-xs font-semibold text-muted">{ends[0]}</div>
          {s.step === 0 && <motion.div layoutId="obj" className="mt-2 rounded-lg bg-p1 px-2 py-1.5 font-mono text-xs text-white">{'{name:"India", runs:350}'}</motion.div>}
        </div>
        <div className="flex h-16 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line">
          {s.step === 1 && (
            <motion.div layoutId="obj" className="font-mono text-xs text-p2">
              {bits.split('').map((b, i) => <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}>{b}</motion.span>)}
            </motion.div>
          )}
          {s.step !== 1 && <span className="text-xs text-muted">network / process boundary</span>}
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="text-xs font-semibold text-muted">{ends[1]}</div>
          {s.step === 2 && <motion.div layoutId="obj" className="mt-2 rounded-lg bg-p3 px-2 py-1.5 font-mono text-xs text-white">{'{name:"India", runs:350}'}</motion.div>}
        </div>
      </div>
      <DocNote q={s.step === 2 ? N.deserialize : s.step === 1 ? N.serialize : { shuffle: N.shuffleSer, udf: N.udfSer, task: N.taskSer }[path]} />
    </Frame>
  )
}

/* ---------- 12/15: bucketing and bucket joins ---------- */
const PIDS = [101, 205, 318, 412, 507, 640, 733, 821]
export function BucketingViz() {
  const [n, setN] = useState(4)
  const [same, setSame] = useState(true)
  const nb = same ? n : n + 1
  const bucketOf = (pid: number, k: number) => pid % k
  return (
    <Frame title="bucketBy(n, product_id) on two tables" hint="bucket = hash(product_id) mod n (illustrated with pid mod n)">
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-52"><Slider label="Buckets" value={n} min={2} max={6} onChange={setN} /></div>
        <button className="btn btn-ghost" onClick={() => setSame((s) => !s)} aria-pressed={!same}>{same ? 'Use a different bucket count for products' : 'Use the same bucket count'}</button>
      </div>
      <div className="mt-5 space-y-4">
        {[['orders_bucket', n, 'var(--color-p1)'], ['products_bucket', nb, 'var(--color-p2)']].map(([name, k, c]) => (
          <div key={String(name)}>
            <div className="mb-1 font-mono text-sm">{name} ({k} buckets)</div>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${k}, minmax(0,1fr))` }}>
              {Array.from({ length: Number(k) }, (_, b) => (
                <div key={b} className="min-h-16 rounded-xl bg-canvas p-2">
                  <div className="flex items-center gap-1 text-[0.65rem] text-muted"><Folder size={11} /> bucket {b}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {PIDS.filter((p) => bucketOf(p, Number(k)) === b).map((p) => <motion.span layout key={p} className="rounded px-1.5 text-[0.7rem] font-semibold text-white" style={{ background: String(c) }}>{p}</motion.span>)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <motion.div key={String(same)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`mt-4 rounded-xl px-4 py-2.5 text-sm font-semibold ${same ? 'bg-good/10 text-good' : 'bg-bad/10 text-bad'}`}>
        {same ? `Join bucket i with bucket i: ${n} tasks, no shuffle.` : 'Bucket layouts differ, so matching ids sit in different buckets: Spark must shuffle.'}
      </motion.div>
      <DocNote q={same ? N.bucketScan : N.bucketJoin} />
    </Frame>
  )
}

/* ---------- 13: many small files ---------- */
export function SmallFilesViz() {
  const [files, setFiles] = useState(50)
  const [size, setSize] = useState(6)
  const OPEN = 4
  const MAX = 128
  const parts: number[][] = []
  let cur: number[] = []
  let used = 0
  for (let i = 0; i < files; i++) {
    const cost = size + OPEN
    if (used + cost > MAX && cur.length) { parts.push(cur); cur = []; used = 0 }
    cur.push(i); used += cost
  }
  if (cur.length) parts.push(cur)
  const total = files * size
  return (
    <Frame title="Packing small files into partitions" hint="Simplified: each file costs its size + openCostInBytes (~4 MB) toward a 128 MB partition">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Number of files" value={files} min={1} max={80} onChange={setFiles} />
        <Slider label="Size of each file" value={size} min={1} max={64} onChange={setSize} format={(v) => `${v} MB`} />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {parts.slice(0, 24).map((p, i) => (
          <motion.div key={i} layout initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-28 rounded-xl bg-canvas p-2">
            <div className="text-[0.65rem] font-semibold">Partition {i + 1}</div>
            <div className="mt-1 flex flex-wrap gap-0.5">
              {p.map((f) => <span key={f} className="h-2.5 rounded-sm" style={{ width: `${Math.max(4, (size / MAX) * 100)}%`, background: pcolor(i) }} />)}
            </div>
            <div className="mt-1 text-[0.65rem] text-muted">{p.length} files</div>
          </motion.div>
        ))}
        {parts.length > 24 && <span className="self-center text-sm text-muted">+{parts.length - 24} more</span>}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Total data" value={`${total} MB`} />
        <Stat label="Partitions" value={parts.length} />
        <Stat label="Open-cost overhead" value={`${files * OPEN} MB`} />
      </div>
      <DocNote q={N.openCost} />
    </Frame>
  )
}

/* ---------- 14: why cache (recompute per action) ---------- */
export function WhyCacheViz() {
  const [cached, setCached] = useState(false)
  const [actions, setActions] = useState(0)
  const reads = cached ? Math.min(actions, 1) : actions
  const cost = (i: number) => (!cached || i === 0 ? 10 : 1)
  const total = Array.from({ length: actions }, (_, i) => cost(i)).reduce((a, b) => a + b, 0)
  return (
    <Frame title="One expensive DataFrame, three actions" hint="Illustrative cost: full recompute = 10, read from cache = 1" onReset={() => setActions(0)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Caching" value={cached ? 'on' : 'off'} onChange={(v) => { setCached(v === 'on'); setActions(0) }} options={[{ value: 'off', label: 'No cache' }, { value: 'on', label: 'df.cache()' }]} />
        <button className="btn btn-primary" onClick={() => setActions((a) => Math.min(a + 1, 3))} disabled={actions >= 3}><Play size={15} /> Run {['df.count()', 'df.filter(...).show()', 'df.write...'][Math.min(actions, 2)]}</button>
      </div>
      <div className="mt-5 space-y-2">
        {Array.from({ length: actions }, (_, i) => (
          <motion.div key={i} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2">
            <span className="w-40 shrink-0 font-mono text-xs">{['count()', 'filter().show()', 'write()'][i]}</span>
            <div className="flex flex-1 gap-1">
              {(cost(i) === 1 ? ['cache'] : ['read source', 'join', 'aggregate']).map((st) => (
                <motion.span key={st} initial={{ width: 0 }} animate={{ width: 'auto' }} className="rounded-md px-2 py-1 text-[0.7rem] font-semibold text-white" style={{ background: st === 'cache' ? 'var(--color-good)' : st === 'read source' ? 'var(--color-p2)' : 'var(--color-p1)' }}>{st}</motion.span>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Stat label="Reads from source" value={reads} />
        <Stat label="Total cost" value={total} tone={cached ? 'var(--color-good)' : undefined} />
      </div>
      <DocNote q={cached ? N.cacheHelps : N.recompute} />
    </Frame>
  )
}

/* ---------- 12: write modes ---------- */
export function WriteModesViz() {
  const [mode, setMode] = useState<'error' | 'overwrite' | 'append' | 'ignore'>('error')
  const [written, setWritten] = useState(false)
  const old = ['part-00000.parquet', 'part-00001.parquet']
  const fresh = ['part-00000-new.parquet', 'part-00001-new.parquet']
  const result = !written ? old : mode === 'overwrite' ? fresh : mode === 'append' ? [...old, ...fresh] : old
  const NOTE = { error: N.wmError, overwrite: N.wmOverwrite, append: N.wmAppend, ignore: N.wmIgnore }
  return (
    <Frame title='df.write.mode(...).parquet("/data/output")' hint="The folder already has data" onReset={() => setWritten(false)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Write mode" value={mode} onChange={(v) => { setMode(v); setWritten(false) }} options={[{ value: 'error', label: 'error (default)' }, { value: 'overwrite', label: 'overwrite' }, { value: 'append', label: 'append' }, { value: 'ignore', label: 'ignore' }]} />
        <button className="btn btn-primary" onClick={() => setWritten(true)} disabled={written}>Write</button>
      </div>
      <div className="mt-5 rounded-2xl bg-canvas p-4">
        <div className="flex items-center gap-2 font-mono text-sm font-semibold"><Folder size={15} /> /data/output/</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <AnimatePresence>
            {result.map((f) => (
              <motion.span key={f} layout initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.6 }}>
                <Pill color={f.includes('new') ? 'var(--color-p3)' : 'var(--color-p1)'}>{f}</Pill>
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
        {written && mode === 'error' && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1, x: [0, -5, 5, 0] }} className="mt-3 rounded-lg bg-bad px-3 py-2 text-sm text-white">AnalysisException: path /data/output already exists.</motion.p>}
        {written && mode === 'ignore' && <p className="mt-3 text-sm text-muted">Nothing written, no error.</p>}
      </div>
      <DocNote q={NOTE[mode]} />
    </Frame>
  )
}
