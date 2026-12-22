import { motion } from 'framer-motion'
import { useState } from 'react'
import { DocNote, Frame, Hint, MiniTable, Seg, Slider, Stat, type DocQuote } from './kit'

/**
 * Simulators for the Python research lessons (42 native features, 43 boto3, 44 pandas, 45 Snowflake
 * loading, 46 code optimization, 47 memory management, 48 system design). Captions are
 * [lesson, verbatim text] from the lesson's research note (tests/viz-notes.test.ts); models are
 * exported and checked against the notes' verified code blocks.
 */

/* ================================================================ 42: native features */

export const NOTES_PYNATIVE = {
  inputOrder: [42, 'Runs awaitables concurrently and returns results in input order.'],
  gatherErr: [42, 'With the default return_exceptions=False, the first exception propagates to the caller, but the other awaitables are not cancelled and keep running.'],
  returnExc: [42, 'With return_exceptions=True, exceptions are returned in the result list.'],
  taskGroup: [42, 'When any task fails with an exception other than CancelledError, the remaining tasks are cancelled, and all failures are raised together as an ExceptionGroup (catch with except*).'],
  io: [42, "I/O-bound work: threads work well, because threads waiting on I/O don't hold the GIL."],
  cpu: [42, 'CPU-bound pure-Python work: threads are slower than sequential code (GIL contention plus context-switch cost). Use processes to use more than one core.'],
  pickle: [42, 'Processes have separate memory, so data passed between them must be serialized (pickled) to bytes, which costs time and fails for some objects.'],
  freeThreaded: [42, 'Starting with Python 3.13, CPython offers a separate free-threaded build with the GIL disabled, so threads can run Python code on several cores in parallel.'],
  capped: [42, 'Use capped exponential backoff and limit the number of attempts.'],
  layers: [42, 'Retry at a single layer. If 5 stacked layers each try 3 times, the bottom layer sees 3⁵ = 243 times the load.'],
  jitter: [42, "Add jitter (randomness) to backoff delays so failed clients don't all retry at the same moment."],
} as const satisfies Record<string, DocQuote>
const N = NOTES_PYNATIVE

export type GatherMode = 'gather' | 'gather(return_exceptions=True)' | 'TaskGroup'
export const GATHER_TASKS = [
  { name: 'fetch a', ms: 300 },
  { name: 'fetch bad', ms: 100, fails: true },
  { name: 'fetch slow', ms: 500 },
] as const
type TaskEnd = { name: string; state: 'done' | 'failed' | 'cancelled'; at: number }
/** What each task ends as, and when and how the caller gets control back. */
export function gatherRun(mode: GatherMode) {
  const failAt = Math.min(...GATHER_TASKS.filter((t) => 'fails' in t).map((t) => t.ms))
  const tasks: TaskEnd[] = GATHER_TASKS.map((t) => {
    if ('fails' in t) return { name: t.name, state: 'failed', at: t.ms }
    if (mode === 'TaskGroup' && t.ms > failAt) return { name: t.name, state: 'cancelled', at: failAt }
    return { name: t.name, state: 'done', at: t.ms }
  })
  const last = Math.max(...tasks.map((t) => t.at))
  const caller =
    mode === 'gather' ? { at: failAt, gets: 'RuntimeError raised' }
    : mode === 'TaskGroup' ? { at: failAt, gets: 'ExceptionGroup raised' }
    : { at: last, gets: "['a', RuntimeError('bad failed'), 'slow']" }
  return { tasks, caller }
}

