import { motion } from 'framer-motion'
import { useState } from 'react'
import { DocNote, Frame, Hint, Seg, Slider, Stat, type DocQuote } from './kit'

/**
 * Simulators for the streaming, orchestration and lakehouse research lessons (32 Airflow,
 * 33 Iceberg, 34 Spark 4, 35 Databricks; Kafka, 31, lives in Research.tsx). Captions are
 * [lesson, verbatim text] from the lesson's research note (tests/viz-notes.test.ts). The models
 * are exported and checked against the assertions of the note's verified code blocks.
 */
export const NOTES_AIRFLOW = {
  trigger: [32, 'Trigger-based (CronTriggerTimetable) runs at the scheduled time. Use it for "run at midnight" jobs.'],
  interval: [32, 'splits time into data intervals and runs after the interval ends.'],
  firstRun: [32, 'The run for 2025‑01‑01 starts on 2025‑01‑02 00:00 and receives data_interval_start / data_interval_end for incremental loads.'],
  daily: [32, 'A cron string or preset like "@daily" now means a trigger schedule. In Airflow 2 it meant an interval schedule.'],
  catchup: [32, 'With catchup on, Airflow runs every past interval since start_date.'],
  allSuccess: [32, 'Default all_success: every upstream task must succeed. Failures and skips propagate downstream.'],
  noneFailed: [32, 'none_failed: tolerates skips but not failures. Use it to join after a branch.'],
  allDone: [32, 'all_done: runs regardless of upstream outcome. Use it for cleanup.'],
  poke: [32, 'In the default poke mode, a waiting sensor holds a worker slot the whole time.'],
  deadlock: [32, "The book's example: a daily DAG whose sensors never succeed piles up 3 sensors a day. By day 6 it fills the 16-task limit and blocks the DAG."],
  reschedule: [32, 'mode="reschedule" frees the slot between pokes.'],
  deferrable: [32, 'Deferrable operators hand the waiting to the triggerer and free the worker slot.'],
} as const satisfies Record<string, DocQuote>
const A = NOTES_AIRFLOW

/* ---------------------------------------------------------------- 32: timetables */

export type Timetable = 'trigger' | 'interval' | 'delta2'
export type DagRun = { start: number; end: number; runAfter: number }

/** First n runs from start_date 2025-01-01, as day offsets (0 = 2025-01-01 00:00). */
export function timetableRuns(tt: Timetable, n = 3): DagRun[] {
  return Array.from({ length: n }, (_, i) => {
    if (tt === 'trigger') return { start: i, end: i, runAfter: i }
    const len = tt === 'delta2' ? 2 : 1
    return { start: i * len, end: (i + 1) * len, runAfter: (i + 1) * len }
  })
}
export const dayLabel = (d: number) => `2025-01-${String(d + 1).padStart(2, '0')}`

export function AfTimetableViz() {
  const [tt, setTt] = useState<Timetable>('interval')
  const runs = timetableRuns(tt, tt === 'delta2' ? 3 : 5)
  const days = 7
  return (
    <Frame title="When does each run start?" hint="start_date = 2025-01-01, catchup on">
      <Seg label="Timetable" value={tt} onChange={setTt} options={[{ value: 'trigger', label: 'CronTriggerTimetable (daily)' }, { value: 'interval', label: 'CronDataIntervalTimetable (daily)' }, { value: 'delta2', label: 'DeltaDataIntervalTimetable (2 days)' }]} />
      <div className="mt-5 overflow-x-auto">
        <div className="relative min-w-[560px]" style={{ height: 40 + runs.length * 34 }}>
          {Array.from({ length: days + 1 }, (_, d) => (
            <div key={d} className="absolute top-0 bottom-0 border-l border-line" style={{ left: `${(d / days) * 100}%` }}>
              <span className="absolute -translate-x-1/2 text-[0.7rem] text-muted">{dayLabel(d).slice(5)}</span>
            </div>
          ))}
          {runs.map((r, i) => (
            <div key={`${tt}-${i}`} className="absolute" style={{ top: 26 + i * 34, left: 0, right: 0, height: 26 }}>
              {r.end > r.start && (
                <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: i * 0.12 }} className="absolute h-full origin-left rounded-md bg-p2/30" style={{ left: `${(r.start / days) * 100}%`, width: `${((r.end - r.start) / days) * 100}%` }}>
                  <span className="px-2 text-[0.7rem] leading-[26px]">data interval</span>
                </motion.div>
              )}
              <motion.span initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.12 }} className="absolute -translate-x-1/2 rounded-full bg-ink px-2 py-0.5 text-[0.7rem] font-semibold text-white" style={{ left: `${(r.runAfter / days) * 100}%`, top: 3 }}>
                run {i + 1}
              </motion.span>
            </div>
          ))}
        </div>
      </div>
      <Hint>
        Run 1 covers {dayLabel(runs[0].start)}{runs[0].end > runs[0].start ? ` to ${dayLabel(runs[0].end)}` : ' (no real interval)'} and starts at {dayLabel(runs[0].runAfter)} 00:00.
      </Hint>
      <DocNote q={tt === 'trigger' ? [A.trigger, A.daily] : tt === 'interval' ? [A.interval, A.firstRun] : [A.interval, A.catchup]} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 32: trigger rules */

