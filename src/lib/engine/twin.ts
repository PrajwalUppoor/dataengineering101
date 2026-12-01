/**
 * Digital twin: turns the actions recorded by a script into Spark jobs, stages and tasks on a
 * simulated cluster.
 *
 * Rules taken from the course notes (and tested in tests/engine.test.ts):
 *  - every action creates one job; transformations are lazy (lesson 8)
 *  - a wide transformation (groupBy, join, orderBy, distinct, repartition, window) ends a stage
 *    with a shuffle; stages = 1 + wide transformations (lesson 8)
 *  - initial partitions = max(number of cores, file size / 128 MB) (lessons 8, 13)
 *  - after a shuffle Spark uses spark.sql.shuffle.partitions (default 200) (lesson 8)
 *  - tasks per stage = partitions; parallel tasks = total cores (lessons 4, 8)
 *  - broadcast hash join for a small side, otherwise shuffle sort merge join (lesson 15)
 *  - AQE coalesces small shuffle partitions, splits skewed ones and can switch to a broadcast
 *    join using runtime statistics (lesson 18)
 *  - executor memory: (memory - 300 MB) x 0.6 unified; spill when a task needs more (lesson 25)
 *  - collect() pulls results into the driver; too much data crashes it (lesson 25)
 *  - cached data is reused by later actions (lesson 14)
 *
 * Timings are illustrative (a core reads ~128 MB/s, shuffle reads ~64 MB/s, spilled MB cost 3x).
 */
import { hashValue } from './expr'
import type { ActionRecord, Plan, WriteRecord } from './frame'

export interface ClusterConfig {
  executors: number
  executorCores: number
  executorMemoryGB: number
  driverMemoryMB: number
  shufflePartitions: number
  aqe: boolean
  broadcastMB: number
}
export const DEFAULT_CLUSTER: ClusterConfig = { executors: 2, executorCores: 4, executorMemoryGB: 4, driverMemoryMB: 1024, shufflePartitions: 200, aqe: false, broadcastMB: 10 }

export interface TwinTask {
  stage: number
  idx: number
  mb: number
  dur: number
  slot: number
  start: number
  spillMB: number
}
export interface TwinStage {
  id: number
  jobId: number
  name: string
  ops: string[]
  kind: 'scan' | 'shuffle' | 'broadcast' | 'cache'
  tasks: number
  inputMB: number
  shuffleReadMB: number
  shuffleWriteMB: number
  spillMB: number
  start: number
  end: number
  parents: number[]
  maxTask: number
  medianTask: number
  skipped: boolean
  note?: string
}
export interface TwinJob {
  id: number
  action: string
  line: number
  stages: TwinStage[]
  tasks: TwinTask[]
  start: number
  end: number
  failed?: string
}
export interface TwinWarning {
  level: 'error' | 'warn' | 'tip'
  text: string
  lesson: number
  line?: number
}
export interface TwinReport {
  cfg: ClusterConfig
  jobs: TwinJob[]
  warnings: TwinWarning[]
  totals: { time: number; spillMB: number; shuffleMB: number; jobs: number; stages: number; tasks: number }
  writes: (WriteRecord & { files: number })[]
  joins: { line?: number; strategy: string; reason: string }[]
}

const READ_MBPS = 128
const SHUFFLE_MBPS = 64
const RESERVED_MB = 300
const FRACTION = 0.6

export function configFromConf(base: ClusterConfig, conf: Map<string, string>): ClusterConfig {
  const c = { ...base }
  const sp = conf.get('spark.sql.shuffle.partitions')
  if (sp && sp !== '200') c.shufflePartitions = Math.max(1, Number(sp))
  const aqe = conf.get('spark.sql.adaptive.enabled')
  if (aqe !== undefined && conf.has('__userset:spark.sql.adaptive.enabled')) c.aqe = aqe.toLowerCase() === 'true'
  const bt = conf.get('spark.sql.autoBroadcastJoinThreshold')
  if (bt && conf.has('__userset:spark.sql.autoBroadcastJoinThreshold')) c.broadcastMB = Number(bt) < 0 ? -1 : parseSize(bt) / (1024 * 1024)
  const em = conf.get('spark.executor.memory')
  if (em) c.executorMemoryGB = parseSize(em) / 1024 ** 3
  const ec = conf.get('spark.executor.cores')
  if (ec) c.executorCores = Number(ec)
  const ei = conf.get('spark.executor.instances')
  if (ei) c.executors = Number(ei)
  const dm = conf.get('spark.driver.memory')
  if (dm) c.driverMemoryMB = parseSize(dm) / 1024 ** 2
  return c
}
export function parseSize(s: string): number {
  const m = String(s).trim().toLowerCase().match(/^([\d.]+)\s*([kmgt]?)b?$/)
  if (!m) return Number(s) || 0
  const mult = { '': 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3, t: 1024 ** 4 }[m[2] as '' | 'k' | 'm' | 'g' | 't']
  return Number(m[1]) * mult
}

