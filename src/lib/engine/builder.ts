/** Scenario builder: a pipeline of steps that compiles to a PySpark script. */
import { datasets } from './data'
import { runScript } from './runner'
import { DEFAULT_CLUSTER, type ClusterConfig } from './twin'

export type Step =
  | { id: string; k: 'filter'; col: string; op: string; val: string }
  | { id: string; k: 'select'; cols: string[] }
  | { id: string; k: 'compute'; name: string; mode: 'multiply' | 'subtract' | 'when' | 'upper' | 'round'; a: string; b: string; op: string; val: string; then: string; other: string }
  | { id: string; k: 'groupBy'; keys: string[]; aggs: { fn: string; col: string; alias: string }[] }
  | { id: string; k: 'join'; dataset: string; on: string; how: string; broadcast: boolean }
  | { id: string; k: 'orderBy'; col: string; desc: boolean }
  | { id: string; k: 'limit'; n: number }
  | { id: string; k: 'repartition'; n: number; col: string }
  | { id: string; k: 'coalesce'; n: number }
  | { id: string; k: 'dedupe'; cols: string[] }
  | { id: string; k: 'cache' }

export type Sink = { k: 'show'; n: number } | { k: 'count' } | { k: 'write'; path: string; format: string; mode: string; partitionBy: string }
export interface Scenario {
  source: string
  steps: Step[]
  sink: Sink
  aqe: boolean | null
  shufflePartitions: number | null
}

export const STEP_LABEL: Record<Step['k'], string> = {
  filter: 'Filter rows',
  select: 'Select columns',
  compute: 'Add a column',
  groupBy: 'Group & aggregate',
  join: 'Join a dataset',
  orderBy: 'Sort',
  limit: 'Limit',
  repartition: 'Repartition',
  coalesce: 'Coalesce',
  dedupe: 'Drop duplicates',
  cache: 'Cache',
}
export const STEP_LESSON: Record<Step['k'], number> = { filter: 9, select: 9, compute: 9, groupBy: 8, join: 15, orderBy: 9, limit: 9, repartition: 8, coalesce: 8, dedupe: 9, cache: 14 }
export const WIDE_STEPS = new Set<Step['k']>(['groupBy', 'join', 'orderBy', 'repartition', 'dedupe'])

const q = (s: string) => JSON.stringify(s)
const lit = (v: string) => (v.trim() !== '' && !isNaN(Number(v)) ? v.trim() : q(v))
const varOf = (name: string) => (name === 'employee' ? 'employee_df' : name === 'dept' ? 'dept_df' : name)

export function readLine(name: string) {
  const d = datasets().find((x) => x.name === name)!
  return d.format === 'csv' ? `spark.read.csv(${q(d.path)}, header=True, inferSchema=True)` : `spark.read.${d.format}(${q(d.path)})`
}

export function stepCode(s: Step): string {
  switch (s.k) {
    case 'filter':
      return `df = df.filter(col(${q(s.col)}) ${s.op} ${lit(s.val)})`
    case 'select':
      return `df = df.select(${s.cols.map(q).join(', ')})`
    case 'compute':
      if (s.mode === 'multiply') return `df = df.withColumn(${q(s.name)}, col(${q(s.a)}) * col(${q(s.b)}))`
      if (s.mode === 'subtract') return `df = df.withColumn(${q(s.name)}, col(${q(s.a)}) - col(${q(s.b)}))`
      if (s.mode === 'upper') return `df = df.withColumn(${q(s.name)}, upper(col(${q(s.a)})))`
      if (s.mode === 'round') return `df = df.withColumn(${q(s.name)}, round(col(${q(s.a)}), 2))`
      return `df = df.withColumn(${q(s.name)}, when(col(${q(s.a)}) ${s.op} ${lit(s.val)}, ${lit(s.then)}).otherwise(${lit(s.other)}))`
    case 'groupBy': {
      const aggs = s.aggs.map((a) => `${a.fn}(${a.fn === 'count' ? '"*"' : q(a.col)}).alias(${q(a.alias || `${a.fn}_${a.col}`)})`)
      return `df = df.groupBy(${s.keys.map(q).join(', ')}).agg(${aggs.join(', ')})`
    }
    case 'join':
      return `df = df.join(${s.broadcast ? `broadcast(${varOf(s.dataset)})` : varOf(s.dataset)}, ${q(s.on)}, ${q(s.how)})`
    case 'orderBy':
      return `df = df.orderBy(col(${q(s.col)}).${s.desc ? 'desc' : 'asc'}())`
    case 'limit':
      return `df = df.limit(${s.n})`
    case 'repartition':
      return s.col ? `df = df.repartition(${s.n}, ${q(s.col)})` : `df = df.repartition(${s.n})`
    case 'coalesce':
      return `df = df.coalesce(${s.n})`
    case 'dedupe':
      return s.cols.length ? `df = df.dropDuplicates([${s.cols.map(q).join(', ')}])` : `df = df.dropDuplicates()`
    case 'cache':
      return `df = df.cache()`
  }
}

export function sinkCode(s: Sink): string {
  if (s.k === 'show') return `df.show(${s.n})`
  if (s.k === 'count') return `df.count()`
  return `df.write.mode(${q(s.mode)})${s.partitionBy ? `.partitionBy(${q(s.partitionBy)})` : ''}.format(${q(s.format)}).save(${s.format === 'noop' ? '' : q(s.path)})`
}