export type TaskState = 'success' | 'failed' | 'skipped'
export type JoinRule = 'all_success' | 'none_failed' | 'all_done'

/** Outcome of a task with this trigger rule (if it runs, we assume it succeeds). */
export function ruleOutcome(rule: JoinRule, upstream: TaskState[]): TaskState {
  if (rule === 'all_done') return 'success'
  if (upstream.includes('failed')) return 'failed'
  if (rule === 'all_success' && upstream.includes('skipped')) return 'skipped'
  return 'success'
}

/** choose → [full_refresh, incremental] → join → cleanup (all_done), as in the note's DAG. */
export function branchDag(pick: 'full_refresh' | 'incremental', pickedFails: boolean, joinRule: JoinRule): Record<string, TaskState> {
  const other = pick === 'full_refresh' ? 'incremental' : 'full_refresh'
  const s: Record<string, TaskState> = { choose: 'success', [pick]: pickedFails ? 'failed' : 'success', [other]: 'skipped' }
  s.join = ruleOutcome(joinRule, [s.full_refresh, s.incremental])
  s.cleanup = ruleOutcome('all_done', [s.join])
  return s
}

const TONE: Record<TaskState, string> = { success: 'var(--color-good)', failed: 'var(--color-bad)', skipped: 'var(--color-muted)' }
const POS: Record<string, [number, number]> = { choose: [10, 50], full_refresh: [36, 25], incremental: [36, 75], join: [64, 50], cleanup: [88, 50] }
const EDGES = [['choose', 'full_refresh'], ['choose', 'incremental'], ['full_refresh', 'join'], ['incremental', 'join'], ['join', 'cleanup']]