export const totalCores = (c: ClusterConfig) => c.executors * c.executorCores
export const execMemPerTaskMB = (c: ClusterConfig) => ((c.executorMemoryGB * 1024 - RESERVED_MB) * FRACTION) / c.executorCores

const WIDE = new Set(['aggregate', 'sort', 'distinct', 'repartition', 'window', 'setop'])
const rowsOf = (p: Plan) => p.run().rows.length
const widthOf = (p: Plan) => p.run().fields.length

/* ---------- size & partition estimates ---------- */
interface Est {
  mb: number
  parts: number
  sizes: number[]
}
interface Ctx {
  cfg: ClusterConfig
  joins: TwinReport['joins']
  memo: Map<number, Est>
  notes: Map<number, string>
}

function sourceMB(p: Plan): number {
  if (p.op === 'scan' || p.op === 'local') return p.meta.virtualMB ?? 1
  if (p.op === 'filter' || p.op === 'project' || p.op === 'window') return sourceMB(p.children[0])
  return estimate(p, { cfg: DEFAULT_CLUSTER, joins: [], memo: new Map(), notes: new Map() }).mb
}

function evenSizes(mb: number, n: number) {
  return Array.from({ length: n }, () => mb / n)
}

/** Distribute data over shuffle partitions using the real key distribution of the sample rows. */
function hashSizes(p: Plan, keyOf: ((r: import('./data').Row) => string) | undefined, mb: number, n: number): number[] {
  if (!keyOf) return evenSizes(mb, n)
  const rows = p.run().rows
  if (!rows.length) return evenSizes(mb, n)
  const counts = new Array(n).fill(0)
  for (const r of rows) counts[hashValue(keyOf(r)) % n]++
  return counts.map((c) => (c / rows.length) * mb)
}

function aqeCoalesce(sizes: number[]): number[] {
  // twin assumption: merge adjacent small partitions up to ~64 MB, drop empty ones
  const target = 64
  const out: number[] = []
  let cur = 0
  for (const s of sizes) {
    if (cur > 0 && cur + s > target) {
      out.push(cur)
      cur = 0
    }
    cur += s
  }
  if (cur > 0 || !out.length) out.push(cur)
  return out
}
function aqeSplitSkew(sizes: number[]): { sizes: number[]; split: number } {
  const sorted = sizes.filter((x) => x > 1e-6).sort((a, b) => a - b)
  const med = sorted[Math.floor(sorted.length / 2)] || 0
  let split = 0
  const out = sizes.flatMap((s) => {
    if (med > 0 && s > 5 * med && s > 64) {
      const k = Math.ceil(s / Math.max(med, 16))
      split++
      return Array.from({ length: k }, () => s / k)
    }
    return [s]
  })
  return { sizes: out, split }
}

