import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Plus, Server } from 'lucide-react'
import { useState } from 'react'
import { DocNote, Frame, Hint, MiniTable, Seg, Slider, Stat, StepControls, useStepper, type DocQuote } from './kit'

/**
 * Simulators for the research lessons (26 SQL, 27 Kafka). Captions are [lesson, verbatim text]
 * from the lesson's research note (checked by tests/viz-notes.test.ts). Every number a
 * simulator shows comes from the exported functions below, which tests check against DuckDB
 * or against the worked examples in the notes.
 */
export const NOTES_RESEARCH = {
  plan: [26, "Optimizers may plan things differently, but they don't compute intermediate results in a different order."],
  window: [26, "You can't filter on a window function in WHERE, because WHERE runs before the window is computed."],
  nullMeaning: [26, "Null means missing or not applicable, which isn't zero."],
  nullCompare: [26, 'Most functions return null for null input, and comparisons with null return null, not true.'],
  isNull: [26, 'Test with IS NULL, not = NULL.'],
  avg: [26, 'For 5, 10, 15, 20 and null, the sum is 50, but the average is 10 or 12.5 depending on whether the null counts in the denominator.'],
  avgStd: [26, 'Standard AVG skips nulls, giving 12.5.'],
  sparse: [26, 'If an item has no row in the reporting period, a self-join or window query leaves it out.'],
  sparseFix: [26, "SQLDA's fix: drive the query from a date dimension (one row per date) and left-join the facts to it."],
  partLog: [31, 'A topic is split into partitions. Each partition is an append-only, ordered log.'],
  sameKey: [31, 'Same key → same partition, which keeps per-key order. A null key spreads records across partitions.'],
  order: [31, 'Order is guaranteed only within a partition.'],
  grow: [31, 'Partitions can be increased but never decreased.'],
  remap: [31, 'Increasing them changes the key→partition mapping for new records, which breaks per-key ordering across the change.'],
  split: [31, 'Consumers sharing a group.id split the partitions between them.'],
  idle: [31, 'More consumers than partitions means the extras sit idle. This is why the partition count caps your parallelism.'],
  groups: [31, 'Different groups each get all the data independently.'],
  eager: [31, 'every consumer gives up all partitions, a stop-the-world pause.'],
  coop: [31, 'only the partitions that move are paused.'],
  sizing: [31, "The book's example: 100 ms per message is 10 msg/s per consumer, so a 100 msg/s peak needs at least 10 consumers, and therefore at least 10 partitions."],
  commitAfter: [31, 'Commit an offset after the record is processed. That gives at-least-once: a crash between processing and commit means reprocessing, not loss.'],
  commitFreq: [31, 'Committing more often means fewer duplicates after a crash but more overhead.'],
  noTx: [31, "Kafka transactions can't cover an external database."],
  storeOffsets: [31, 'Store the offsets in the database, in the same transaction as the results. On restart, seek to the stored offset.'],
} as const satisfies Record<string, DocQuote>
const N = NOTES_RESEARCH

/* ---------------------------------------------------------------- 26: order of evaluation */

export const ORDER_DATA: [string, number][] = [['a', 10], ['a', 30], ['b', 20], ['b', 4], ['c', 25], ['c', 15], ['d', 3], ['d', 50]]
export const ORDER_SQL = [
  ['SELECT', 'SELECT cust, SUM(amt) AS total,'],
  ['WINDOW', '       RANK() OVER (ORDER BY SUM(amt) DESC) AS rnk'],
  ['FROM', 'FROM orders'],
  ['WHERE', 'WHERE amt > 5'],
  ['GROUP BY', 'GROUP BY cust'],
  ['HAVING', 'HAVING SUM(amt) > 20'],
  ['ORDER BY', 'ORDER BY total DESC, cust'],
  ['LIMIT', 'LIMIT 2'],
] as const
export type OrderStep = { clause: string; columns: string[]; rows: (string | number)[][] }