export function AfTriggerRulesViz() {
  const [pick, setPick] = useState<'full_refresh' | 'incremental'>('incremental')
  const [fails, setFails] = useState(false)
  const [rule, setRule] = useState<JoinRule>('all_success')
  const s = branchDag(pick, fails, rule)
  const note = rule === 'all_success' ? A.allSuccess : rule === 'none_failed' ? A.noneFailed : A.allDone
  return (
    <Frame title="Branch, join, clean up" hint="Pick the branch and the join's trigger rule">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Branch picks" value={pick} onChange={setPick} options={[{ value: 'incremental', label: 'incremental' }, { value: 'full_refresh', label: 'full_refresh' }]} />
        <Seg label="join trigger_rule" value={rule} onChange={setRule} options={[{ value: 'all_success', label: 'all_success (default)' }, { value: 'none_failed', label: 'none_failed' }, { value: 'all_done', label: 'all_done' }]} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setFails((f) => !f)} aria-pressed={fails}>
          {pick} {fails ? 'fails' : 'succeeds'}
        </button>
      </div>
      <svg viewBox="0 0 100 100" className="mt-4 h-56 w-full" role="img" aria-label={Object.entries(s).map(([k, v]) => `${k}: ${v}`).join(', ')}>
        {EDGES.map(([a, b]) => <line key={a + b} x1={POS[a][0] + 6} y1={POS[a][1]} x2={POS[b][0] - 6} y2={POS[b][1]} stroke="var(--color-line)" strokeWidth={0.8} />)}
        {Object.entries(POS).map(([n, [x, y]]) => (
          <g key={n} transform={`translate(${x}, ${y})`}>
            <motion.rect x={-11} y={-7} width={22} height={14} rx={3} animate={{ fill: TONE[s[n]] }} />
            <text textAnchor="middle" y={-1} fontSize={3} fill="#fff" fontFamily="monospace">{n}</text>
            <text textAnchor="middle" y={4} fontSize={2.6} fill="#fff">{s[n]}</text>
          </g>
        ))}
      </svg>
      <Hint>cleanup always uses all_done.</Hint>
      <DocNote q={note} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 32: sensor deadlock */

export type SensorMode = 'poke' | 'reschedule' | 'deferrable'
export const MAX_ACTIVE_TASKS = 16
/** Sensors that never succeed pile up 3 a day; in poke mode each holds a slot. */
export function sensorSlots(day: number, mode: SensorMode) {
  const waiting = 3 * day
  const held = mode === 'poke' ? Math.min(waiting, MAX_ACTIVE_TASKS) : 0
  return { waiting, held, blocked: mode === 'poke' && waiting >= MAX_ACTIVE_TASKS }
}

export function AfSensorsViz() {
  const [day, setDay] = useState(4)
  const [mode, setMode] = useState<SensorMode>('poke')
  const r = sensorSlots(day, mode)
  return (
    <Frame title="Sensors that never succeed" hint="Advance the days">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Day" value={day} min={1} max={7} onChange={setDay} />
        <Seg label="Sensor mode" value={mode} onChange={setMode} options={[{ value: 'poke', label: 'poke (default)' }, { value: 'reschedule', label: 'reschedule' }, { value: 'deferrable', label: 'deferrable' }]} />
      </div>
      <div className="mt-5 grid grid-cols-8 gap-1.5" aria-label={`${r.held} of ${MAX_ACTIVE_TASKS} task slots held`}>
        {Array.from({ length: MAX_ACTIVE_TASKS }, (_, i) => (
          <motion.div key={i} animate={{ backgroundColor: i < r.held ? 'var(--color-bad)' : '#EEF0F7' }} className="h-9 rounded-lg" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Sensors waiting" value={r.waiting} />
        <Stat label="Task slots held" value={`${r.held} / ${MAX_ACTIVE_TASKS}`} />
        <Stat label="DAG" value={r.blocked ? 'blocked' : 'running'} tone={r.blocked ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <DocNote q={mode === 'poke' ? (r.blocked ? A.deadlock : A.poke) : mode === 'reschedule' ? A.reschedule : A.deferrable} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 33: Iceberg */

export const NOTES_ICEBERG = {
  catalog: [33, 'Maps a table name to the location of its current metadata file.'],
  swap: [33, 'Its one hard requirement is atomically swapping that pointer. That swap is what makes commits atomic and gives every reader the same table state.'],
  newMeta: [33, 'A new one is written on every change.'],
  list: [33, "Represents one snapshot: the table at a point in time. It lists that snapshot's manifests, with partition bounds for each."],
  occ: [33, 'If another writer committed first, the swap fails and the writer retries on the new state (optimistic concurrency).'],
  skipManifests: [33, "Skip manifests whose partition bounds don't match the filter."],
  hidden: [33, 'Users filter on the real column, and pruning still happens.'],
  cow: [33, 'Rewrites every affected file with the change applied.'],
  cowCost: [33, 'Slower writes, fastest reads.'],
  mor: [33, 'Writes delete files (and, for updates, new data files holding only the new rows). Readers reconcile them.'],
  morCost: [33, 'Fast writes, slower reads until compaction.'],
  refs: [33, 'Branches and tags are named references to snapshots.'],
  tag: [33, 'A branch has its own line of commits. A tag pins a snapshot, e.g. a quarter-end audit state, with its own retention.'],
  write: [33, 'Write new data to a branch.'],
  audit: [33, 'Audit it with quality checks.'],
  publish: [33, 'Publish: fast-forward main to the branch.'],
  clean: [33, 'Consumers of main never see unvalidated data.'],
  rollback: [33, 'Procedures include rollback_to_snapshot, rollback_to_timestamp, set_current_snapshot and cherrypick_snapshot.'],
} as const satisfies Record<string, DocQuote>
const I = NOTES_ICEBERG

export type IceState = { metadata: string[]; lists: { name: string; manifests: string[] }[]; manifests: { name: string; day: number }[]; data: string[]; current: string }

/** Table state after `appends` daily appends to a day-partitioned table (one manifest per append, as pyiceberg's fast append writes). */
export function icebergState(appends: number): IceState {
  const day = (d: number) => `2025-01-${String(d).padStart(2, '0')}`
  const manifests = Array.from({ length: appends }, (_, i) => ({ name: `m${i + 1}.avro`, day: i + 1 }))
  return {
    metadata: Array.from({ length: appends + 1 }, (_, i) => `v${i + 1}.metadata.json`),
    lists: Array.from({ length: appends }, (_, i) => ({ name: `snap-${i + 1}.avro`, manifests: manifests.slice(0, i + 1).map((m) => m.name) })),
    manifests,
    data: manifests.map((m) => `ts_day=${day(m.day)}/0000${m.day}.parquet`),
    current: `v${appends + 1}.metadata.json`,
  }
}
/** Manifests (and so data files) a scan with ts >= fromDay reads; the rest are skipped by partition bounds. */
export function icebergScan(s: IceState, fromDay: number) {
  return s.manifests.filter((m) => m.day >= fromDay).map((m) => m.name)
}

const ICE_STEPS = ['Create table', 'Append day 1', 'Append day 2', 'Append day 3', 'Scan ts ≥ day 3'] as const

export function IceCommitViz() {
  const [step, setStep] = useState(2)
  const [race, setRace] = useState(false)
  const appends = Math.min(step, 3)
  const s = icebergState(appends)
  const read = step === 4 ? icebergScan(s, 3) : null
  const Col = ({ title, items, hot }: { title: string; items: string[]; hot: (x: string) => boolean }) => (
    <div className="min-w-0 rounded-2xl bg-canvas p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</div>
      <ul className="space-y-1.5">
        {items.map((x) => (
          <motion.li key={x} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: hot(x) ? 1 : 0.45, x: 0 }} className={`truncate rounded-lg px-2 py-1 font-mono text-[0.72rem] ${hot(x) ? 'bg-white ring-1 ring-p1' : 'bg-white/60'}`}>
            {x}
          </motion.li>
        ))}
      </ul>
    </div>
  )
  const curList = s.lists.at(-1)
  const note = step === 0 ? [I.catalog, I.newMeta] : step === 4 ? [I.skipManifests, I.hidden] : race && step >= 2 ? I.occ : step === 1 ? [I.newMeta, I.list] : I.swap
  return (
    <Frame title="What an Iceberg commit writes" hint="Step through the commits">
      <div className="flex flex-wrap items-center gap-2">
        {ICE_STEPS.map((l, i) => (
          <button key={l} className={`rounded-full px-3 py-1.5 text-sm ${i === step ? 'bg-ink text-white' : 'bg-canvas'}`} onClick={() => setStep(i)} aria-pressed={i === step}>
            {l}
          </button>
        ))}
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setRace((r) => !r)} aria-pressed={race}>
          Another writer commits first: {race ? 'yes' : 'no'}
        </button>
      </div>
      <div className="mt-4 rounded-2xl bg-p1/10 px-4 py-2 font-mono text-sm">
        catalog: sales.orders → <motion.b key={s.current} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{s.current}</motion.b>
        {race && step >= 2 && step <= 3 && <span className="ml-3 text-bad">first swap rejected, retried on the new state</span>}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Col title="Metadata files" items={s.metadata} hot={(x) => x === s.current} />
        <Col title="Manifest lists" items={s.lists.map((l) => l.name)} hot={(x) => x === curList?.name} />
        <Col title="Manifests" items={s.manifests.map((m) => m.name)} hot={(x) => (read ? read.includes(x) : !!curList?.manifests.includes(x))} />
        <Col title="Data files" items={s.data} hot={(x) => (read ? read.some((m) => x.includes(`0${m.slice(1, 2)}.parquet`)) : true)} />
      </div>
      <div className="mt-3 grid grid-cols-4 gap-3">
        <Stat label="metadata.json" value={s.metadata.length} />
        <Stat label="manifest lists" value={s.lists.length} />
        <Stat label="manifests" value={s.manifests.length} />
        <Stat label={read ? 'files read' : 'data files'} value={read ? read.length : s.data.length} />
      </div>
      <DocNote q={note} />
    </Frame>
  )
}

export type RowMode = 'cow' | 'mor'
/** Illustrative costs: 4 files of 1000 rows; each update batch changes 1 row in each of 2 files. */
export function rowChangeCost(mode: RowMode, updates: number, compacted: boolean) {
  if (mode === 'cow') return { rowsWritten: updates * 2000, filesRead: 4, deleteFiles: 0 }
  const written = updates * 4 + (compacted && updates ? 4000 : 0)
  return { rowsWritten: written, filesRead: compacted ? 4 : 4 + 2 * updates, deleteFiles: compacted ? 0 : updates }
}

export function IceCowMorViz() {
  const [mode, setMode] = useState<RowMode>('cow')
  const [updates, setUpdates] = useState(3)
  const [compacted, setCompacted] = useState(false)
  const c = rowChangeCost(mode, updates, compacted)
  return (
    <Frame title="Updating immutable files" hint="Each update batch changes one row in two files">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Mode" value={mode} onChange={(m) => { setMode(m); setCompacted(false) }} options={[{ value: 'cow', label: 'Copy-on-write' }, { value: 'mor', label: 'Merge-on-read' }]} />
        <Slider label="Update batches" value={updates} min={0} max={6} onChange={(v) => { setUpdates(v); setCompacted(false) }} />
        {mode === 'mor' && (
          <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setCompacted(true)} disabled={compacted || !updates}>
            Run compaction
          </button>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-2" aria-label="Files a reader opens">
        {Array.from({ length: 4 }, (_, i) => <motion.span key={`d${i}`} layout className="rounded-lg bg-p2/30 px-3 py-2 font-mono text-xs">data-{i + 1}</motion.span>)}
        {Array.from({ length: c.deleteFiles }, (_, i) => (
          <motion.span key={`x${i}`} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex gap-2">
            <span className="rounded-lg bg-bad/20 px-3 py-2 font-mono text-xs">delete-{i + 1}</span>
            <span className="rounded-lg bg-p4/30 px-3 py-2 font-mono text-xs">new-rows-{i + 1}</span>
          </motion.span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Rows written by the updates" value={c.rowsWritten} tone={mode === 'cow' && updates ? 'var(--color-bad)' : undefined} />
        <Stat label="Files a reader opens" value={c.filesRead} tone={c.filesRead > 4 ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <Hint>The row and file counts are illustrative; the trade-off is the one the note describes.</Hint>
      <DocNote q={mode === 'cow' ? [I.cow, I.cowCost] : [I.mor, I.morCost]} />
    </Frame>
  )
}

export type WapStep = { label: string; main: number[]; branch: { name: string; rows: number[] } | null; tag: number[]; audit?: number[] }
/** The note's write-audit-publish run, step by step (values asserted in the note's pyiceberg block). */
export function wapSteps(): WapStep[] {
  const base = [10, 20]
  return [
    { label: 'Tag q4_close, branch wap', main: base, branch: { name: 'wap', rows: base }, tag: base },
    { label: 'Write to wap', main: base, branch: { name: 'wap', rows: [...base, 30, -999] }, tag: base },
    { label: 'Audit wap', main: base, branch: { name: 'wap', rows: [...base, 30, -999] }, tag: base, audit: [-999] },
    { label: 'Discard; write to wap2', main: base, branch: { name: 'wap2', rows: [...base, 30] }, tag: base, audit: [] },
    { label: 'Publish', main: [...base, 30], branch: null, tag: base },
    { label: 'Roll back', main: base, branch: null, tag: base },
  ]
}
const WAP_NOTES: (DocQuote | DocQuote[])[] = [[I.refs, I.tag], [I.write, I.clean], I.audit, I.write, [I.publish, I.clean], I.rollback]

export function IceWapViz() {
  const steps = wapSteps()
  const [i, setI] = useState(0)
  const s = steps[i]
  const Rows = ({ label, rows, bad }: { label: string; rows: number[]; bad?: number[] }) => (
    <div className="rounded-2xl bg-canvas p-3">
      <div className="mb-2 text-sm font-semibold">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {rows.map((r, k) => (
          <motion.span key={`${label}-${k}-${r}`} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`rounded-md px-2 py-1 font-mono text-xs ${bad?.includes(r) ? 'bg-bad text-white' : 'bg-white ring-1 ring-line'}`}>
            {r}
          </motion.span>
        ))}
      </div>
    </div>
  )
  return (
    <Frame title="Write, audit, publish" hint="Step through the note's run" onReset={() => setI(0)}>
      <div className="flex flex-wrap gap-2">
        {steps.map((st, k) => (
          <button key={st.label} className={`rounded-full px-3 py-1.5 text-sm ${k === i ? 'bg-ink text-white' : 'bg-canvas'}`} onClick={() => setI(k)} aria-pressed={k === i}>
            {k + 1}. {st.label}
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <Rows label="main (what consumers read)" rows={s.main} />
        {s.branch ? <Rows label={`branch ${s.branch.name}`} rows={s.branch.rows} bad={s.audit} /> : <div className="rounded-2xl bg-canvas p-3 text-sm text-muted">no branch</div>}
        <Rows label="tag q4_close" rows={s.tag} />
      </div>
      {s.audit && <Hint>{s.audit.length ? `Audit failed: negative amount ${s.audit.join(', ')}.` : 'Audit passed.'}</Hint>}
      <DocNote q={WAP_NOTES[i]} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 34: Spark 4 */

export const NOTES_SPARK4 = {
  ansi: [34, 'ANSI SQL is on by default. Pay attention to inline SQL when upgrading.'],
  raise: [34, 'Invalid casts and division by zero now raise errors instead of quietly returning NULL.'],
  tryFns: [34, 'Use try_cast and try_divide where NULL is the behaviour you want. The error messages themselves suggest this.'],
  bhj: [34, 'It avoids a shuffle entirely by copying the small side to every executor.'],
  shj: [34, 'Bloom-filter joins for "medium" tables (too big to broadcast), and shuffle hash join, which avoids sorting.'],
  wide: [34, 'Wide: groupBy, joins, repartition need a shuffle. Each shuffle boundary starts a new stage.'],
  threshold: [34, 'spark.sql.autoBroadcastJoinThreshold=10485760b (10 MB)'],
  accum: [34, 'Updated only when an action runs, and again on every recomputation.'],
  disaster: [34, 'Fine for process metrics, "disastrous" for data counts such as invalid records. Caching avoids the recount.'],
  lineage: [34, 'Keeps partitions on the executors and remembers lineage, so lost partitions are recomputed.'],
} as const satisfies Record<string, DocQuote>
const P = NOTES_SPARK4

export const ANSI_EXPRS = ["CAST('abc' AS INT)", '1/0', "try_cast('abc' AS INT)", 'try_divide(1, 0)'] as const
/** Results observed on PySpark 4.3.0 with ANSI on (error class names), and the NULL ANSI-off behaviour the note describes. */
export function ansiResult(expr: (typeof ANSI_EXPRS)[number], ansi: boolean): string {
  if (expr.startsWith('try_')) return 'NULL'
  if (!ansi) return 'NULL'
  return expr.startsWith('CAST') ? 'error: CAST_INVALID_INPUT (suggests try_cast)' : 'error: DIVIDE_BY_ZERO'
}

export function Sp4AnsiViz() {
  const [ansi, setAnsi] = useState(true)
  return (
    <Frame title="ANSI mode" hint="spark.sql.ansi.enabled">
      <Seg label="ANSI mode" value={ansi ? 'on' : 'off'} onChange={(v) => setAnsi(v === 'on')} options={[{ value: 'on', label: 'true (Spark 4 default)' }, { value: 'off', label: 'false' }]} />
      <ul className="mt-5 space-y-2">
        {ANSI_EXPRS.map((e) => {
          const r = ansiResult(e, ansi)
          return (
            <li key={e} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-4 py-2.5 font-mono text-sm">
              <span>SELECT {e}</span>
              <motion.b key={`${e}-${ansi}`} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ color: r.startsWith('error') ? 'var(--color-bad)' : 'var(--color-muted)' }}>
                {r}
              </motion.b>
            </li>
          )
        })}
      </ul>
      <DocNote q={ansi ? [P.raise, P.tryFns] : [P.ansi]} />
    </Frame>
  )
}

export type JoinHint = 'none' | 'broadcast' | 'shuffle_hash'
/** Join chosen for a fact table joined to a smaller table, as in the note's plan checks (AQE off for hinted plans). */
export function sparkJoin(smallMb: number, autoBroadcast: boolean, hint: JoinHint) {
  const join = hint === 'broadcast' ? 'BroadcastHashJoin' : hint === 'shuffle_hash' ? 'ShuffledHashJoin' : autoBroadcast && smallMb < 10 ? 'BroadcastHashJoin' : 'SortMergeJoin'
  return { join, shuffle: join !== 'BroadcastHashJoin', sort: join === 'SortMergeJoin' }
}

export function Sp4JoinsViz() {
  const [mb, setMb] = useState(2)
  const [auto, setAuto] = useState(true)
  const [hint, setHint] = useState<JoinHint>('none')
  const r = sparkJoin(mb, auto, auto ? 'none' : hint)
  return (
    <Frame title="Which join will Spark pick?" hint="facts.join(countries, 'country_id')">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Size of the smaller table (MB)" value={mb} min={1} max={60} onChange={setMb} />
        <Seg label="autoBroadcastJoinThreshold" value={auto ? 'on' : 'off'} onChange={(v) => { setAuto(v === 'on'); setHint('none') }} options={[{ value: 'on', label: '10 MB (default)' }, { value: 'off', label: '-1 (off)' }]} />
      </div>
      {!auto && (
        <div className="mt-3">
          <Seg label="Hint" value={hint} onChange={setHint} options={[{ value: 'none', label: 'no hint' }, { value: 'broadcast', label: 'F.broadcast(countries)' }, { value: 'shuffle_hash', label: "hint('shuffle_hash')" }]} />
        </div>
      )}
      <div className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Join in the plan" value={<span className="text-lg">{r.join}</span>} />
        <Stat label="Shuffle" value={r.shuffle ? 'yes' : 'avoided'} tone={r.shuffle ? undefined : 'var(--color-good)'} />
        <Stat label="Sort before joining" value={r.sort ? 'yes' : 'no'} />
      </div>
      <Hint>{auto ? 'Turn auto-broadcast off to try the hints, as the note\'s plan checks did.' : 'With auto-broadcast off, an explicit hint decides.'}</Hint>
      <DocNote q={r.join === 'BroadcastHashJoin' ? [P.bhj, ...(auto ? [P.threshold] : [])] : r.join === 'ShuffledHashJoin' ? P.shj : P.wide} />
    </Frame>
  )
}

/** The note's accumulator run: 10 records, counted once per action unless the RDD is cached. */
export function accumulatorValue(actions: number, cached: boolean, records = 10) {
  return cached ? (actions > 0 ? records : 0) : records * actions
}

export function Sp4AccumulatorViz() {
  const [actions, setActions] = useState(2)
  const [cached, setCached] = useState(false)
  const v = accumulatorValue(actions, cached)
  return (
    <Frame title="Counting bad records with an accumulator" hint="10 records, every one 'bad'">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Actions run (count())" value={actions} min={1} max={4} onChange={setActions} />
        <Seg label="RDD" value={cached ? 'c' : 'n'} onChange={(x) => setCached(x === 'c')} options={[{ value: 'n', label: 'not cached' }, { value: 'c', label: '.cache()' }]} />
      </div>
      <div className="mt-5 space-y-2">
        {Array.from({ length: actions }, (_, a) => (
          <div key={a} className="flex items-center gap-3">
            <span className="w-20 text-sm text-muted">action {a + 1}</span>
            <motion.div initial={{ width: 0 }} animate={{ width: cached && a > 0 ? '8%' : '100%' }} className={`h-7 rounded-lg ${cached && a > 0 ? 'bg-good/40' : 'bg-p1/40'}`} />
            <span className="w-40 text-sm">{cached && a > 0 ? 'read from cache' : 'recompute lineage (+10)'}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="bad_records.value" value={v} tone={v > 10 ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Real bad records" value={10} />
      </div>
      <DocNote q={cached ? [P.disaster, P.lineage] : P.accum} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 35: Databricks */

export const NOTES_DATABRICKS = {
  log: [35, 'A Delta table = Parquet data files + _delta_log/, an ordered JSON log with one commit per transaction.'],
  addRemove: [35, 'The log records the operation and which files were added or removed. Readers consult the log to find the current file set.'],
  optimize: [35, 'Frequent small appends create many files. OPTIMIZE compacts them.'],
  vacuum: [35, 'Deletes files no longer referenced and older than the retention threshold: 7 days by default. Files you vacuum can no longer be used for time travel.'],
  keep: [35, 'No clause (the default): keep the row and record the violation in metrics.'],
  drop: [35, 'DROP ROW: discard bad rows.'],
  fail: [35, 'FAIL UPDATE: stop the pipeline.'],
} as const satisfies Record<string, DocQuote>
const B = NOTES_DATABRICKS

export type DeltaCommit = { version: number; op: string; add: string[]; remove: string[] }
export type DeltaStep = { label: string; log: DeltaCommit[]; current: string[]; onDisk: string[]; vacuumed: string[] }

/** The note's maintenance run: four small appends, OPTIMIZE, VACUUM at the default retention, then a forced VACUUM. */
export function deltaSteps(): DeltaStep[] {
  const out: DeltaStep[] = []
  const log: DeltaCommit[] = []
  let current: string[] = []
  let onDisk: string[] = []
  for (let i = 0; i < 4; i++) {
    const f = `part-${i}.parquet`
    log.push({ version: i, op: 'WRITE (append)', add: [f], remove: [] })
    current = [...current, f]
    onDisk = [...onDisk, f]
    out.push({ label: `Append ${i + 1}`, log: [...log], current, onDisk, vacuumed: [] })
  }
  log.push({ version: 4, op: 'OPTIMIZE', add: ['part-compacted.parquet'], remove: [...current] })
  current = ['part-compacted.parquet']
  onDisk = [...onDisk, 'part-compacted.parquet']
  out.push({ label: 'OPTIMIZE', log: [...log], current, onDisk, vacuumed: [] })
  out.push({ label: 'VACUUM (7-day default)', log: [...log], current, onDisk, vacuumed: [] })
  const stale = onDisk.filter((f) => !current.includes(f))
  out.push({ label: 'VACUUM retention 0 (forced)', log: [...log], current, onDisk: current, vacuumed: stale })
  return out
}
/** Can the table still be read as of `version`? Not if any file that version needs was vacuumed. */
export function canTimeTravel(step: DeltaStep, version: number) {
  const files = new Set<string>()
  for (const c of step.log.filter((c) => c.version <= version)) {
    c.add.forEach((f) => files.add(f))
    c.remove.forEach((f) => files.delete(f))
  }
  return { files: [...files], ok: [...files].every((f) => step.onDisk.includes(f)) }
}

export function DbxDeltaLogViz() {
  const steps = deltaSteps()
  const [i, setI] = useState(4)
  const s = steps[i]
  const maxV = s.log.at(-1)!.version
  const [v, setV] = useState(0)
  const tt = canTimeTravel(s, Math.min(v, maxV))
  return (
    <Frame title="The Delta transaction log" hint="Step through the operations, then time travel">
      <div className="flex flex-wrap gap-2">
        {steps.map((st, k) => (
          <button key={st.label} className={`rounded-full px-3 py-1.5 text-sm ${k === i ? 'bg-ink text-white' : 'bg-canvas'}`} onClick={() => setI(k)} aria-pressed={k === i}>
            {st.label}
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">_delta_log/</div>
          <ul className="space-y-1.5">
            {s.log.map((c) => (
              <motion.li key={c.version} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="rounded-lg bg-white px-3 py-1.5 font-mono text-[0.72rem] ring-1 ring-line">
                {String(c.version).padStart(20, '0')}.json · {c.op}
                <div className="text-muted">add {c.add.join(', ')}{c.remove.length ? ` · remove ${c.remove.length} files` : ''}</div>
              </motion.li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Data files on storage</div>
          <div className="flex flex-wrap gap-1.5">
            {[...s.onDisk, ...s.vacuumed].map((f) => {
              const gone = s.vacuumed.includes(f)
              return (
                <motion.span key={f} layout className={`rounded-md px-2 py-1 font-mono text-[0.72rem] ${gone ? 'bg-bad/15 text-bad line-through' : s.current.includes(f) ? 'bg-p1 text-white' : 'bg-white ring-1 ring-line text-muted'}`}>
                  {f}
                </motion.span>
              )
            })}
          </div>
          <Hint>Blue: in the current version. Grey: only older versions use it.</Hint>
          <label className="mt-3 flex items-center gap-2 text-sm">
            Read as of version
            <input type="range" min={0} max={maxV} value={Math.min(v, maxV)} onChange={(e) => setV(+e.target.value)} aria-label="Time travel version" />
            <b>{Math.min(v, maxV)}</b>
          </label>
          <p className={`mt-2 text-sm font-semibold ${tt.ok ? 'text-good' : 'text-bad'}`}>{tt.ok ? `Readable: ${tt.files.length} file(s)` : 'Not readable: its files were vacuumed'}</p>
        </div>
      </div>
      <DocNote q={i < 4 ? [B.log, B.addRemove] : i === 4 ? B.optimize : B.vacuum} />
    </Frame>
  )
}

export type Violation = 'keep' | 'drop' | 'fail'
export const DLT_ROWS: [number, number][] = [[1, 20], [2, -5], [3, 0], [4, 15], [5, 8]]
/** CONSTRAINT positive EXPECT (amount > 0) with each ON VIOLATION choice. */
export function applyExpectation(mode: Violation) {
  const bad = DLT_ROWS.filter(([, a]) => !(a > 0))
  if (mode === 'fail') return { rows: [] as [number, number][], violations: bad.length, failed: true }
  return { rows: mode === 'keep' ? DLT_ROWS : DLT_ROWS.filter(([, a]) => a > 0), violations: bad.length, failed: false }
}

export function DbxExpectationsViz() {
  const [mode, setMode] = useState<Violation>('keep')
  const r = applyExpectation(mode)
  const clause = mode === 'keep' ? '' : mode === 'drop' ? ' ON VIOLATION DROP ROW' : ' ON VIOLATION FAIL UPDATE'
  return (
    <Frame title="DLT expectations" hint="Five incoming rows; two break the rule">
      <Seg label="On violation" value={mode} onChange={setMode} options={[{ value: 'keep', label: 'no clause' }, { value: 'drop', label: 'DROP ROW' }, { value: 'fail', label: 'FAIL UPDATE' }]} />
      <pre className="mt-4 overflow-x-auto rounded-2xl bg-ink p-3 font-mono text-[0.78rem] text-[#E6E8F5]">CONSTRAINT positive EXPECT (amount {'>'} 0){clause}</pre>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Incoming</div>
          <div className="flex flex-wrap gap-1.5">
            {DLT_ROWS.map(([id, a]) => <span key={id} className={`rounded-md px-2 py-1 font-mono text-xs ${a > 0 ? 'bg-white ring-1 ring-line' : 'bg-bad/15 text-bad'}`}>id {id}: {a}</span>)}
          </div>
        </div>
        <div className={`rounded-2xl p-3 ${r.failed ? 'bg-bad/10' : 'bg-canvas'}`}>
          <div className="mb-2 text-sm font-semibold">Target table</div>
          {r.failed ? <p className="text-sm font-semibold text-bad">Update failed: pipeline stopped</p> : (
            <div className="flex flex-wrap gap-1.5">
              {r.rows.map(([id, a]) => <motion.span key={`${mode}-${id}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="rounded-md bg-white px-2 py-1 font-mono text-xs ring-1 ring-line">id {id}: {a}</motion.span>)}
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Rows written" value={r.rows.length} />
        <Stat label="Violations recorded" value={r.violations} />
      </div>
      <DocNote q={mode === 'keep' ? B.keep : mode === 'drop' ? B.drop : B.fail} />
    </Frame>
  )
}