export function estimate(p: Plan, ctx: Ctx): Est {
  const hit = ctx.memo.get(p.id)
  if (hit) return hit
  const cfg = ctx.cfg
  const cores = totalCores(cfg)
  let est: Est
  const c0 = p.children[0]
  const ratio = (child: Plan) => rowsOf(p) / Math.max(1, rowsOf(child))
  const width = (child: Plan) => Math.min(1.5, Math.max(0.15, widthOf(p) / Math.max(1, widthOf(child))))
  switch (p.op) {
    case 'scan':
    case 'local': {
      const mb = p.meta.virtualMB ?? 1
      const files = p.meta.files ?? 1
      const bySize = p.op === 'local' ? 1 : Math.ceil((mb + (files > 1 ? files * 4 : 0)) / 128)
      const parts = Math.max(cores, bySize)
      est = { mb, parts, sizes: evenSizes(mb, parts) }
      break
    }
    case 'filter':
    case 'project':
    case 'limit': {
      const c = estimate(c0, ctx)
      const f = p.op === 'project' ? width(c0) : ratio(c0)
      est = { mb: c.mb * f, parts: c.parts, sizes: c.sizes.map((s) => s * f) }
      break
    }
    case 'cache':
      est = estimate(c0, ctx)
      break
    case 'coalesce': {
      const c = estimate(c0, ctx)
      const n = Math.min(c.parts, p.meta.numPartitions ?? c.parts)
      const sizes = Array.from({ length: n }, (_, i) => c.sizes.filter((_, j) => Math.floor((j * n) / c.parts) === i).reduce((a, b) => a + b, 0))
      est = { mb: c.mb, parts: n, sizes }
      break
    }
    case 'union': {
      const a = estimate(p.children[0], ctx)
      const b = estimate(p.children[1], ctx)
      est = { mb: a.mb + b.mb, parts: a.parts + b.parts, sizes: [...a.sizes, ...b.sizes] }
      break
    }
    case 'join': {
      const L = estimate(p.children[0], ctx)
      const R = estimate(p.children[1], ctx)
      const strat = joinStrategy(p, L.mb, R.mb, ctx)
      const out = L.mb * (rowsOf(p) / Math.max(1, rowsOf(p.children[0]))) * Math.min(2, widthOf(p) / Math.max(1, widthOf(p.children[0])))
      if (strat.kind === 'broadcast') est = { mb: out, parts: L.parts, sizes: L.sizes.map((s) => (s / Math.max(L.mb, 1e-9)) * out) }
      else {
        const n = cfg.shufflePartitions
        let sizes = hashSizes(p.children[0], p.meta.keyOf, L.mb, n).map((s, i) => s + hashSizes(p.children[1], p.meta.keyOfRight, R.mb, n)[i])
        if (cfg.aqe) {
          const sk = aqeSplitSkew(sizes)
          if (sk.split) ctx.notes.set(p.id, `AQE split ${sk.split} skewed partition${sk.split > 1 ? 's' : ''}`)
          sizes = aqeCoalesce(sk.sizes)
        }
        est = { mb: out, parts: sizes.length, sizes }
      }
      break
    }
    default: {
      // wide: aggregate, sort, distinct, repartition, window, setop
      const c = estimate(c0, ctx)
      let outMb = c.mb
      if (p.op === 'aggregate') {
        const r = ratio(c0)
        outMb = r < 0.2 ? Math.max(0.01, rowsOf(p) * 0.0002) : c.mb * r * width(c0)
      } else if (p.op === 'distinct' || p.op === 'setop') outMb = c.mb * ratio(c0)
      const shuffleMb = p.op === 'aggregate' ? Math.min(c.mb, outMb * c.parts) : c.mb
      const isGlobalAgg = p.op === 'aggregate' && p.detail.startsWith('Aggregate [],')
      let n = p.op === 'repartition' ? (p.meta.numPartitions ?? cfg.shufflePartitions) : isGlobalAgg ? 1 : cfg.shufflePartitions
      let sizes = p.op === 'repartition' && !p.meta.keyOf ? evenSizes(shuffleMb, n) : hashSizes(c0, p.meta.keyOf, shuffleMb, n)
      if (cfg.aqe && p.op !== 'repartition' && !isGlobalAgg) {
        const sk = aqeSplitSkew(sizes)
        if (sk.split) ctx.notes.set(p.id, `AQE split ${sk.split} skewed partition${sk.split > 1 ? 's' : ''}`)
        sizes = aqeCoalesce(sk.sizes)
        n = sizes.length
      }
      est = { mb: outMb, parts: n, sizes }
    }
  }
  ctx.memo.set(p.id, est)
  return est
}