/** Intermediate result after each clause, in evaluation order. */
export function orderSteps(data = ORDER_DATA): OrderStep[] {
  const from = data.map(([c, a]) => [c, a])
  const where = from.filter((r) => (r[1] as number) > 5)
  const sums = new Map<string, number>()
  where.forEach(([c, a]) => sums.set(c as string, (sums.get(c as string) ?? 0) + (a as number)))
  const grouped = [...sums.entries()].map(([c, s]) => [c, s])
  const having = grouped.filter((r) => (r[1] as number) > 20)
  const ranked = having.map((r) => [r[0], r[1], 1 + having.filter((o) => (o[1] as number) > (r[1] as number)).length])
  const ordered = [...ranked].sort((x, y) => (y[1] as number) - (x[1] as number) || String(x[0]).localeCompare(String(y[0])))
  return [
    { clause: 'FROM', columns: ['cust', 'amt'], rows: from },
    { clause: 'WHERE', columns: ['cust', 'amt'], rows: where },
    { clause: 'GROUP BY', columns: ['cust', 'SUM(amt)'], rows: grouped },
    { clause: 'HAVING', columns: ['cust', 'SUM(amt)'], rows: having },
    { clause: 'WINDOW', columns: ['cust', 'SUM(amt)', 'rnk'], rows: ranked },
    { clause: 'SELECT', columns: ['cust', 'total', 'rnk'], rows: ranked },
    { clause: 'ORDER BY', columns: ['cust', 'total', 'rnk'], rows: ordered },
    { clause: 'LIMIT', columns: ['cust', 'total', 'rnk'], rows: ordered.slice(0, 2) },
  ]
}