export function generate(sc: Scenario, upTo = sc.steps.length, withSink = true): string {
  const lines = ['from pyspark.sql.functions import *', '']
  if (sc.aqe !== null) lines.push(`spark.conf.set("spark.sql.adaptive.enabled", ${sc.aqe ? 'True' : 'False'})`)
  if (sc.shufflePartitions !== null) lines.push(`spark.conf.set("spark.sql.shuffle.partitions", ${sc.shufflePartitions})`)
  if (sc.aqe !== null || sc.shufflePartitions !== null) lines.push('')
  const joins = [...new Set(sc.steps.slice(0, upTo).filter((s) => s.k === 'join').map((s) => (s as Extract<Step, { k: 'join' }>).dataset))]
  for (const j of joins) lines.push(`${varOf(j)} = ${readLine(j)}`)
  lines.push(`df = ${readLine(sc.source)}`)
  for (const s of sc.steps.slice(0, upTo)) lines.push(stepCode(s))
  if (withSink) lines.push('', sinkCode(sc.sink))
  return lines.join('\n') + '\n'
}

/** Columns available after each step (index 0 = after the source), plus any error per step. */
export function schemaTrail(sc: Scenario): { cols: string[]; error?: string }[] {
  const out: { cols: string[]; error?: string }[] = []
  for (let i = 0; i <= sc.steps.length; i++) {
    const r = runScript(generate(sc, i, false), DEFAULT_CLUSTER)
    if (r.error) {
      out.push({ cols: out[out.length - 1]?.cols ?? [], error: r.error.message })
      continue
    }
    out.push({ cols: r.frames.df?.fields.map((f) => f.name) ?? [] })
  }
  return out
}

let n = 0
export const sid = () => `s${Date.now().toString(36)}${n++}`

export function newStep(k: Step['k'], cols: string[]): Step {
  const c0 = cols[0] ?? ''
  const id = sid()
  switch (k) {
    case 'filter':
      return { id, k, col: cols.includes('order_status') ? 'order_status' : c0, op: '==', val: cols.includes('order_status') ? 'DELIVERED' : '' }
    case 'select':
      return { id, k, cols: cols.slice(0, 3) }
    case 'compute':
      return { id, k, name: 'sales', mode: 'multiply', a: cols.includes('unit_price') ? 'unit_price' : c0, b: cols.includes('quantity') ? 'quantity' : (cols[1] ?? c0), op: '>', val: '0', then: 'HIGH', other: 'LOW' }
    case 'groupBy':
      return { id, k, keys: [cols.includes('state') ? 'state' : c0], aggs: [{ fn: 'count', col: '*', alias: 'rows' }] }
    case 'join':
      return { id, k, dataset: 'products', on: 'product_id', how: 'inner', broadcast: false }
    case 'orderBy':
      return { id, k, col: c0, desc: true }
    case 'limit':
      return { id, k, n: 10 }
    case 'repartition':
      return { id, k, n: 8, col: '' }
    case 'coalesce':
      return { id, k, n: 4 }
    case 'dedupe':
      return { id, k, cols: [] }
    case 'cache':
      return { id, k }
  }
}

export interface Preset {
  id: string
  title: string
  lesson: number
  scenario: Scenario
  cluster?: Partial<ClusterConfig>
}
export const PRESETS: Preset[] = [
  {
    id: 'revenue',
    title: 'Revenue by state',
    lesson: 8,
    scenario: {
      source: 'orders',
      steps: [
        { id: 'p1', k: 'filter', col: 'order_status', op: '==', val: 'DELIVERED' },
        { id: 'p2', k: 'compute', name: 'sales', mode: 'multiply', a: 'unit_price', b: 'quantity', op: '>', val: '0', then: '', other: '' },
        { id: 'p3', k: 'groupBy', keys: ['state'], aggs: [{ fn: 'sum', col: 'sales', alias: 'total_sales' }] },
        { id: 'p4', k: 'orderBy', col: 'total_sales', desc: true },
      ],
      sink: { k: 'show', n: 10 },
      aqe: null,
      shufflePartitions: null,
    },
  },
  {
    id: 'margin',
    title: 'Margin by category (join)',
    lesson: 15,
    scenario: {
      source: 'orders',
      steps: [
        { id: 'm1', k: 'join', dataset: 'products', on: 'product_id', how: 'inner', broadcast: false },
        { id: 'm2', k: 'compute', name: 'unit_margin', mode: 'subtract', a: 'unit_price', b: 'cost_price', op: '>', val: '0', then: '', other: '' },
        { id: 'm3', k: 'groupBy', keys: ['category'], aggs: [{ fn: 'avg', col: 'unit_margin', alias: 'avg_margin' }] },
      ],
      sink: { k: 'show', n: 10 },
      aqe: null,
      shufflePartitions: null,
    },
  },
  {
    id: 'lake',
    title: 'Partitioned lake write',
    lesson: 12,
    scenario: {
      source: 'trips',
      steps: [{ id: 'l1', k: 'filter', col: 'fare_amount', op: '>', val: '0' }],
      sink: { k: 'write', path: '/lake/trips', format: 'parquet', mode: 'overwrite', partitionBy: 'pickup_date' },
      aqe: null,
      shufflePartitions: null,
    },
  },
  {
    id: 'tiny',
    title: 'Small data, 200 shuffle partitions',
    lesson: 18,
    cluster: { executors: 2, executorCores: 2 },
    scenario: {
      source: 'employee',
      steps: [{ id: 't1', k: 'groupBy', keys: ['dept_id'], aggs: [{ fn: 'avg', col: 'salary', alias: 'avg_salary' }] }],
      sink: { k: 'show', n: 10 },
      aqe: false,
      shufflePartitions: null,
    },
  },
]