function joinStrategy(p: Plan, leftMb: number, rightMb: number, ctx: Ctx): { kind: 'broadcast' | 'sort-merge' | 'shuffle-hash'; side: 'left' | 'right'; reason: string } {
  const j = p.meta.join!
  const t = ctx.cfg.broadcastMB
  const memoKey = -p.id
  const done = ctx.notes.get(memoKey)
  const pick = (r: { kind: 'broadcast' | 'sort-merge' | 'shuffle-hash'; side: 'left' | 'right'; reason: string }) => {
    if (!done) {
      ctx.notes.set(memoKey, r.kind)
      ctx.joins.push({ line: p.meta.line, strategy: r.kind === 'broadcast' ? 'BroadcastHashJoin' : r.kind === 'shuffle-hash' ? 'ShuffledHashJoin' : 'SortMergeJoin', reason: r.reason })
    }
    return r
  }
  if (j.how === 'cross') return pick({ kind: 'broadcast', side: 'right', reason: 'cross join: every row pairs with every row' })
  if (j.hint === 'broadcast') return pick({ kind: 'broadcast', side: 'right', reason: 'broadcast() hint' })
  if (j.hint === 'shuffle_hash') return pick({ kind: 'shuffle-hash', side: 'right', reason: 'shuffle_hash hint' })
  if (t < 0) return pick({ kind: 'sort-merge', side: 'right', reason: 'auto broadcast disabled (threshold -1)' })
  const staticRight = sourceMB(p.children[1])
  const staticLeft = sourceMB(p.children[0])
  const rightOk = j.how !== 'right' && j.how !== 'full'
  if (rightOk && staticRight <= t) return pick({ kind: 'broadcast', side: 'right', reason: `right side ~${fmtMB(staticRight)} ≤ broadcast threshold ${t} MB` })
  if (j.how === 'inner' && staticLeft <= t) return pick({ kind: 'broadcast', side: 'left', reason: `left side ~${fmtMB(staticLeft)} ≤ broadcast threshold ${t} MB` })
  if (ctx.cfg.aqe && rightOk && rightMb <= t) return pick({ kind: 'broadcast', side: 'right', reason: `AQE: runtime size of right side ${fmtMB(rightMb)} ≤ ${t} MB, switched from sort merge to broadcast` })
  void leftMb
  return pick({ kind: 'sort-merge', side: 'right', reason: `both sides bigger than the ${t} MB broadcast threshold (estimated before running: right ~${fmtMB(staticRight)})` })
}