export function SqlOrderViz() {
  const steps = orderSteps()
  const s = useStepper(steps.length, 1600)
  const cur = steps[s.step]
  return (
    <Frame title="How the database evaluates a query" hint="Step through the clauses" onReset={s.reset}>
      <StepControls s={s} labels={steps.map((x) => x.clause)} />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <pre className="overflow-x-auto rounded-2xl bg-ink p-4 font-mono text-[0.8rem] leading-relaxed text-[#E6E8F5]" aria-label="Query">
          {ORDER_SQL.map(([clause, line]) => (
            <motion.span key={clause} className="block rounded px-1" animate={{ backgroundColor: clause === cur.clause || (clause === 'SELECT' && cur.clause === 'SELECT') ? 'rgba(255,199,154,0.28)' : 'rgba(0,0,0,0)' }}>
              {line}
            </motion.span>
          ))}
        </pre>
        <div className="rounded-2xl bg-canvas p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">After {cur.clause}</span>
            <span className="text-muted">{cur.rows.length} row(s)</span>
          </div>
          <MiniTable columns={cur.columns} rows={cur.rows} />
        </div>
      </div>
      <DocNote q={cur.clause === 'WINDOW' || cur.clause === 'WHERE' ? N.window : N.plan} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 26: nulls */

export type Tri = 'TRUE' | 'FALSE' | 'NULL'
export const NULL_EXPRS = ['x = 5', 'x = NULL', 'x IS NULL', 'x + 1', 'coalesce(x, 0)', 'x NOT IN (1, NULL)'] as const

/** Three-valued logic, evaluated by hand for the simulator (checked against DuckDB in tests). */
export function nullCases(x: number | null): Record<(typeof NULL_EXPRS)[number], Tri | number> {
  const notIn = (v: number | null, list: (number | null)[]): Tri => {
    if (v === null) return 'NULL'
    if (list.includes(v)) return 'FALSE'
    return list.includes(null) ? 'NULL' : 'TRUE'
  }
  return {
    'x = 5': x === null ? 'NULL' : x === 5 ? 'TRUE' : 'FALSE',
    'x = NULL': 'NULL',
    'x IS NULL': x === null ? 'TRUE' : 'FALSE',
    'x + 1': x === null ? 'NULL' : x + 1,
    'coalesce(x, 0)': x ?? 0,
    'x NOT IN (1, NULL)': notIn(x, [1, null]),
  }
}
export const AVG_VALUES = [5, 10, 15, 20, null]

export function SqlNullsViz() {
  const [x, setX] = useState<'5' | 'null'>('null')
  const [denom, setDenom] = useState<'skip' | 'count'>('skip')
  const cases = nullCases(x === 'null' ? null : 5)
  const sum = AVG_VALUES.reduce<number>((a, v) => a + (v ?? 0), 0)
  const n = denom === 'skip' ? AVG_VALUES.filter((v) => v !== null).length : AVG_VALUES.length
  const tone = (v: Tri | number) => (v === 'TRUE' ? 'var(--color-good)' : v === 'NULL' ? 'var(--color-muted)' : v === 'FALSE' ? 'var(--color-bad)' : 'var(--color-ink)')
  return (
    <Frame title="Three-valued logic" hint="Pick a value for x">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Value of x" value={x} onChange={setX} options={[{ value: '5', label: 'x = 5' }, { value: 'null', label: 'x = NULL' }]} />
      </div>
      <ul className="mt-5 grid gap-2 sm:grid-cols-2">
        {NULL_EXPRS.map((e) => (
          <li key={e} className="flex items-center justify-between rounded-xl bg-canvas px-4 py-2.5 font-mono text-sm">
            <span>{e}</span>
            <motion.b key={`${e}-${x}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ color: tone(cases[e]) }}>
              {String(cases[e])}
            </motion.b>
          </li>
        ))}
      </ul>
      <DocNote q={x === 'null' ? [N.nullCompare, N.isNull] : [N.nullMeaning]} />
      <div className="mt-6 rounded-2xl bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-sm">AVG of 5, 10, 15, 20, NULL</span>
          <Seg label="Null in the denominator" value={denom} onChange={setDenom} options={[{ value: 'skip', label: 'Skip the null' }, { value: 'count', label: 'Count the null' }]} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Stat label="Sum" value={sum} />
          <Stat label="Divide by" value={n} />
          <Stat label="Average" value={sum / n} tone={denom === 'skip' ? 'var(--color-good)' : undefined} />
        </div>
        <DocNote q={denom === 'skip' ? N.avgStd : N.avg} />
      </div>
    </Frame>
  )
}

/* ---------------------------------------------------------------- 26: sparse windows */

export const SPARSE = {
  months: ['2025-01-01', '2025-02-01', '2025-03-01'],
  items: ['shoe_a', 'shoe_b'],
  sales: [['shoe_a', '2025-01-01', 10], ['shoe_a', '2025-02-01', 20], ['shoe_a', '2025-03-01', 30], ['shoe_b', '2025-01-01', 5], ['shoe_b', '2025-02-01', 5]] as [string, string, number][],
}

/** Rolling 3-month total as of the last month, without and with a date dimension. */
export function sparseResult(mode: 'window' | 'dimension'): [string, number][] {
  const asOf = SPARSE.months[SPARSE.months.length - 1]
  const total = (item: string) => SPARSE.sales.filter(([i]) => i === item).reduce((a, r) => a + r[2], 0)
  const items = mode === 'window' ? SPARSE.items.filter((i) => SPARSE.sales.some(([it, m]) => it === i && m === asOf)) : SPARSE.items
  return items.map((i) => [i, total(i)])
}

export function SqlSparseViz() {
  const [mode, setMode] = useState<'window' | 'dimension'>('window')
  const res = sparseResult(mode)
  const label = (m: string) => new Date(m + 'T00:00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' })
  return (
    <Frame title="Rolling 3-month sales, as of March" hint="Compare the two queries">
      <Seg label="Query" value={mode} onChange={setMode} options={[{ value: 'window', label: 'Window over facts' }, { value: 'dimension', label: 'Date dimension + left join' }]} />
      <div className="mt-5 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="overflow-x-auto rounded-2xl bg-canvas p-4">
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="text-muted">
                <th className="px-2 py-1 text-left">item</th>
                {SPARSE.months.map((m) => <th key={m} className="px-2 py-1">{label(m)}</th>)}
              </tr>
            </thead>
            <tbody>
              {SPARSE.items.map((i) => (
                <tr key={i}>
                  <td className="px-2 py-2 text-left font-mono">{i}</td>
                  {SPARSE.months.map((m) => {
                    const r = SPARSE.sales.find(([it, mm]) => it === i && mm === m)
                    const filled = !r && mode === 'dimension'
                    return (
                      <td key={m} className="px-1 py-1">
                        <motion.div
                          animate={{ opacity: r || filled ? 1 : 0.5, scale: !r && mode === 'window' ? [1, 1.06, 1] : 1 }}
                          transition={{ repeat: !r && mode === 'window' ? Infinity : 0, duration: 1.4 }}
                          className={`rounded-lg px-2 py-2 font-mono ${r ? 'bg-p1 text-white' : filled ? 'border-2 border-dashed border-p3 text-p3' : 'border-2 border-dashed border-bad text-bad'}`}
                        >
                          {r ? r[2] : filled ? 'row from dim' : 'no row'}
                        </motion.div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-2xl bg-ink p-4 text-white">
          <div className="text-sm text-white/60">Result as of March</div>
          <ul className="mt-2 space-y-2">
            <AnimatePresence initial={false}>
              {res.map(([i, t]) => (
                <motion.li key={i} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex justify-between rounded-lg bg-white/10 px-3 py-2 font-mono text-sm">
                  <span>{i}</span>
                  <b>{t}</b>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {mode === 'window' && <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-[#FFC79A]"><AlertTriangle size={15} /> shoe_b is missing</p>}
        </div>
      </div>
      <DocNote q={mode === 'window' ? N.sparse : N.sparseFix} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 27: partitions and keys */

/** FNV-1a: a stand-in hash so the same key always lands in the same lane. Not Kafka's partitioner. */
export function laneOf(key: string, partitions: number) {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0
  return h % partitions
}
const KEYS = ['cust-1', 'cust-2', 'cust-3', 'cust-4']
const KEY_COLOR: Record<string, string> = { 'cust-1': 'var(--color-p1)', 'cust-2': 'var(--color-p2)', 'cust-3': 'var(--color-p3)', 'cust-4': 'var(--color-p4)' }
type Rec = { id: number; key: string | null; part: number; era: number }

export function KafkaPartitionsViz() {
  const [parts, setParts] = useState(3)
  const [recs, setRecs] = useState<Rec[]>([])
  const [rr, setRr] = useState(0)
  const send = (key: string | null) => {
    const part = key === null ? rr % parts : laneOf(key, parts)
    if (key === null) setRr((r) => r + 1)
    setRecs((rs) => [...rs, { id: rs.length, key, part, era: parts }])
  }
  const moved = KEYS.filter((k) => {
    const lanes = new Set(recs.filter((r) => r.key === k).map((r) => r.part))
    return lanes.size > 1
  })
  const reset = () => { setParts(3); setRecs([]); setRr(0) }
  const lastWasGrow = recs.length > 0 && parts > recs[recs.length - 1].era
  return (
    <Frame title="Producing keyed records" hint="Send records, then add a partition" onReset={reset}>
      <div className="flex flex-wrap items-center gap-2">
        {KEYS.map((k) => (
          <button key={k} className="btn btn-ghost !py-1.5 text-sm" onClick={() => send(k)}>
            <i className="h-2.5 w-2.5 rounded-full" style={{ background: KEY_COLOR[k] }} /> send {k}
          </button>
        ))}
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => send(null)}>send (no key)</button>
        <button className="btn btn-primary !py-1.5 text-sm" onClick={() => setParts((p) => Math.min(p + 1, 6))} disabled={parts >= 6}>
          <Plus size={15} /> Add partition
        </button>
      </div>
      <div className="mt-5 space-y-2">
        {Array.from({ length: parts }, (_, p) => (
          <div key={p} className="flex items-center gap-3">
            <span className="w-24 shrink-0 font-mono text-sm text-muted">partition {p}</span>
            <div className="flex min-h-11 flex-1 flex-wrap items-center gap-1.5 rounded-xl bg-canvas px-2 py-1.5">
              <AnimatePresence>
                {recs.filter((r) => r.part === p).map((r, off) => (
                  <motion.span
                    key={r.id}
                    initial={{ opacity: 0, x: -40 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`rounded-md px-2 py-1 font-mono text-[0.7rem] text-white ${r.key && moved.includes(r.key) ? 'ring-2 ring-bad ring-offset-1' : ''}`}
                    style={{ background: r.key ? KEY_COLOR[r.key] : 'var(--color-muted)' }}
                    title={`offset ${off}`}
                  >
                    {off}:{r.key ?? '∅'}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          </div>
        ))}
      </div>
      <Hint>Each chip shows offset:key. Placement here uses a stand-in hash, not Kafka's real partitioner; the rule it illustrates is the same.</Hint>
      {moved.length > 0 ? <DocNote q={[N.grow, N.remap]} pre={`${moved.join(', ')} now span more than one partition.`} /> : lastWasGrow ? <DocNote q={N.grow} /> : <DocNote q={recs.length ? [N.sameKey, N.order] : N.partLog} />}
    </Frame>
  )
}

/* ---------------------------------------------------------------- 27: consumer groups */

/** Round-robin assignment; consumers past the partition count get nothing. */
export function assign(partitions: number, consumers: number): number[][] {
  const out: number[][] = Array.from({ length: consumers }, () => [])
  for (let p = 0; p < partitions; p++) out[p % consumers].push(p)
  return out
}

/** Sticky reassignment after a membership change: keep owners where possible, move the rest. */
export function stickyAssign(prev: number[][], partitions: number, consumers: number): number[][] {
  const cap = Math.ceil(partitions / consumers)
  const out: number[][] = Array.from({ length: consumers }, (_, c) => (prev[c] ?? []).filter((p) => p < partitions).slice(0, cap))
  const owned = new Set(out.flat())
  for (let p = 0; p < partitions; p++) {
    if (owned.has(p)) continue
    const target = out.reduce((best, cur, i) => (cur.length < out[best].length ? i : best), 0)
    out[target].push(p)
  }
  // rebalance so no consumer has two more than another
  for (;;) {
    const max = out.reduce((b, c, i) => (c.length > out[b].length ? i : b), 0)
    const min = out.reduce((b, c, i) => (c.length < out[b].length ? i : b), 0)
    if (out[max].length - out[min].length <= 1) break
    out[min].push(out[max].pop()!)
  }
  return out.map((ps) => [...ps].sort((a, b) => a - b))
}

/** Partitions whose owner differs between two assignments. */
export function movedPartitions(a: number[][], b: number[][]): number[] {
  const owner = (asg: number[][]) => new Map(asg.flatMap((ps, c) => ps.map((p) => [p, c] as const)))
  const oa = owner(a)
  const ob = owner(b)
  return [...ob.keys()].filter((p) => oa.get(p) !== ob.get(p)).sort((x, y) => x - y)
}

/** Consumers needed for a peak rate when each message takes `msPerMessage` to process. */
export function requiredConsumers(msPerMessage: number, peakPerSecond: number) {
  return Math.ceil((peakPerSecond * msPerMessage) / 1000)
}

const CONSUMER_COLORS = ['var(--color-p1)', 'var(--color-p2)', 'var(--color-p3)', 'var(--color-p4)', 'var(--color-p5)', '#7A5CFF', '#19B39C', '#E64C8A']

export function KafkaGroupsViz() {
  const [partitions, setPartitions] = useState(4)
  const [consumers, setConsumers] = useState(3)
  const [mode, setMode] = useState<'eager' | 'coop'>('coop')
  const [asg, setAsg] = useState(() => assign(4, 3))
  const [paused, setPaused] = useState<number[]>([])
  const [groupB, setGroupB] = useState(false)
  const [ms, setMs] = useState(100)
  const [peak, setPeak] = useState(100)

  const change = (p: number, c: number) => {
    const next = mode === 'coop' ? stickyAssign(asg, p, c) : assign(p, c)
    setPaused(mode === 'eager' ? Array.from({ length: p }, (_, i) => i) : movedPartitions(asg, next))
    setAsg(next)
    setPartitions(p)
    setConsumers(c)
  }
  const idle = asg.filter((ps) => ps.length === 0).length
  const need = requiredConsumers(ms, peak)
  return (
    <Frame title="Consumer groups share partitions" hint="Change the group size and watch the rebalance" onReset={() => { setMode('coop'); setAsg(assign(4, 3)); setPartitions(4); setConsumers(3); setPaused([]); setGroupB(false) }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Partitions" value={partitions} min={1} max={8} onChange={(v) => change(v, consumers)} />
        <Slider label="Consumers in group A" value={consumers} min={1} max={8} onChange={(v) => change(partitions, v)} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Seg label="Rebalance style" value={mode} onChange={setMode} options={[{ value: 'eager', label: 'Eager' }, { value: 'coop', label: 'Cooperative' }]} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setGroupB((g) => !g)} aria-pressed={groupB}>
          {groupB ? 'Remove' : 'Add'} group B
        </button>
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {asg.map((ps, c) => (
          <motion.div key={c} layout className={`rounded-2xl p-3 ring-2 ${ps.length ? 'bg-canvas ring-transparent' : 'bg-bad/10 ring-bad/50'}`}>
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Server size={15} style={{ color: CONSUMER_COLORS[c % CONSUMER_COLORS.length] }} /> A-consumer {c + 1}
              {!ps.length && <span className="ml-auto text-xs font-medium text-bad">idle</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ps.map((p) => (
                <motion.span
                  key={`${p}-${c}`}
                  layoutId={`part-${p}`}
                  animate={{ opacity: paused.includes(p) ? [1, 0.25, 1] : 1 }}
                  transition={{ duration: 0.9, repeat: paused.includes(p) ? 2 : 0 }}
                  className="rounded-md px-2 py-1 font-mono text-xs text-white"
                  style={{ background: CONSUMER_COLORS[c % CONSUMER_COLORS.length] }}
                >
                  P{p}
                </motion.span>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
      {groupB && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl bg-ink p-3 text-white">
          <div className="text-sm font-semibold">Group B, one consumer</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{Array.from({ length: partitions }, (_, p) => <span key={p} className="rounded-md bg-white/15 px-2 py-1 font-mono text-xs">P{p}</span>)}</div>
        </motion.div>
      )}
      <div className="mt-3 flex flex-wrap gap-3 text-sm text-muted">
        <span>Last rebalance paused: {paused.length ? paused.map((p) => `P${p}`).join(', ') : 'nothing'}</span>
      </div>
      <DocNote q={groupB ? N.groups : idle ? N.idle : paused.length ? (mode === 'eager' ? N.eager : N.coop) : N.split} />

      <div className="mt-6 rounded-2xl bg-canvas p-4">
        <div className="font-semibold">How many partitions do you need?</div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Slider label="Processing time per message" value={ms} min={10} max={500} step={10} onChange={setMs} format={(v) => `${v} ms`} />
          <Slider label="Peak rate" value={peak} min={10} max={1000} step={10} onChange={setPeak} format={(v) => `${v} msg/s`} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="One consumer handles" value={`${+(1000 / ms).toFixed(1)}/s`} />
          <Stat label="Consumers needed" value={need} />
          <Stat label="Partitions, at least" value={need} tone="var(--color-p1)" />
        </div>
        <DocNote q={N.sizing} />
      </div>
    </Frame>
  )
}

/* ---------------------------------------------------------------- 27: offsets */

export type OffsetMode = 'commit' | 'db'
export const OFFSET_STEPS = ['Poll 0–5', 'Process 0–2', 'Commit', 'Process 3–4', 'Crash', 'Restart']

/** State after each step: processed results (may repeat), committed/stored offset, and whether the consumer is up. */
export function offsetSim(mode: OffsetMode) {
  const states: { results: number[]; committed: number; up: boolean }[] = []
  let results: number[] = []
  let committed = 0
  const push = (up = true) => states.push({ results: [...results], committed, up })
  push() // poll
  results = [0, 1, 2]
  if (mode === 'db') committed = 3 // offset written in the same transaction as each result
  push()
  committed = 3
  push()
  results = [...results, 3, 4]
  if (mode === 'db') committed = 5
  push()
  push(false) // crash before the next commit
  for (let o = committed; o <= 4; o++) results.push(o) // restart from the committed/stored offset
  committed = 5
  push()
  return states
}

export function KafkaOffsetsViz() {
  const [mode, setMode] = useState<OffsetMode>('commit')
  const s = useStepper(OFFSET_STEPS.length, 1700)
  const st = offsetSim(mode)[s.step]
  const dupes = st.results.filter((r, i) => st.results.indexOf(r) !== i)
  const caption: DocQuote[] = s.step === 5 ? (mode === 'commit' ? [N.commitAfter] : [N.storeOffsets]) : mode === 'commit' ? (s.step === 2 ? [N.commitFreq] : [N.commitAfter]) : [N.noTx, N.storeOffsets]
  return (
    <Frame title="Offsets, crashes and duplicates" hint="Step through a crash" onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Where the offset is stored" value={mode} onChange={(v) => { setMode(v); s.reset() }} options={[{ value: 'commit', label: 'Commit to Kafka after processing' }, { value: 'db', label: 'Offset in the database transaction' }]} />
      </div>
      <div className="mt-4"><StepControls s={s} labels={OFFSET_STEPS} /></div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">Partition log</span>
            <span className={st.up ? 'text-good' : 'font-semibold text-bad'}>{st.up ? 'consumer running' : 'consumer crashed'}</span>
          </div>
          <div className="relative flex gap-1.5">
            {Array.from({ length: 6 }, (_, o) => (
              <div key={o} className={`grid h-12 flex-1 place-items-center rounded-lg font-mono text-sm ${st.results.includes(o) ? 'bg-p1 text-white' : 'bg-white ring-1 ring-line'}`}>
                {o}
              </div>
            ))}
          </div>
          <motion.div className="mt-2 text-sm" key={st.committed}>
            {mode === 'commit' ? 'Committed offset in Kafka' : 'Offset stored in the database'}: <b className="font-mono">{st.committed}</b>
          </motion.div>
        </div>
        <div className="rounded-2xl bg-ink p-4 text-white">
          <div className="text-sm text-white/60">Results written to the database</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <AnimatePresence>
              {st.results.map((r, i) => (
                <motion.span key={`${r}-${i}`} initial={{ scale: 0 }} animate={{ scale: 1 }} className={`rounded-md px-2 py-1 font-mono text-xs ${i >= st.results.indexOf(r) && st.results.indexOf(r) !== i ? 'bg-bad' : 'bg-white/15'}`}>
                  rec {r}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          {dupes.length > 0 && <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-[#FFC79A]"><AlertTriangle size={15} /> processed twice: {dupes.join(', ')}</p>}
        </div>
      </div>
      <DocNote q={caption} />
    </Frame>
  )
}