export function PyGatherViz() {
  const [mode, setMode] = useState<GatherMode>('gather')
  const r = gatherRun(mode)
  const tone = { done: 'bg-good', failed: 'bg-bad', cancelled: 'bg-muted' }
  return (
    <Frame title="One task fails. What happens to the others?" hint="Three coroutines; 'bad' raises after 100 ms">
      <Seg label="Run with" value={mode} onChange={setMode} options={(['gather', 'gather(return_exceptions=True)', 'TaskGroup'] as const).map((m) => ({ value: m, label: m }))} />
      <div className="mt-5 space-y-2">
        {r.tasks.map((t) => (
          <div key={t.name} className="flex items-center gap-3">
            <span className="w-24 shrink-0 font-mono text-xs">{t.name}</span>
            <div className="relative h-6 flex-1 rounded-lg bg-canvas">
              <motion.div key={`${mode}-${t.name}`} initial={{ width: 0 }} animate={{ width: `${(t.at / 500) * 100}%` }} transition={{ duration: 0.6 }} className={`h-6 rounded-lg ${tone[t.state]} px-2 text-xs leading-6 text-white`}>{t.state}</motion.div>
            </div>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <span className="w-24 shrink-0 font-mono text-xs font-semibold">caller</span>
          <div className="relative h-6 flex-1">
            <motion.div animate={{ left: `${(r.caller.at / 500) * 100}%` }} className="absolute top-0 h-6 w-0.5 bg-ink" />
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Caller resumes at" value={`${r.caller.at} ms`} />
        <Stat label="Caller gets" value={r.caller.gets} />
      </div>
      <DocNote q={mode === 'gather' ? N.gatherErr : mode === 'TaskGroup' ? N.taskGroup : [N.returnExc, N.inputOrder]} />
    </Frame>
  )
}

export type Workload = 'I/O-bound' | 'CPU-bound'
export type Runner = 'sequential' | 'threads' | 'processes' | 'free-threaded threads'
/**
 * Illustrative wall time for 8 one-second tasks on 4 cores. Shape follows the note: I/O overlaps under
 * threads; CPU-bound threads are slower than sequential; processes use the cores (pickling adds a
 * little). The exact constants are ours, not the books'.
 */
export function wallTime(work: Workload, runner: Runner, tasks = 8, cores = 4) {
  const pickling = 0.2
  if (work === 'I/O-bound') return runner === 'sequential' ? tasks : runner === 'processes' ? tasks / cores + pickling : 1
  if (runner === 'sequential') return tasks
  if (runner === 'threads') return tasks * 1.1
  return tasks / cores + (runner === 'processes' ? pickling : 0)
}

export function PyGilViz() {
  const [work, setWork] = useState<Workload>('CPU-bound')
  const runners: Runner[] = ['sequential', 'threads', 'processes', 'free-threaded threads']
  const times = runners.map((r) => [r, wallTime(work, r)] as const)
  const max = Math.max(...times.map((t) => t[1]))
  return (
    <Frame title="Threads, processes and the GIL" hint="8 tasks of 1 s each on a 4-core machine (illustrative)">
      <Seg label="Workload" value={work} onChange={setWork} options={[{ value: 'I/O-bound', label: 'I/O-bound (S3 downloads)' }, { value: 'CPU-bound', label: 'CPU-bound (pure-Python parsing)' }]} />
      <div className="mt-5 space-y-2">
        {times.map(([r, t]) => (
          <div key={r}>
            <div className="flex justify-between text-sm"><span>{r}</span><b className="tabular-nums">{t.toFixed(1)} s</b></div>
            <div className="mt-1 h-3 rounded-full bg-canvas">
              <motion.div className={`h-3 rounded-full ${t > 8 ? 'bg-bad' : t <= 2.2 ? 'bg-good' : 'bg-p1'}`} animate={{ width: `${(t / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <Hint>The bar lengths are a model of the books' claims, not a benchmark.</Hint>
      <DocNote q={work === 'I/O-bound' ? [N.io, N.pickle] : [N.cpu, N.freeThreaded]} />
    </Frame>
  )
}

/** Mulberry32: a small seeded PRNG so the jitter picture is stable. */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** Capped exponential backoff, optionally with full jitter (the note's backoff_delays). */
export function backoffDelays(attempts: number, base: number, cap: number, jitter: boolean, rng = seeded(42)) {
  return Array.from({ length: attempts }, (_, n) => {
    const ceil = Math.min(cap, base * 2 ** n)
    return jitter ? rng() * ceil : ceil
  })
}
export const retryLoad = (attempts: number, layers: number) => attempts ** layers

export function PyBackoffViz() {
  const [jitter, setJitter] = useState(true)
  const [layers, setLayers] = useState(1)
  const clients = Array.from({ length: 6 }, (_, c) => {
    let t = 0
    return backoffDelays(4, 1, 8, jitter, seeded(c + 1)).map((d) => (t += d))
  })
  const end = 16
  return (
    <Frame title="Backoff, jitter and stacked retries" hint="6 clients fail at t = 0; base 1 s, cap 8 s, 4 attempts">
      <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setJitter((j) => !j)} aria-pressed={jitter}>Jitter: {jitter ? 'full' : 'none'}</button>
      <div className="mt-4 space-y-1.5">
        {clients.map((retries, c) => (
          <div key={c} className="relative h-5 rounded-md bg-canvas">
            {retries.map((t, i) => (
              <motion.span key={`${jitter}-${i}`} initial={{ scale: 0 }} animate={{ scale: 1, left: `${(Math.min(t, end) / end) * 100}%` }} className="absolute top-0.5 h-4 w-1.5 rounded bg-p1" />
            ))}
          </div>
        ))}
        <div className="flex justify-between font-mono text-xs text-muted"><span>0 s</span><span>{end} s</span></div>
      </div>
      <Slider label="Layers that each retry 3 times" value={layers} min={1} max={5} onChange={setLayers} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Calls the bottom layer sees" value={`${retryLoad(3, layers)}×`} tone={layers > 1 ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Retry waves" value={jitter ? 'spread out' : 'all at once'} />
      </div>
      <DocNote q={layers > 1 ? N.layers : jitter ? [N.capped, N.jitter] : N.jitter} />
    </Frame>
  )
}


/* ================================================================ 43: boto3 */

export const NOTES_BOTO3 = {
  pages: [43, 'List APIs return results in pages (for example, S3 ListObjectsV2 returns at most 1,000 keys per call).'],
  paginator: [43, 'client.get_paginator(op).paginate(**params) returns an iterable of pages and handles the continuation tokens for you.'],
  config: [43, 'PaginationConfig accepts MaxItems (cap on total items), PageSize (a hint; services may return more or fewer) and StartingToken (resume a previous run).'],
  parts: [43, 'Up to 10,000 parts, numbered 1–10,000.'],
  partSize: [43, 'Each part is 5 MiB to 5 GiB, except the last, which can be any size.'],
  defaults: [43, 'Defaults are an 8 MiB threshold, 8 MiB parts and 10 threads (verified).'],
  incomplete: [43, 'Incomplete multipart uploads keep their parts, and you pay storage for them, until aborted. Add a lifecycle rule with AbortIncompleteMultipartUpload.'],
  visibility: [43, "A received message stays in the queue and is only hidden for the visibility timeout (30 s by default). If the consumer doesn't delete it in time, it becomes visible again and is redelivered."],
  idempotent: [43, 'Standard queues are at-least-once, so consumers must be idempotent.'],
  dlq: [43, 'A dead-letter queue gets a message after maxReceiveCount failed receives (redrive policy).'],
} as const satisfies Record<string, DocQuote>
const B = NOTES_BOTO3

/** API calls a paginator makes; the service caps a page at 1,000 keys whatever PageSize asks for. */
export function paginate(total: number, pageSize: number, maxItems: number | null) {
  const per = Math.min(pageSize, 1000)
  const want = maxItems === null ? total : Math.min(maxItems, total)
  const calls: number[] = []
  for (let got = 0; got < want; ) {
    const n = Math.min(per, total - got, want - got)
    calls.push(n)
    got += n
  }
  return { calls, items: want, nextToken: want < total }
}

export function B3PaginateViz() {
  const [total, setTotal] = useState(2500)
  const [pageSize, setPageSize] = useState(1000)
  const [cap, setCap] = useState(false)
  const r = paginate(total, pageSize, cap ? 1200 : null)
  return (
    <Frame title="Paginating ListObjectsV2" hint="Each block is one API call">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Keys under the prefix" value={total} min={500} max={5000} step={500} onChange={setTotal} format={(v) => v.toLocaleString()} />
        <Slider label="PageSize" value={pageSize} min={250} max={2000} step={250} onChange={setPageSize} format={(v) => (v > 1000 ? `${v} (capped at 1,000)` : String(v))} />
      </div>
      <button className="btn btn-ghost mt-3 !py-1.5 text-sm" onClick={() => setCap((c) => !c)} aria-pressed={cap}>MaxItems: {cap ? '1,200' : 'not set'}</button>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {r.calls.map((n, i) => (
          <motion.div key={`${total}-${pageSize}-${cap}-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-lg bg-p1 px-2 py-1 text-xs text-white">
            call {i + 1}: {n}
          </motion.div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="API calls" value={String(r.calls.length)} />
        <Stat label="Keys returned" value={r.items.toLocaleString()} />
        <Stat label="NextToken to resume" value={r.nextToken ? 'yes' : 'no'} />
      </div>
      <DocNote q={cap ? B.config : pageSize > 1000 ? [B.pages, B.config] : [B.pages, B.paginator]} />
    </Frame>
  )
}

const MIB = 1
export const GIB = 1024 * MIB
/** Parts for an upload and which S3 limits it breaks. Sizes in MiB. */
export function multipartPlan(objectMib: number, partMib: number) {
  const parts = Math.ceil(objectMib / partMib)
  const problems: string[] = []
  if (parts > 10_000) problems.push('more than 10,000 parts')
  if (partMib < 5 && parts > 1) problems.push('parts under 5 MiB')
  if (partMib > 5 * GIB) problems.push('parts over 5 GiB')
  return { parts, last: objectMib - (parts - 1) * partMib, problems }
}
const OBJECT_STEPS = [64, 1 * GIB, 100 * GIB, 1024 * GIB]
const PART_STEPS = [4, 8, 16, 64, 128]

export function B3MultipartViz() {
  const [oi, setOi] = useState(2)
  const [pi, setPi] = useState(1)
  const [aborted, setAborted] = useState(true)
  const obj = OBJECT_STEPS[oi]
  const part = PART_STEPS[pi]
  const r = multipartPlan(obj, part)
  const fmt = (m: number) => (m >= GIB ? `${(m / GIB).toLocaleString()} GiB` : `${m} MiB`)
  const shown = Math.min(r.parts, 60)
  return (
    <Frame title="Planning a multipart upload" hint="boto3 starts multipart above 8 MiB by default">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Object size" value={oi} min={0} max={OBJECT_STEPS.length - 1} onChange={setOi} format={(v) => fmt(OBJECT_STEPS[v])} />
        <Slider label="multipart_chunksize" value={pi} min={0} max={PART_STEPS.length - 1} onChange={setPi} format={(v) => `${PART_STEPS[v]} MiB`} />
      </div>
      <div className="mt-4 flex flex-wrap gap-0.5">
        {Array.from({ length: shown }, (_, i) => <motion.span key={`${oi}-${pi}-${i}`} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.01 }} className={`h-3 w-3 rounded-sm ${r.problems.length ? 'bg-bad' : 'bg-p1'}`} />)}
        {r.parts > shown && <span className="ml-1 text-xs text-muted">+ {(r.parts - shown).toLocaleString()} more</span>}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Parts" value={r.parts.toLocaleString()} tone={r.parts > 10_000 ? 'var(--color-bad)' : undefined} />
        <Stat label="Last part" value={fmt(r.last)} />
        <Stat label="Valid?" value={r.problems.length ? r.problems.join(', ') : 'yes'} tone={r.problems.length ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <button className="btn btn-ghost mt-3 !py-1.5 text-sm" onClick={() => setAborted((a) => !a)} aria-pressed={!aborted}>
        Upload crashed half-way, {aborted ? 'then was aborted' : 'never aborted'}
      </button>
      {!aborted && <Hint>The uploaded parts stay in the bucket and are billed.</Hint>}
      <DocNote q={!aborted ? B.incomplete : r.problems.length ? [B.parts, B.partSize] : part === 8 ? B.defaults : B.parts} />
    </Frame>
  )
}

/** One message; each receive takes `work` seconds and fails `failures` times. Returns the receive log. */
export function sqsDeliveries(work: number, visibility: number, failures: number, maxReceiveCount: number) {
  const log: { at: number; receive: number; outcome: 'deleted' | 'failed' | 'timed out' | 'to DLQ' }[] = []
  let t = 0
  for (let receive = 1; ; receive++) {
    if (receive > maxReceiveCount) {
      log.push({ at: t, receive, outcome: 'to DLQ' })
      break
    }
    if (receive <= failures) {
      log.push({ at: t, receive, outcome: 'failed' })
      t += visibility
    } else if (work > visibility) {
      log.push({ at: t, receive, outcome: 'timed out' })
      t += visibility
    } else {
      log.push({ at: t, receive, outcome: 'deleted' })
      break
    }
  }
  return log
}

export function B3SqsViz() {
  const [work, setWork] = useState(20)
  const [failures, setFailures] = useState(0)
  const log = sqsDeliveries(work, 30, failures, 3)
  const tone = { deleted: 'bg-good', failed: 'bg-bad', 'timed out': 'bg-p3', 'to DLQ': 'bg-ink' }
  const redelivered = log.length > 1
  const end = log.at(-1)!
  return (
    <Frame title="One SQS message, step by step" hint="Visibility timeout 30 s (default), maxReceiveCount 3">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Seconds the consumer needs" value={work} min={5} max={60} step={5} onChange={setWork} />
        <Slider label="Times the consumer crashes first" value={failures} min={0} max={4} onChange={setFailures} />
      </div>
      <ol className="mt-4 space-y-1.5">
        {log.map((e, i) => (
          <motion.li key={`${work}-${failures}-${i}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className={`flex justify-between rounded-lg px-3 py-1.5 text-xs text-white ${tone[e.outcome]}`}>
            <span>t = {e.at} s · {e.outcome === 'to DLQ' ? 'moved' : `receive ${e.receive}`}</span>
            <span>{e.outcome}</span>
          </motion.li>
        ))}
      </ol>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Times processed" value={String(log.filter((e) => e.outcome !== 'to DLQ').length)} tone={redelivered ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Ends" value={end.outcome === 'to DLQ' ? 'in the DLQ' : 'deleted'} />
      </div>
      <DocNote q={end.outcome === 'to DLQ' ? B.dlq : work > 30 ? [B.visibility, B.idempotent] : redelivered ? B.idempotent : B.visibility} />
    </Frame>
  )
}

/* ================================================================ 44: pandas */

export const NOTES_PANDAS = {
  aggTransform: [44, 'groupby(...).agg(...) reduces each group to one row. transform(...) returns a result the same shape as the input, aligned to the original rows'],
  sorted: [44, 'Both sides must be sorted by the key.'],
  direction: [44, 'direction can be backward (last row with key ≤ the left key, the default), forward or nearest.'],
  tolerance: [44, 'by= matches exact keys first, tolerance= caps the distance, and allow_exact_matches controls whether equal keys count.'],
  classic: [44, "Classic use: attach the latest exchange rate, price or dimension version that was valid at each event's time."],
  tzBug: [44, 'The most common timestamp bug is timezones. A source sends midnight UTC, someone converts it to US Eastern local time, then truncates to a date, and the row moves to the previous day, which skews weekly, monthly and yearly buckets.'],
  utc: [44, 'Store and compute in UTC, and convert only for display.'],
  convert: [44, 'tz_convert changes the zone of aware times (the same instant).'],
} as const satisfies Record<string, DocQuote>
const P = NOTES_PANDAS

export const AGG_ROWS: [string, number][] = [['eu', 30], ['eu', 70], ['us', 10], ['us', 30], ['us', 60]]
export function groupAgg(rows: [string, number][]) {
  const m = new Map<string, number>()
  rows.forEach(([g, v]) => m.set(g, (m.get(g) ?? 0) + v))
  return [...m.entries()]
}
export const groupTransform = (rows: [string, number][]) => {
  const totals = new Map(groupAgg(rows))
  return rows.map(([g, v]) => [g, v, totals.get(g)!] as const)
}

export function PdAggViz() {
  const [mode, setMode] = useState<'agg' | 'transform'>('agg')
  const out = mode === 'agg' ? groupAgg(AGG_ROWS).map(([g, t]) => [g, t]) : groupTransform(AGG_ROWS).map(([g, v, t]) => [g, v, t, `${Math.round((v / t) * 100)}%`])
  return (
    <Frame title="agg or transform?" hint={`df.groupby("region").amt.${mode}("sum")`}>
      <Seg label="Method" value={mode} onChange={setMode} options={[{ value: 'agg', label: '.agg("sum")' }, { value: 'transform', label: '.transform("sum")' }]} />
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">df ({AGG_ROWS.length} rows)</div>
          <MiniTable columns={['region', 'amt']} rows={AGG_ROWS} />
        </div>
        <motion.div key={mode} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">result ({out.length} rows)</div>
          <MiniTable columns={mode === 'agg' ? ['region', 'sum'] : ['region', 'amt', 'group sum', 'amt / sum']} rows={out} />
        </motion.div>
      </div>
      <DocNote q={P.aggTransform} />
    </Frame>
  )
}

export type AsofDirection = 'backward' | 'forward' | 'nearest'
export const ASOF_TRADES = [5, 30, 70] // minutes after 10:00
export const ASOF_RATES: [number, number][] = [[0, 1.10], [20, 1.12], [60, 1.15]]
/** merge_asof for one left key: the matching right row, or null. Right side must be sorted. */
export function asofMatch(t: number, rates: [number, number][], direction: AsofDirection, tolerance: number | null, allowExact = true) {
  const ok = (r: number) => (allowExact ? true : r !== t)
  const back = [...rates].reverse().find(([r]) => r <= t && ok(r))
  const fwd = rates.find(([r]) => r >= t && ok(r))
  let pick = direction === 'backward' ? back : direction === 'forward' ? fwd : !back ? fwd : !fwd ? back : t - back[0] <= fwd[0] - t ? back : fwd
  if (pick && tolerance !== null && Math.abs(pick[0] - t) > tolerance) pick = undefined
  return pick ?? null
}
const hhmm = (m: number) => `${10 + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`

export function PdAsofViz() {
  const [direction, setDirection] = useState<AsofDirection>('backward')
  const [tol, setTol] = useState(false)
  return (
    <Frame title="merge_asof: the nearest key, not an equal one" hint="Trades (top) and EUR rates (bottom), both sorted by ts">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="direction" value={direction} onChange={setDirection} options={(['backward', 'forward', 'nearest'] as const).map((d) => ({ value: d, label: d }))} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setTol((t) => !t)} aria-pressed={tol}>tolerance: {tol ? '10 min' : 'none'}</button>
      </div>
      <svg viewBox="0 0 400 120" className="mt-4 w-full" role="img" aria-label="Trades matched to rates">
        <line x1="10" x2="390" y1="30" y2="30" stroke="currentColor" opacity=".2" />
        <line x1="10" x2="390" y1="90" y2="90" stroke="currentColor" opacity=".2" />
        {ASOF_RATES.map(([r, v]) => (
          <g key={r}>
            <circle cx={10 + r * 4.5} cy={90} r={6} className="fill-p2" />
            <text x={10 + r * 4.5} y={112} fontSize="10" textAnchor="middle">{hhmm(r)} · {v.toFixed(2)}</text>
          </g>
        ))}
        {ASOF_TRADES.map((t) => {
          const m = asofMatch(t, ASOF_RATES, direction, tol ? 10 : null)
          return (
            <g key={t}>
              {m && <motion.line initial={{ pathLength: 0 }} animate={{ pathLength: 1, x2: 10 + m[0] * 4.5 }} x1={10 + t * 4.5} y1={30} y2={90} stroke="currentColor" strokeWidth={1.5} />}
              <circle cx={10 + t * 4.5} cy={30} r={6} className={m ? 'fill-p1' : 'fill-bad'} />
              <text x={10 + t * 4.5} y={16} fontSize="10" textAnchor="middle">{hhmm(t)} → {m ? m[1].toFixed(2) : 'NaN'}</text>
            </g>
          )
        })}
      </svg>
      <DocNote q={tol ? P.tolerance : direction === 'backward' ? [P.classic, P.sorted] : P.direction} />
    </Frame>
  )
}

/** Calendar date of a UTC timestamp seen in a fixed-offset zone (hours). */
export function localDate(isoUtc: string, offsetHours: number) {
  const d = new Date(Date.parse(isoUtc) + offsetHours * 3600_000)
  return d.toISOString().slice(0, 10)
}

export function PdTzViz() {
  const [hour, setHour] = useState(0)
  const [zone, setZone] = useState<'UTC' | 'US/Eastern'>('US/Eastern')
  const iso = `2026-01-01T${String(hour).padStart(2, '0')}:00:00Z`
  const day = localDate(iso, zone === 'UTC' ? 0 : -5)
  const moved = day !== '2026-01-01'
  return (
    <Frame title="Which day does this order belong to?" hint="US Eastern is UTC−5 in January">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Order time (UTC), 1 Jan 2026" value={hour} min={0} max={23} onChange={setHour} format={(v) => `${String(v).padStart(2, '0')}:00`} />
        <Seg label="Truncate to a date in" value={zone} onChange={setZone} options={[{ value: 'UTC', label: 'UTC' }, { value: 'US/Eastern', label: 'US/Eastern' }]} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Instant" value={iso.replace('T', ' ').replace(':00Z', ' UTC')} />
        <Stat label="Bucketed on" value={day} tone={moved ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      {moved && <Hint>Midnight on New Year&apos;s Day moved into last year&apos;s bucket.</Hint>}
      <DocNote q={moved ? P.tzBug : zone === 'UTC' ? P.utc : P.convert} />
    </Frame>
  )
}

/* ================================================================ 45: Snowflake loading */

export const NOTES_SFLOAD = {
  metadata: [45, 'For each table, Snowflake records which files it has loaded: name, size, ETag, row count, load time and errors.'],
  rerun: [45, 'Running COPY again, even at the same moment, skips files already loaded, and retries files that failed.'],
  expiry: [45, 'This metadata is kept for 64 days. Older or uncertain files are skipped to avoid duplicates. FORCE=TRUE reloads everything; LOAD_UNCERTAIN_FILES=TRUE attempts files whose metadata has expired.'],
  doubles: [45, 'X-Small uses 1 credit per hour on Gen1 warehouses, and each size up doubles the credits per hour.'],
  billing: [45, 'Billing is per second, with a 60-second minimum each time a warehouse starts.'],
  sameCost: [45, 'a 4x bigger warehouse that finishes 4x faster costs the same credits'],
} as const satisfies Record<string, DocQuote>
const S = NOTES_SFLOAD

export type StagedFile = { name: string; ageDays: number; status: 'LOADED' | 'LOAD FAILED' | 'new' }
export const STAGED: StagedFile[] = [
  { name: 'orders_01.parquet', ageDays: 3, status: 'LOADED' },
  { name: 'orders_02.parquet', ageDays: 2, status: 'LOAD FAILED' },
  { name: 'orders_03.parquet', ageDays: 0, status: 'new' },
  { name: 'orders_old.parquet', ageDays: 70, status: 'LOADED' },
]
/** What a COPY run does with each staged file, per the load-metadata rules. */
export function copyDecision(f: StagedFile, opts: { force?: boolean; loadUncertain?: boolean } = {}) {
  if (opts.force) return 'load'
  if (f.ageDays > 64) return opts.loadUncertain ? 'load' : 'skip (uncertain)'
  if (f.status === 'LOADED') return 'skip (already loaded)'
  return 'load'
}

export function SflCopyViz() {
  const [force, setForce] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const rows = STAGED.map((f) => [f.name, `${f.ageDays} d`, f.status, copyDecision(f, { force, loadUncertain: uncertain })])
  const dupes = STAGED.filter((f) => f.status === 'LOADED' && copyDecision(f, { force, loadUncertain: uncertain }) === 'load').length
  return (
    <Frame title="Run COPY INTO again" hint="The table's load metadata, file by file">
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setForce((f) => !f)} aria-pressed={force}>FORCE = {force ? 'TRUE' : 'FALSE'}</button>
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setUncertain((u) => !u)} aria-pressed={uncertain}>LOAD_UNCERTAIN_FILES = {uncertain ? 'TRUE' : 'FALSE'}</button>
      </div>
      <div className="mt-4"><MiniTable columns={['file', 'age', 'metadata', 'this COPY']} rows={rows} /></div>
      <div className="mt-3"><Stat label="Files loaded twice" value={String(dupes)} tone={dupes ? 'var(--color-bad)' : 'var(--color-good)'} /></div>
      <DocNote q={force || uncertain ? S.expiry : [S.metadata, S.rerun]} />
    </Frame>
  )
}

export const WH_SIZES = ['X-Small', 'Small', 'Medium', 'Large', 'X-Large', '2X-Large']
export const creditsPerHour = (size: string) => 2 ** WH_SIZES.indexOf(size)
export const billedCredits = (size: string, seconds: number) => (creditsPerHour(size) * Math.max(seconds, 60)) / 3600

export function SflCreditsViz() {
  const [size, setSize] = useState(1)
  const [secs, setSecs] = useState(1200)
  const [scale, setScale] = useState(false)
  const name = WH_SIZES[size]
  const big = WH_SIZES[Math.min(size + 2, WH_SIZES.length - 1)]
  const factor = creditsPerHour(big) / creditsPerHour(name)
  const runs: [string, number][] = scale ? [[name, secs], [big, secs / factor]] : [[name, secs]]
  return (
    <Frame title="What a query costs in credits" hint="Gen1 warehouses">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Warehouse size" value={size} min={0} max={WH_SIZES.length - 3} onChange={setSize} format={(v) => `${WH_SIZES[v]} (${creditsPerHour(WH_SIZES[v])} credit/h)`} />
        <Slider label="Run time (seconds)" value={secs} min={10} max={3600} step={10} onChange={setSecs} />
      </div>
      <button className="btn btn-ghost mt-3 !py-1.5 text-sm" onClick={() => setScale((s) => !s)} aria-pressed={scale}>Compare with {big}, finishing {factor}× faster</button>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {runs.map(([s, t]) => (
          <motion.div key={s} layout className="rounded-2xl bg-canvas p-3">
            <div className="text-sm font-semibold">{s} for {Math.round(t)} s{t < 60 ? ' (billed as 60 s)' : ''}</div>
            <div className="mt-1 font-mono text-lg">{billedCredits(s, t).toFixed(4)} credits</div>
          </motion.div>
        ))}
      </div>
      <DocNote q={secs < 60 || (scale && secs / factor < 60) ? S.billing : scale ? S.sameCost : S.doubles} />
    </Frame>
  )
}

/* ================================================================ 46: code optimization */

export const NOTES_OPT = {
  unique: [46, "The book's DE-relevant example: finding unique names with a list is O(n²), with a set it's O(n)."],
  hashAlike: [46, 'Every O(1) becomes O(n) if all keys hash alike'],
  trailing: [46, 'Shapes are compared from the trailing dimension backwards.'],
  compatible: [46, "Two dimensions are compatible if they're equal or one of them is 1. Otherwise NumPy raises ValueError: operands could not be broadcast together."],
  noCopies: [46, 'Broadcasting loops in C "without making needless copies of data".'],
  backpressure: [46, 'Backpressure stops a fast producer from swamping a slow consumer.'],
  bounded: [46, "Across threads or async tasks, a bounded queue.Queue(maxsize) / asyncio.Queue(maxsize) blocks the producer when it's full, and a semaphore limits work in flight."],
} as const satisfies Record<string, DocQuote>
const O = NOTES_OPT

/** Comparisons to find unique items among n distinct names: list membership scans, set membership hashes. */
export const uniqueCost = (n: number, structure: 'list' | 'set') => (structure === 'list' ? (n * (n - 1)) / 2 : n)

export function OptComplexityViz() {
  const steps = [10, 100, 1_000, 10_000, 100_000]
  const [i, setI] = useState(2)
  const n = steps[i]
  const list = uniqueCost(n, 'list')
  const set = uniqueCost(n, 'set')
  return (
    <Frame title="Unique names: list or set?" hint="All names distinct (worst case for the list)">
      <Slider label="Names" value={i} min={0} max={steps.length - 1} onChange={setI} format={(v) => steps[v].toLocaleString()} />
      <div className="mt-4 space-y-3">
        {([['list: if n not in unique', list], ['set: if n not in seen', set]] as const).map(([label, ops]) => (
          <div key={label}>
            <div className="flex justify-between text-sm"><span className="font-mono">{label}</span><b className="tabular-nums">{ops.toLocaleString()} steps</b></div>
            <div className="mt-1 h-3 rounded-full bg-canvas">
              <motion.div className={`h-3 rounded-full ${ops === list && list > set ? 'bg-bad' : 'bg-good'}`} animate={{ width: `${Math.max(0.5, (Math.log10(ops + 1) / Math.log10(list + 1)) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4"><Stat label="The list does" value={`${Math.round(list / set).toLocaleString()}× more work`} /></div>
      <Hint>Bars use a log scale; step counts are the textbook O(n²) and O(n) counts.</Hint>
      <DocNote q={n >= 10_000 ? [O.unique, O.hashAlike] : O.unique} />
    </Frame>
  )
}

/** NumPy's broadcasting rule: compare trailing dimensions; equal or 1 is compatible. */
export function broadcastShape(a: number[], b: number[]): number[] | null {
  const out: number[] = []
  for (let i = 1; i <= Math.max(a.length, b.length); i++) {
    const x = a[a.length - i] ?? 1
    const y = b[b.length - i] ?? 1
    if (x !== y && x !== 1 && y !== 1) return null
    out.unshift(Math.max(x, y))
  }
  return out
}
const SHAPES: Record<string, number[]> = { '(3, 4)': [3, 4], '(4,)': [4], '(3,)': [3], '(3, 1)': [3, 1], '(1, 4)': [1, 4], '(2, 3, 4)': [2, 3, 4] }

export function OptBroadcastViz() {
  const [a, setA] = useState('(3, 4)')
  const [b, setB] = useState('(4,)')
  const A = SHAPES[a], Bs = SHAPES[b]
  const out = broadcastShape(A, Bs)
  const len = Math.max(A.length, Bs.length)
  const pad = (s: number[]) => [...Array(len - s.length).fill(null), ...s]
  return (
    <Frame title="Will these broadcast?" hint="Line the shapes up on the right">
      <div className="grid gap-4 sm:grid-cols-2">
        <Seg label="A" value={a} onChange={setA} options={Object.keys(SHAPES).map((s) => ({ value: s, label: s }))} />
        <Seg label="B" value={b} onChange={setB} options={Object.keys(SHAPES).map((s) => ({ value: s, label: s }))} />
      </div>
      <div className="mt-4 inline-grid gap-1 font-mono text-sm" style={{ gridTemplateColumns: `6rem repeat(${len}, 3rem)` }}>
        {([['A', pad(A)], ['B', pad(Bs)]] as const).map(([name, dims]) => (
          <div key={name} className="contents">
            <span>{name}</span>
            {dims.map((d, i) => <span key={i} className="rounded bg-canvas text-center">{d ?? '·'}</span>)}
          </div>
        ))}
        <span>result</span>
        {pad(A).map((_, i) => {
          const x = pad(A)[i] ?? 1, y = pad(Bs)[i] ?? 1
          const ok = x === y || x === 1 || y === 1
          return <motion.span key={`${a}-${b}-${i}`} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className={`rounded text-center text-white ${ok ? 'bg-good' : 'bg-bad'}`}>{ok ? Math.max(x, y) : '✕'}</motion.span>
        })}
      </div>
      <div className="mt-4"><Stat label="A + B" value={out ? `shape (${out.join(', ')}${out.length === 1 ? ',' : ''})` : 'ValueError'} tone={out ? 'var(--color-good)' : 'var(--color-bad)'} /></div>
      <DocNote q={out ? [O.trailing, O.noCopies] : O.compatible} />
    </Frame>
  )
}

/** Producer makes `rate` items per tick, consumer takes 1; with maxsize the producer blocks when full. */
export function queueRun(ticks: number, rate: number, maxsize: number | null) {
  let q = 0, blocked = 0
  const sizes: number[] = []
  for (let t = 0; t < ticks; t++) {
    for (let k = 0; k < rate; k++) {
      if (maxsize !== null && q >= maxsize) { blocked++; break }
      q++
    }
    if (q > 0) q--
    sizes.push(q)
  }
  return { sizes, peak: Math.max(...sizes), blocked }
}

export function OptBackpressureViz() {
  const [bounded, setBounded] = useState(false)
  const [rate, setRate] = useState(3)
  const r = queueRun(20, rate, bounded ? 5 : null)
  const top = Math.max(r.peak, 5)
  return (
    <Frame title="A fast producer, a slow consumer" hint="Consumer handles 1 item per tick; 20 ticks">
      <div className="flex flex-wrap items-center gap-3">
        <Slider label="Producer items per tick" value={rate} min={1} max={5} onChange={setRate} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setBounded((b) => !b)} aria-pressed={bounded}>queue.Queue(maxsize={bounded ? '5' : '0, unbounded'})</button>
      </div>
      <div className="mt-4 flex h-28 items-end gap-1">
        {r.sizes.map((s, i) => (
          <motion.div key={i} className={`flex-1 rounded-t ${bounded ? 'bg-p1' : s > 5 ? 'bg-bad' : 'bg-p1'}`} animate={{ height: `${(s / top) * 100}%` }} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Items held in memory (peak)" value={String(r.peak)} tone={r.peak > 5 ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Times the producer waited" value={String(r.blocked)} />
      </div>
      <DocNote q={bounded ? O.bounded : O.backpressure} />
    </Frame>
  )
}

/* ================================================================ 47: memory management */

export const NOTES_MEM = {
  refcount: [47, 'In CPython, every object counts the references to it. When the count reaches zero, the object is destroyed immediately'],
  del: [47, 'del removes a name, not the object.'],
  cycle: [47, 'Groups of objects that only reference each other never reach zero. The cycle collector, added in CPython 2.0, finds and frees them.'],
  collect: [47, 'gc.collect() returns the number of objects it found unreachable, collected plus uncollectable.'],
  catMemory: [47, "A categorical's memory is proportional to the number and size of the categories plus the length of the data, which is stored as small integer codes. An object column is proportional to object size × length."],
  catLose: [47, 'So categoricals win for low-cardinality columns and can lose when almost every value is unique.'],
  oom: [47, 'In Kubernetes the killed container shows OOMKilled, exit code 137, and is restarted per its restart policy.'],
  workers: [47, 'Workers = min(CPU you can use, memory limit ÷ per-worker peak), keeping headroom for the parent process and buffers.'],
  perWorker: [47, 'Memory per worker ≈ interpreter baseline + peak working set. That\'s about 3–5× the data for eager pandas (5.6, 6.4).'],
} as const satisfies Record<string, DocQuote>
const M = NOTES_MEM

export const GC_STEPS = ['a = A(); b = B(); a.other = b', 'del a', 'del b', 'gc.collect()'] as const
/** Reference counts of A and B after `step` steps; with `cycle`, b.other = a as well. null = freed. */
export function refcounts(step: number, cycle: boolean) {
  let names = { a: true, b: true }
  let freed = { A: false, B: false }
  let collected = 0
  for (let s = 1; s < Math.min(step, GC_STEPS.length); s++) {
    if (GC_STEPS[s] === 'del a') names = { ...names, a: false }
    if (GC_STEPS[s] === 'del b') names = { ...names, b: false }
    if (GC_STEPS[s] === 'gc.collect()' && !names.a && !names.b && !freed.A) { freed = { A: true, B: true }; collected = 2 }
    // reference counting frees what reaches zero immediately
    const refA = (names.a ? 1 : 0) + (cycle && !freed.B ? 1 : 0)
    if (refA === 0) freed = { ...freed, A: true }
    const refB = (names.b ? 1 : 0) + (!freed.A ? 1 : 0)
    if (refB === 0) freed = { ...freed, B: true }
  }
  const A = freed.A ? null : (names.a ? 1 : 0) + (cycle && !freed.B ? 1 : 0)
  const B = freed.B ? null : (names.b ? 1 : 0) + (freed.A ? 0 : 1)
  return { A, B, collected }
}

export function MemGcViz() {
  const [cycle, setCycle] = useState(true)
  const [step, setStep] = useState(3)
  const r = refcounts(step, cycle)
  return (
    <Frame title="When is an object freed?" hint={cycle ? 'b.other = a closes a cycle' : 'a.other = b only'}>
      <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setCycle((c) => !c)} aria-pressed={cycle}>Cycle: {cycle ? 'b.other = a' : 'none'}</button>
      <Slider label="Run up to" value={step} min={1} max={GC_STEPS.length} onChange={setStep} format={(v) => GC_STEPS[v - 1]} />
      <ol className="mt-2 flex flex-wrap gap-1.5 font-mono text-xs">
        {GC_STEPS.map((s, i) => <li key={s} className={`rounded px-2 py-1 ${i < step ? 'bg-ink text-white' : 'bg-canvas text-muted'}`}>{s}</li>)}
      </ol>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {(['A', 'B'] as const).map((o) => (
          <motion.div key={o} layout animate={{ opacity: r[o] === null ? 0.35 : 1 }} className={`rounded-2xl p-4 text-center ${r[o] === null ? 'bg-canvas' : r[o] === 0 ? 'bg-bad/10' : 'bg-p1/10'}`}>
            <div className="text-lg font-semibold">{o}</div>
            <div className="text-sm">{r[o] === null ? 'freed' : `refcount ${r[o]}`}</div>
          </motion.div>
        ))}
      </div>
      {step === GC_STEPS.length && <div className="mt-3"><Stat label="gc.collect() returned" value={String(r.collected)} /></div>}
      <DocNote q={step === GC_STEPS.length ? (cycle ? [M.cycle, M.collect] : M.collect) : cycle && step >= 3 ? M.cycle : step === 2 ? M.del : M.refcount} />
    </Frame>
  )
}

/**
 * Illustrative bytes for a 100k-row string column: plain strings cost about bytes-per-value × rows;
 * a categorical costs its categories plus a small integer code per row. Constants are ours.
 */
export function columnBytes(rows: number, distinct: number, bytesPerValue = 30) {
  const code = distinct <= 127 ? 1 : distinct <= 32767 ? 2 : 4
  return { strings: rows * bytesPerValue, category: distinct * bytesPerValue + rows * code + distinct * 8 }
}

export function MemCategoryViz() {
  const steps = [3, 100, 1_000, 10_000, 50_000, 100_000]
  const [i, setI] = useState(0)
  const r = columnBytes(100_000, steps[i])
  const max = Math.max(r.strings, r.category)
  const win = r.category < r.strings
  return (
    <Frame title="When does category save memory?" hint="100,000 rows of short strings (illustrative sizes)">
      <Slider label="Distinct values" value={i} min={0} max={steps.length - 1} onChange={setI} format={(v) => steps[v].toLocaleString()} />
      <div className="mt-4 space-y-3">
        {([['plain strings', r.strings], ['category', r.category]] as const).map(([label, b]) => (
          <div key={label}>
            <div className="flex justify-between text-sm"><span>{label}</span><b className="tabular-nums">{(b / 1e6).toFixed(2)} MB</b></div>
            <div className="mt-1 h-3 rounded-full bg-canvas"><motion.div className="h-3 rounded-full bg-p1" animate={{ width: `${(b / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="mt-3"><Stat label="category" value={win ? 'saves memory' : 'costs more'} tone={win ? 'var(--color-good)' : 'var(--color-bad)'} /></div>
      <DocNote q={win ? M.catMemory : M.catLose} />
    </Frame>
  )
}

/** The note's size_workers: workers that fit in the memory limit and the usable CPUs (MiB). */
export function sizeWorkers(limitMib: number | null, perWorkerMib: number, cpus: number, reserveMib = 256, headroom = 0.8) {
  if (limitMib === null) return cpus
  const budget = (limitMib - reserveMib) * headroom
  return Math.max(1, Math.min(cpus, Math.floor(budget / perWorkerMib)))
}

export function MemWorkersViz() {
  const [limit, setLimit] = useState(4)
  const [peak, setPeak] = useState(600)
  const [cpus, setCpus] = useState(8)
  const safe = sizeWorkers(limit * 1024, peak, cpus)
  const naiveUse = cpus * peak + 256
  const oom = naiveUse > limit * 1024
  return (
    <Frame title="How many workers fit in the pod?" hint="256 MiB reserved for the parent, 80% headroom">
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="Memory limit (GiB)" value={limit} min={1} max={16} onChange={setLimit} />
        <Slider label="Peak per worker (MiB)" value={peak} min={100} max={2000} step={100} onChange={setPeak} />
        <Slider label="Usable CPUs" value={cpus} min={1} max={16} onChange={setCpus} />
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {Array.from({ length: cpus }, (_, w) => (
          <motion.span key={w} layout className={`grid h-9 w-9 place-items-center rounded-lg text-xs ${w < safe ? 'bg-good text-white' : 'bg-canvas text-muted'}`}>w{w + 1}</motion.span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="size_workers()" value={`${safe} workers`} tone="var(--color-good)" />
        <Stat label={`One worker per CPU (${cpus})`} value={oom ? 'OOMKilled · 137' : 'fits'} tone={oom ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <DocNote q={oom ? [M.oom, M.workers] : [M.workers, M.perWorker]} />
    </Frame>
  )
}

/* ================================================================ 48: system design */

export const NOTES_DESIGN = {
  idempotency: [48, "Idempotency means you can rerun a pipeline on the same source data and get exactly the same result. It's what makes retries safe."],
  partition: [48, "Delete-then-write per partition: a daily job clears today's folder before writing."],
  sinks: [48, 'Sinks that reject duplicates: use a truly unique key, or a hash of the record in columnar stores and lakes.'],
  counting: [48, "Counting questions can't."],
  lease: [48, 'A lease is a lock that expires. A client that pauses (GC, VM stall, network delay) can wake up believing it still holds the lease after someone else got it.'],
  fencing: [48, 'Fencing tokens do: the lock service returns a number that increases on every grant, and storage rejects writes carrying a lower token than one it has already seen.'],
  bucket: [48, "AWS throttles with a token bucket: a steady-state rate refills it, and the burst is the bucket's capacity."],
} as const satisfies Record<string, DocQuote>
const D = NOTES_DESIGN

export type WriteMode = 'append' | 'delete-then-write' | 'merge on key'
/** Rows in the 2026-12-21 partition after `runs` runs of the same 3-row load. */
export const rowsAfterRuns = (mode: WriteMode, runs: number, rowsPerRun = 3) => (mode === 'append' ? rowsPerRun * runs : rowsPerRun)

export function SdRerunViz() {
  const [mode, setMode] = useState<WriteMode>('append')
  const [runs, setRuns] = useState(2)
  const n = rowsAfterRuns(mode, runs)
  return (
    <Frame title="Rerun the 21 December load" hint="The same 3 source rows every time (a retry, a backfill)">
      <Seg label="Write" value={mode} onChange={setMode} options={(['append', 'delete-then-write', 'merge on key'] as const).map((m) => ({ value: m, label: m }))} />
      <Slider label="Runs" value={runs} min={1} max={4} onChange={setRuns} />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {Array.from({ length: n }, (_, i) => (
          <motion.span key={`${mode}-${i}`} initial={{ scale: 0 }} animate={{ scale: 1 }} className={`rounded-md px-2 py-1 font-mono text-xs text-white ${i >= 3 ? 'bg-bad' : 'bg-p1'}`}>order {(i % 3) + 1}</motion.span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Rows in dt=2026-12-21" value={String(n)} tone={n > 3 ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="SUM(amount) correct?" value={n > 3 ? 'no' : 'yes'} />
      </div>
      <DocNote q={mode === 'append' ? (runs > 1 ? [D.idempotency, D.counting] : D.idempotency) : mode === 'delete-then-write' ? D.partition : D.sinks} />
    </Frame>
  )
}

/** worker-1 takes the lease (token 1) and pauses; it expires; worker-2 takes it (token 2) and writes; worker-1 wakes and writes. */
export function fencingRun(fencing: boolean) {
  let maxToken = 0
  const data: string[] = []
  const log: string[] = ['t=1000 worker-1 acquires the lease, token 1', 't=1000 worker-1 pauses (GC)', 't=1031 lease expired: worker-2 acquires, token 2']
  const write = (who: string, token: number) => {
    if (fencing && token < maxToken) { log.push(`${who} writes with token ${token}: rejected (stale, ${token} < ${maxToken})`); return }
    maxToken = Math.max(maxToken, token)
    data.push(`from ${who}`)
    log.push(`${who} writes with token ${token}: accepted`)
  }
  write('worker-2', 2)
  log.push('t=1040 worker-1 wakes, still believes it holds the lease')
  write('worker-1', 1)
  return { log, data }
}

export function SdFencingViz() {
  const [fencing, setFencing] = useState(true)
  const r = fencingRun(fencing)
  const [n, setN] = useState(r.log.length)
  return (
    <Frame title="A zombie worker wakes up" hint="Lease TTL 30 s, kept in a DynamoDB lock table">
      <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => { setFencing((f) => !f); setN(9) }} aria-pressed={fencing}>Storage checks fencing tokens: {fencing ? 'yes' : 'no'}</button>
      <Slider label="Events" value={Math.min(n, r.log.length)} min={1} max={r.log.length} onChange={setN} />
      <ol className="mt-2 space-y-1.5">
        {r.log.slice(0, n).map((l, i) => (
          <motion.li key={`${fencing}-${i}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className={`rounded-lg px-3 py-1.5 font-mono text-xs ${l.includes('rejected') ? 'bg-good text-white' : l.startsWith('worker-1 writes') ? 'bg-bad text-white' : 'bg-canvas'}`}>{l}</motion.li>
        ))}
      </ol>
      {n >= r.log.length && <div className="mt-3"><Stat label="Stored" value={r.data.join(' · ')} tone={r.data.length > 1 ? 'var(--color-bad)' : 'var(--color-good)'} /></div>}
      <DocNote q={fencing ? D.fencing : D.lease} />
    </Frame>
  )
}

/** The note's TokenBucket on a fake clock: per tick (0.1 s), `demand` requests try to acquire. */
export function bucketRun(rate: number, burst: number, demand: number[], tick = 0.1) {
  let tokens = burst
  return demand.map((d, i) => {
    if (i > 0) tokens = Math.min(burst, tokens + tick * rate)
    let ok = 0
    for (let k = 0; k < d; k++) if (tokens >= 1) { tokens -= 1; ok++ }
    return { ok, rejected: d - ok }
  })
}
export const BUCKET_DEMAND = [8, 0, 0, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 2, 2, 2]

export function SdBucketViz() {
  const [rate, setRate] = useState(10)
  const [burst, setBurst] = useState(5)
  const r = bucketRun(rate, burst, BUCKET_DEMAND)
  const max = Math.max(...BUCKET_DEMAND)
  const rejected = r.reduce((s, x) => s + x.rejected, 0)
  return (
    <Frame title="Token bucket throttling" hint="Each column is 0.1 s; green accepted, red throttled">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Rate (tokens per second)" value={rate} min={5} max={40} step={5} onChange={setRate} />
        <Slider label="Burst (bucket capacity)" value={burst} min={1} max={10} onChange={setBurst} />
      </div>
      <div className="mt-4 flex h-28 items-end gap-1">
        {r.map((x, i) => (
          <div key={i} className="flex flex-1 flex-col-reverse">
            <motion.div className="rounded-sm bg-good" animate={{ height: `${(x.ok / max) * 112}px` }} />
            <motion.div className="rounded-sm bg-bad" animate={{ height: `${(x.rejected / max) * 112}px` }} />
          </div>
        ))}
      </div>
      <div className="mt-3"><Stat label="Requests throttled" value={`${rejected} of ${BUCKET_DEMAND.reduce((a, b) => a + b, 0)}`} tone={rejected ? 'var(--color-bad)' : 'var(--color-good)'} /></div>
      <DocNote q={D.bucket} />
    </Frame>
  )
}