export const fmtMB = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB` : mb >= 1 ? `${Math.round(mb)} MB` : `${Math.max(1, Math.round(mb * 1024))} KB`)

/* ---------- stage building ---------- */
interface StageDraft {
  id: number
  ops: string[]
  kind: TwinStage['kind']
  parents: number[]
  sizes: number[]
  inputMB: number
  shuffleReadMB: number
  shuffleWriteMB: number
  memFactor: number
  skipped: boolean
  note?: string
  cacheRead?: boolean
}

function buildStages(root: Plan, ctx: Ctx, materialized: Set<number>) {
  const stages: StageDraft[] = []
  let sid = 0
  // returns the stage the node's output lives in
  const visit = (p: Plan): StageDraft => {
    if (p.op === 'cache' && materialized.has(p.id)) {
      const e = estimate(p, ctx)
      const st: StageDraft = { id: sid++, ops: [`InMemoryTableScan (cached)`], kind: 'cache', parents: [], sizes: e.sizes, inputMB: e.mb, shuffleReadMB: 0, shuffleWriteMB: 0, memFactor: 0, skipped: false, cacheRead: true }
      stages.push(st)
      return st
    }
    if (p.op === 'scan' || p.op === 'local') {
      const e = estimate(p, ctx)
      const st: StageDraft = { id: sid++, ops: [p.op === 'scan' ? `Scan ${p.meta.dataset?.format} ${p.meta.dataset?.path}` : 'LocalTableScan'], kind: 'scan', parents: [], sizes: e.sizes, inputMB: e.mb, shuffleReadMB: 0, shuffleWriteMB: 0, memFactor: 0.05, skipped: false }
      stages.push(st)
      return st
    }
    if (p.op === 'join') {
      const e = estimate(p, ctx)
      const strat = ctx.notes.get(-p.id)
      const left = visit(p.children[0])
      const right = visit(p.children[1])
      if (strat === 'broadcast') {
        right.kind = right.kind === 'scan' ? 'broadcast' : right.kind
        right.ops.push('BroadcastExchange')
        left.ops.push(`BroadcastHashJoin (${p.meta.join?.how})`)
        left.parents.push(right.id)
        left.memFactor = Math.max(left.memFactor, 0.1)
        return left
      }
      const lE = estimate(p.children[0], ctx)
      const rE = estimate(p.children[1], ctx)
      left.ops.push('Exchange hashpartitioning')
      right.ops.push('Exchange hashpartitioning')
      left.shuffleWriteMB += lE.mb
      right.shuffleWriteMB += rE.mb
      const st: StageDraft = { id: sid++, ops: [strat === 'shuffle-hash' ? 'ShuffledHashJoin' : 'Sort → SortMergeJoin', `(${p.meta.join?.how})`], kind: 'shuffle', parents: [left.id, right.id], sizes: e.sizes, inputMB: 0, shuffleReadMB: lE.mb + rE.mb, shuffleWriteMB: 0, memFactor: 1, skipped: false, note: ctx.notes.get(p.id) }
      stages.push(st)
      return st
    }
    if (p.op === 'union') {
      const a = visit(p.children[0])
      const b = visit(p.children[1])
      a.ops.push('Union')
      a.parents.push(b.id)
      a.sizes = [...a.sizes, ...b.sizes]
      return a
    }
    const child = visit(p.children[0])
    if (WIDE.has(p.op)) {
      const ce = estimate(p.children[0], ctx)
      const e = estimate(p, ctx)
      const shuffleMb = e.sizes.reduce((a, b) => a + b, 0)
      child.ops.push(p.op === 'aggregate' ? 'HashAggregate (partial) → Exchange' : p.op === 'sort' ? 'Exchange rangepartitioning' : 'Exchange hashpartitioning')
      child.shuffleWriteMB += shuffleMb
      const label = { aggregate: 'HashAggregate (final)', sort: 'Sort', distinct: 'HashAggregate (distinct)', repartition: 'Repartition', window: 'Sort → Window', setop: 'Set operation' }[p.op as 'sort']
      const st: StageDraft = { id: sid++, ops: [label], kind: 'shuffle', parents: [child.id], sizes: e.sizes, inputMB: 0, shuffleReadMB: shuffleMb, shuffleWriteMB: 0, memFactor: p.op === 'aggregate' ? 0.3 : p.op === 'repartition' ? 0.05 : 1, skipped: false, note: ctx.notes.get(p.id) }
      void ce
      stages.push(st)
      return st
    }
    const e = estimate(p, ctx)
    if (p.op === 'coalesce') child.sizes = e.sizes
    child.ops.push(p.op === 'filter' ? 'Filter' : p.op === 'project' ? 'Project' : p.op === 'limit' ? 'Limit' : p.op === 'cache' ? `InMemoryRelation (${p.meta.storage})` : p.op === 'coalesce' ? `Coalesce ${e.parts}` : p.op)
    return child
  }
  visit(root)
  return stages
}

/* ---------- physical plan text (for explain()) ---------- */
export function physicalPlanText(root: Plan, cfg: ClusterConfig): string {
  const ctx: Ctx = { cfg, joins: [], memo: new Map(), notes: new Map() }
  estimate(root, ctx)
  const lines: string[] = []
  const pad = (d: number) => (d ? '   '.repeat(d - 1) + '+- ' : '')
  const walk = (p: Plan, d: number) => {
    const n = cfg.shufflePartitions
    switch (p.op) {
      case 'aggregate':
        lines.push(`${pad(d)}HashAggregate(keys=${p.detail.match(/Aggregate \[(.*?)\]/)?.[1] ?? ''}, functions=[final])`)
        lines.push(`${pad(d + 1)}Exchange hashpartitioning(${p.detail.match(/Aggregate \[(.*?)\]/)?.[1] ?? ''}, ${n})`)
        lines.push(`${pad(d + 2)}HashAggregate(keys=..., functions=[partial])`)
        p.children.forEach((c) => walk(c, d + 3))
        return
      case 'join': {
        const s = ctx.notes.get(-p.id)
        if (s === 'broadcast') {
          lines.push(`${pad(d)}BroadcastHashJoin ${p.meta.join?.keys.join(', ') || ''} ${p.meta.join?.how}, BuildRight`)
          walk(p.children[0], d + 1)
          lines.push(`${pad(d + 1)}BroadcastExchange`)
          walk(p.children[1], d + 2)
        } else {
          lines.push(`${pad(d)}${s === 'shuffle-hash' ? 'ShuffledHashJoin' : 'SortMergeJoin'} ${p.meta.join?.keys.join(', ') || ''} ${p.meta.join?.how}`)
          p.children.forEach((c) => {
            lines.push(`${pad(d + 1)}Sort`)
            lines.push(`${pad(d + 2)}Exchange hashpartitioning(${n})`)
            walk(c, d + 3)
          })
        }
        return
      }
      case 'sort':
        lines.push(`${pad(d)}${p.detail}`)
        lines.push(`${pad(d + 1)}Exchange rangepartitioning(${n})`)
        p.children.forEach((c) => walk(c, d + 2))
        return
      case 'scan':
        lines.push(`${pad(d)}FileScan ${p.meta.dataset?.format} [${p.run().fields.map((f) => f.name).join(',')}] ${p.meta.dataset?.path}`)
        return
      case 'filter':
      case 'project':
        lines.push(`${pad(d)}${p.detail}`)
        p.children.forEach((c) => walk(c, d + 1))
        return
      default:
        lines.push(`${pad(d)}${p.detail}`)
        p.children.forEach((c) => walk(c, d + 1))
    }
  }
  walk(root, cfg.aqe ? 1 : 0)
  const body = (cfg.aqe ? ['AdaptiveSparkPlan isFinalPlan=false'] : []).concat(lines)
  // whole-stage codegen marker for narrow operators
  return body.map((l) => (/(Filter|Project|HashAggregate|FileScan)/.test(l) ? l.replace(/^(\s*\+- |)/, '$1*(1) ') : l)).join('\n')
}

export function partitionsOf(p: Plan, cfg: ClusterConfig) {
  return estimate(p, { cfg, joins: [], memo: new Map(), notes: new Map() }).parts
}

/* ---------- simulate all jobs ---------- */
export function simulate(actions: ActionRecord[], base: ClusterConfig): TwinReport {
  const last = actions[actions.length - 1]
  const cfg = last?.conf ? configFromConf(base, last.conf) : base
  const jobs: TwinJob[] = []
  const warnings: TwinWarning[] = []
  const joins: TwinReport['joins'] = []
  const writes: TwinReport['writes'] = []
  const materialized = new Set<number>()
  const slots = totalCores(cfg)
  const memTask = execMemPerTaskMB(cfg)
  const storageCap = cfg.executors * (cfg.executorMemoryGB * 1024 - RESERVED_MB) * FRACTION
  let clock = 0
  let sid = 0
  const seenPlans = new Map<number, number>()

  actions.forEach((a, jobId) => {
    const cfgA = a.conf ? configFromConf(base, a.conf) : cfg
    const ctx: Ctx = { cfg: cfgA, joins, memo: new Map(), notes: new Map() }
    if (a.kind === 'inferSchema') {
      const e = estimate(a.plan, ctx)
      const dur = Math.min(e.sizes[0] ?? 0, 128) / READ_MBPS
      jobs.push({ id: jobId, action: 'inferSchema', line: a.line, start: clock, end: clock + dur, tasks: [{ stage: sid, idx: 0, mb: Math.min(e.mb, 128), dur, slot: 0, start: clock, spillMB: 0 }], stages: [{ id: sid++, jobId, name: 'Scan to infer types', ops: ['FileScan (sample for schema)'], kind: 'scan', tasks: 1, inputMB: Math.min(e.mb, 128), shuffleReadMB: 0, shuffleWriteMB: 0, spillMB: 0, start: clock, end: clock + dur, parents: [], maxTask: dur, medianTask: dur, skipped: false }] })
      clock += dur
      return
    }
    const drafts = buildStages(a.plan, ctx, materialized)
    const idMap = new Map(drafts.map((d) => [d.id, sid + d.id]))
    const tasks: TwinTask[] = []
    const finished = new Map<number, number>()
    const free = new Array(slots).fill(clock)
    const stages: TwinStage[] = []
    let failed: string | undefined

    // stages run in dependency order (drafts are created children-first)
    for (const d of drafts) {
      const ready = Math.max(clock, ...d.parents.map((p) => finished.get(p) ?? clock))
      for (let i = 0; i < free.length; i++) free[i] = Math.max(free[i], ready)
      const durs: number[] = []
      let spill = 0
      d.sizes.forEach((mb, idx) => {
        const isShuffle = d.kind === 'shuffle'
        const need = mb * d.memFactor
        const sp = Math.max(0, need - memTask)
        spill += sp
        const base = d.cacheRead ? mb / 1024 : isShuffle ? mb / SHUFFLE_MBPS : mb / READ_MBPS
        const write = d.shuffleWriteMB > 0 ? (d.shuffleWriteMB / Math.max(1, d.sizes.length)) / (SHUFFLE_MBPS * 2) : 0
        const dur = Math.max(0.01, base + write + (sp * 3) / SHUFFLE_MBPS + 0.005)
        // earliest free slot
        let slot = 0
        for (let s = 1; s < free.length; s++) if (free[s] < free[slot]) slot = s
        tasks.push({ stage: idMap.get(d.id)!, idx, mb, dur, slot, start: free[slot], spillMB: sp })
        free[slot] += dur
        durs.push(dur)
      })
      const end = durs.length ? Math.max(...tasks.filter((t) => t.stage === idMap.get(d.id)).map((t) => t.start + t.dur)) : ready
      finished.set(d.id, end)
      const sorted = [...durs].sort((x, y) => x - y)
      stages.push({
        id: idMap.get(d.id)!,
        jobId,
        name: d.ops[0],
        ops: d.ops,
        kind: d.kind,
        tasks: d.sizes.length,
        inputMB: d.inputMB,
        shuffleReadMB: d.shuffleReadMB,
        shuffleWriteMB: d.shuffleWriteMB,
        spillMB: spill,
        start: ready,
        end,
        parents: d.parents.map((p) => idMap.get(p)!),
        maxTask: sorted[sorted.length - 1] ?? 0,
        medianTask: sorted[Math.floor(sorted.length / 2)] ?? 0,
        skipped: false,
        note: d.note,
      })
      if (spill > 1) warnings.push({ level: 'warn', lesson: 25, line: a.line, text: `Stage ${idMap.get(d.id)} spilled ${fmtMB(spill)} to disk: tasks needed more than the ~${fmtMB(memTask)} of execution memory each one gets. Use more partitions, more executor memory, or fewer cores per executor.` })
      const med = sorted[Math.floor(sorted.length / 2)] ?? 0
      const max = sorted[sorted.length - 1] ?? 0
      if (d.kind === 'shuffle' && sorted.length > 3 && max > 4 * Math.max(med, 0.02) && max > 1) warnings.push({ level: 'warn', lesson: 18, line: a.line, text: `Stage ${idMap.get(d.id)} is skewed: its slowest task takes ${max.toFixed(1)} s while the median takes ${med.toFixed(2)} s. Enable AQE (spark.sql.adaptive.enabled) or salt the hot key.` })
      if (d.kind === 'shuffle' && !cfg.aqe && d.sizes.length >= 50) {
        const empty = d.sizes.filter((s) => s < 0.001).length
        const avg = d.shuffleReadMB / d.sizes.length
        if (empty > d.sizes.length * 0.3 || avg < 4) warnings.push({ level: 'tip', lesson: 18, line: a.line, text: avg < 4 ? `Stage ${idMap.get(d.id)} ran ${d.sizes.length} shuffle tasks for only ${fmtMB(d.shuffleReadMB)} of data (${empty} partitions empty). Lower spark.sql.shuffle.partitions or enable AQE to coalesce them.` : `Stage ${idMap.get(d.id)} ran ${d.sizes.length} shuffle tasks but ${empty} of them got no data: the key has few distinct values. Lower spark.sql.shuffle.partitions or enable AQE to coalesce them.` })
      }
    }

    // driver side of the action
    const out = estimate(a.plan, ctx)
    if (a.kind === 'collect' || a.kind === 'toPandas') {
      const need = out.mb
      if (need > cfgA.driverMemoryMB - RESERVED_MB) {
        failed = `java.lang.OutOfMemoryError: Java heap space (driver). collect() pulled ~${fmtMB(need)} into a ${cfgA.driverMemoryMB} MB driver.`
        warnings.push({ level: 'error', lesson: 25, line: a.line, text: `Driver out of memory: collect() returns ~${fmtMB(need)} but spark.driver.memory is ${cfgA.driverMemoryMB} MB. Write the result out, or use show()/take() to look at a few rows.` })
      } else if (need > 50) warnings.push({ level: 'warn', lesson: 25, line: a.line, text: `collect() brings ~${fmtMB(need)} to the driver. Most driver crashes come from pulling too much data to the driver.` })
    }
    if (a.write) {
      // repartition(col) before partitionBy(col) puts each value in one partition → one file per folder
      let top = a.plan
      while (['filter', 'project', 'cache', 'limit'].includes(top.op)) top = top.children[0]
      const clustered = top.op === 'repartition' && !!top.meta.keyOf
      const nonEmpty = out.sizes.filter((x) => x > 1e-6).length || 1
      const files = a.write.partitionBy.length ? (clustered ? distinctCount(a.plan, a.write.partitionBy) : nonEmpty * Math.max(1, distinctCount(a.plan, a.write.partitionBy))) : nonEmpty
      writes.push({ ...a.write, files })
      const avg = out.mb / Math.max(1, files)
      if (files >= 100 && avg < 32) warnings.push({ level: 'warn', lesson: 12, line: a.line, text: `This write creates about ${files} files averaging ${fmtMB(avg)}. Over-partitioning causes small files: coalesce() before writing.` })
      for (const c of a.write.partitionBy) {
        const dc = distinctCount(a.plan, [c])
        if (dc > 50) warnings.push({ level: 'warn', lesson: 12, line: a.line, text: `partitionBy("${c}") creates ${dc}+ folders. Partition on low cardinality columns, not on columns like order_id.` })
      }
    }
    // cache bookkeeping
    const caches: Plan[] = []
    const findCaches = (p: Plan) => {
      if (p.op === 'cache') caches.push(p)
      p.children.forEach(findCaches)
    }
    findCaches(a.plan)
    for (const c of caches) {
      if (!materialized.has(c.id)) {
        materialized.add(c.id)
        const mb = estimate(c, ctx).mb
        if (mb > storageCap) warnings.push({ level: c.meta.storage === 'MEMORY_ONLY' ? 'warn' : 'tip', lesson: 14, line: a.line, text: c.meta.storage === 'MEMORY_ONLY' ? `Cached data (~${fmtMB(mb)}) is larger than storage memory (~${fmtMB(storageCap)}). With MEMORY_ONLY the partitions that don't fit are not cached and get recomputed.` : `Cached data (~${fmtMB(mb)}) exceeds memory (~${fmtMB(storageCap)}); MEMORY_AND_DISK spills the rest to disk.` })
      }
    }
    // repeated work without cache
    const sig = a.plan.children[0]?.id ?? a.plan.id
    if (a.plan.op !== 'scan' && !caches.length) {
      const prev = seenPlans.get(sig)
      if (prev !== undefined && estimate(a.plan, ctx).mb > 50 && hasWide(a.plan)) warnings.push({ level: 'tip', lesson: 14, line: a.line, text: `This action recomputes the same DataFrame as the action on line ${prev}. If you reuse a DataFrame, cache() it after the expensive steps.` })
      seenPlans.set(sig, a.line)
    }
    const end = tasks.length ? Math.max(...tasks.map((t) => t.start + t.dur)) : clock
    jobs.push({ id: jobId, action: a.detail, line: a.line, stages, tasks, start: clock, end, failed })
    clock = end + 0.05
  })

  // scans
  const scanned = new Set<string>()
  for (const a of actions) {
    const walk = (p: Plan) => {
      if (p.op === 'scan' && p.meta.files && p.meta.files > 100 && !scanned.has(p.meta.dataset!.path)) {
        scanned.add(p.meta.dataset!.path)
        warnings.push({ level: 'tip', lesson: 13, line: p.meta.line, text: `${p.meta.dataset!.path} is ${p.meta.files} small files. Each file adds spark.sql.files.openCostInBytes (~4 MB) to planning; compact small files when you can.` })
      }
      if (p.op === 'join' && p.meta.join?.how === 'cross') warnings.push({ level: 'warn', lesson: 9, line: p.meta.line, text: 'Cross join: no join condition, very expensive. Use with caution.' })
      p.children.forEach(walk)
    }
    walk(a.plan)
  }
  // join strategy tips
  for (const j of joins) if (j.strategy === 'SortMergeJoin' && /right ~/.test(j.reason) && !cfg.aqe) warnings.push({ level: 'tip', lesson: 15, line: j.line, text: `Join on line ${j.line} uses SortMergeJoin, shuffling both tables. If one side is small after filtering, wrap it in broadcast() or enable AQE.` })

  const allStages = jobs.flatMap((j) => j.stages)
  const uniq = dedupe(warnings)
  return {
    cfg,
    jobs,
    warnings: uniq,
    joins,
    writes,
    totals: {
      time: jobs.length ? jobs[jobs.length - 1].end : 0,
      spillMB: allStages.reduce((s, x) => s + x.spillMB, 0),
      shuffleMB: allStages.reduce((s, x) => s + x.shuffleReadMB, 0),
      jobs: jobs.length,
      stages: allStages.length,
      tasks: allStages.reduce((s, x) => s + x.tasks, 0),
    },
  }
}

function hasWide(p: Plan): boolean {
  return WIDE.has(p.op) || p.op === 'join' || p.children.some(hasWide)
}
function distinctCount(p: Plan, cols: string[]) {
  const r = p.run()
  const keys = cols.map((c) => r.fields.find((f) => f.name === c)?.key ?? c)
  return new Set(r.rows.map((row) => keys.map((k) => String(row[k])).join('|'))).size
}
function dedupe(ws: TwinWarning[]) {
  const seen = new Set<string>()
  return ws.filter((w) => (seen.has(w.text) ? false : (seen.add(w.text), true)))
}
