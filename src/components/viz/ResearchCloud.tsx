import { motion } from 'framer-motion'
import { useState } from 'react'
import { DocNote, Frame, Hint, MiniTable, Seg, Slider, Stat, type DocQuote } from './kit'

/**
 * Simulators for the cloud, DevOps and AI research lessons (36 AWS Glue, 37 Azure Data Factory,
 * 38 Azure DevOps, 39 Kubernetes, 40 Terraform, 41 AI for data engineering). Captions are
 * [lesson, verbatim text] from the lesson's research note (tests/viz-notes.test.ts); models are
 * exported and checked against the notes' worked examples and verified blocks.
 */
export const NOTES_GLUE = {
  bookmark: [36, 'Remember what a job has processed, so the next run reads only new data.'],
  ctx: [36, "State is keyed by each source's transformation_ctx. Without it, that source isn't bookmarked."],
  newVersion: [36, 'A new version of an already processed object counts as new.'],
  append: [36, 'DynamicFrame writes support only append mode, so reprocessing a rewritten object can duplicate data.'],
  bounded: [36, 'Caps the files or bytes one run processes, e.g. 1,000 of 4,000 files over four runs.'],
  boundedTrap: [36, 'Use it with bookmarks, or every run reprocesses the same slice.'],
  jobSide: [36, 'push_down_predicate filters on the job side. The job first fetches all partitions from the catalog.'],
  catalogSide: [36, 'catalogPartitionPredicate filters on the catalog side. It requires partition indexes: the catalog returns only matching partitions, which cuts time and catalog requests on tables with many partitions.'],
  price: [36, 'Book example: 10 DPU × 0.5 h × $0.44 = $2.20. Rates change; check the pricing page.'],
  timeout: [36, "Replace the default 48-hour timeout with about 2–3× your p95 runtime. The book's example is a 15-minute job that sometimes takes 30, so set 45–60 minutes."],
} as const satisfies Record<string, DocQuote>
const G = NOTES_GLUE

/* ---------------------------------------------------------------- 36: job bookmarks */

/** S3 objects visible before each run: [name, version]. A is rewritten before run 2. */
export const GLUE_OBJECTS: [string, number][][] = [
  [['A', 1], ['B', 1]],
  [['A', 2], ['B', 1], ['C', 1]],
  [['A', 2], ['B', 1], ['C', 1], ['D', 1]],
]
export type GlueRun = { processed: string[]; output: string[] }

export function glueRuns(bookmark: boolean, maxFiles: number | null): GlueRun[] {
  const seen = new Set<string>()
  const output: string[] = []
  return GLUE_OBJECTS.map((objs) => {
    const todo = objs.map(([n, v]) => `${n}v${v}`).filter((o) => !bookmark || !seen.has(o))
    const processed = maxFiles === null ? todo : todo.slice(0, maxFiles)
    if (bookmark) processed.forEach((o) => seen.add(o))
    output.push(...processed.map((o) => o[0]))
    return { processed, output: [...output] }
  })
}

export function GlueBookmarksViz() {
  const [bookmark, setBookmark] = useState(true)
  const [bounded, setBounded] = useState(false)
  const [run, setRun] = useState(2)
  const runs = glueRuns(bookmark, bounded ? 1 : null)
  const r = runs[run - 1]
  const dupes = r.output.filter((o, i) => r.output.indexOf(o) !== i)
  const note = !bookmark ? (bounded ? G.boundedTrap : G.ctx) : bounded ? G.bounded : run >= 2 ? [G.newVersion, G.append] : G.bookmark
  return (
    <Frame title="Job bookmarks over S3" hint="A is rewritten before run 2; C and D arrive later">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Run" value={String(run)} onChange={(v) => setRun(Number(v))} options={[1, 2, 3].map((n) => ({ value: String(n), label: `Run ${n}` }))} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setBookmark((b) => !b)} aria-pressed={bookmark}>
          transformation_ctx set: {bookmark ? 'yes' : 'no'}
        </button>
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setBounded((b) => !b)} aria-pressed={bounded}>
          Bounded execution: {bounded ? '1 file per run' : 'off'}
        </button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">S3 before run {run}</div>
          <div className="flex flex-wrap gap-1.5">
            {GLUE_OBJECTS[run - 1].map(([n, v]) => <span key={n} className="rounded-md bg-white px-2 py-1 font-mono text-xs ring-1 ring-line">{n} (version {v})</span>)}
          </div>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Run {run} reads</div>
          <div className="flex flex-wrap gap-1.5">
            {r.processed.length ? r.processed.map((o) => <motion.span key={`${run}-${o}`} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="rounded-md bg-p1 px-2 py-1 font-mono text-xs text-white">{o.replace('v', ' v')}</motion.span>) : <span className="text-sm text-muted">nothing new</span>}
          </div>
        </div>
        <div className={`rounded-2xl p-3 ${dupes.length ? 'bg-bad/10' : 'bg-canvas'}`}>
          <div className="mb-2 text-sm font-semibold">Target (append only)</div>
          <div className="flex flex-wrap gap-1.5">
            {r.output.map((o, i) => <span key={i} className={`rounded-md px-2 py-1 font-mono text-xs ${dupes.includes(o) ? 'bg-bad text-white' : 'bg-white ring-1 ring-line'}`}>{o}</span>)}
          </div>
        </div>
      </div>
      <DocNote q={note} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 36: partition pruning */

export function partitionFetch(total: number, matching: number, mode: 'job' | 'catalog') {
  return { fetched: mode === 'job' ? total : Math.min(matching, total), read: Math.min(matching, total) }
}
const PART_STEPS = [30, 365, 3650, 36500]

export function GluePruningViz() {
  const [idx, setIdx] = useState(2)
  const [mode, setMode] = useState<'job' | 'catalog'>('job')
  const total = PART_STEPS[idx]
  const r = partitionFetch(total, 7, mode)
  const bars: [string, number][] = [['Partitions fetched from the catalog', r.fetched], ['Partitions the job reads', r.read]]
  return (
    <Frame title="Where does partition filtering happen?" hint="Read the last 7 daily partitions">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Partitions in the table" value={idx} min={0} max={PART_STEPS.length - 1} onChange={setIdx} format={(v) => PART_STEPS[v].toLocaleString()} />
        <Seg label="Filter" value={mode} onChange={setMode} options={[{ value: 'job', label: 'push_down_predicate' }, { value: 'catalog', label: 'catalogPartitionPredicate' }]} />
      </div>
      <div className="mt-5 space-y-3">
        {bars.map(([label, n]) => (
          <div key={label}>
            <div className="flex justify-between text-sm"><span>{label}</span><b className="tabular-nums">{n.toLocaleString()}</b></div>
            <div className="mt-1 h-4 rounded-full bg-canvas">
              <motion.div className="h-4 rounded-full bg-p1" animate={{ width: `${Math.max(1, (Math.log10(n + 1) / Math.log10(total + 1)) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
      <Hint>Bars use a log scale.</Hint>
      <DocNote q={mode === 'job' ? G.jobSide : G.catalogSide} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 36: cost */

export const GLUE_RATE = 0.44
export const glueCost = (dpus: number, hours: number, rate = GLUE_RATE) => Math.round(dpus * hours * rate * 100) / 100
export const timeoutBand = (p95: number) => [2 * p95, 3 * p95] as const

export function GlueCostViz() {
  const [dpus, setDpus] = useState(10)
  const [mins, setMins] = useState(30)
  const [p95, setP95] = useState(15)
  const [lo, hi] = timeoutBand(p95)
  return (
    <Frame title="What a Glue job costs" hint="The rate is the book's illustrative $0.44 per DPU-hour">
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="DPUs" value={dpus} min={2} max={40} onChange={setDpus} />
        <Slider label="Run time (minutes)" value={mins} min={1} max={120} onChange={setMins} />
        <Slider label="p95 run time (minutes)" value={p95} min={5} max={60} onChange={setP95} />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Cost per run" value={`$${glueCost(dpus, mins / 60).toFixed(2)}`} />
        <Stat label="Suggested timeout" value={`${lo}–${hi} min`} tone="var(--color-good)" />
        <Stat label="Default timeout" value="2,880 min" tone="var(--color-bad)" />
      </div>
      <DocNote q={dpus === 10 && mins === 30 ? G.price : [G.price, G.timeout]} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 37: Azure Data Factory */

export const NOTES_ADF = {
  leaves: [37, 'Look at the leaf activities, those with no successors.'],
  skippedLeaf: [37, 'A skipped leaf is replaced by its predecessor.'],
  anyFailed: [37, 'If any leaf (after that replacement) failed, the pipeline failed.'],
  consequence: [37, 'Consequence: a classic "on success → log OK / on failure → log error" pair still reports a failed pipeline when the main activity fails, because one logger is always skipped. Without the skipped branch, a handled failure can report success.'],
  foreach: [37, 'ForEach runs iterations in parallel by default, but sequentially in debug mode, so race conditions can stay hidden during development.'],
  truncate: [37, "The book's example: a pre-copy TRUNCATE on a shared staging table breaks parallel runs. Each run should clean up only its own rows."],
  tumbling: [37, 'Fixed windows from a start date. It also runs past windows, giving backfills.'],
  overlap: [37, 'Prevent overlapping runs with a self-dependency and concurrency 1.'],
  schedule: [37, 'Schedule trigger: wall-clock recurrence. Reusable by many pipelines.'],
} as const satisfies Record<string, DocQuote>
const F = NOTES_ADF

export type ActStatus = 'Succeeded' | 'Failed' | 'Skipped'
/** The note's model of ADFX ch6 §Understand Pipeline Outcome. */
export function pipelineOutcome(edges: Record<string, string[]>, status: Record<string, ActStatus>) {
  const preds = Object.fromEntries(Object.keys(status).map((a) => [a, Object.keys(edges).filter((p) => edges[p].includes(a))]))
  const leaves = Object.keys(status).filter((a) => !edges[a]?.length)
  const effective = new Set<string>()
  const resolve = (a: string) => {
    if (status[a] === 'Skipped') preds[a].forEach(resolve)
    else effective.add(a)
  }
  leaves.forEach(resolve)
  return { leaves, effective: [...effective], outcome: [...effective].some((a) => status[a] === 'Failed') ? 'Failed' : 'Succeeded' }
}

/** Copy, with an optional on-success logger and an optional on-failure logger. */
export function adfRun(copyFails: boolean, hasOk: boolean, hasErr: boolean) {
  const status: Record<string, ActStatus> = { Copy: copyFails ? 'Failed' : 'Succeeded' }
  const edges: Record<string, string[]> = { Copy: [] }
  if (hasOk) (status['Log OK'] = copyFails ? 'Skipped' : 'Succeeded'), edges.Copy.push('Log OK')
  if (hasErr) (status['Log error'] = copyFails ? 'Succeeded' : 'Skipped'), edges.Copy.push('Log error')
  return { status, ...pipelineOutcome(edges, status) }
}
const ACT_TONE: Record<ActStatus, string> = { Succeeded: 'var(--color-good)', Failed: 'var(--color-bad)', Skipped: 'var(--color-muted)' }

export function AdfOutcomeViz() {
  const [fails, setFails] = useState(true)
  const [ok, setOk] = useState(true)
  const [err, setErr] = useState(true)
  const r = adfRun(fails, ok, err)
  return (
    <Frame title="Does the pipeline fail?" hint="Copy, then loggers on success and on failure">
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setFails((f) => !f)} aria-pressed={fails}>Copy {fails ? 'fails' : 'succeeds'}</button>
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setOk((v) => !v)} aria-pressed={ok}>{ok ? 'Remove' : 'Add'} the on-success logger</button>
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setErr((v) => !v)} aria-pressed={err}>{err ? 'Remove' : 'Add'} the on-failure logger</button>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        {Object.entries(r.status).map(([a, st]) => (
          <motion.div key={a} layout className={`rounded-2xl px-4 py-3 text-sm font-semibold text-white ${r.effective.includes(a) ? 'ring-4 ring-ink/30' : ''}`} style={{ background: ACT_TONE[st] }}>
            {a}
            <div className="text-xs font-normal">{st}{r.leaves.includes(a) ? ' · leaf' : ''}{r.effective.includes(a) ? ' · counts' : ''}</div>
          </motion.div>
        ))}
      </div>
      <div className="mt-4">
        <Stat label="Pipeline outcome" value={r.outcome} tone={r.outcome === 'Failed' ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <Hint>A ring marks the activities that decide the outcome.</Hint>
      <DocNote q={fails && ok && err ? F.consequence : fails && err && !ok ? [F.skippedLeaf, F.consequence] : [F.leaves, F.skippedLeaf, F.anyFailed]} />
    </Frame>
  )
}

export type ForEachMode = 'sequential' | 'parallel'
export type Cleanup = 'truncate' | 'own-rows'
type Op = { it: number; step: 'clean' | 'load' | 'copy' }
/** Three iterations, each: clean staging, load its 2 rows, copy its rows to the target. Parallel runs are staggered. */
export function forEachSchedule(mode: ForEachMode): Op[] {
  const its = [1, 2, 3]
  if (mode === 'sequential') return its.flatMap((it) => (['clean', 'load', 'copy'] as const).map((step) => ({ it, step })))
  return [
    { it: 1, step: 'clean' }, { it: 1, step: 'load' }, { it: 2, step: 'clean' }, { it: 2, step: 'load' }, { it: 1, step: 'copy' },
    { it: 3, step: 'clean' }, { it: 3, step: 'load' }, { it: 2, step: 'copy' }, { it: 3, step: 'copy' },
  ]
}
export function forEachRun(mode: ForEachMode, cleanup: Cleanup, upTo = Infinity) {
  let staging: string[] = []
  const target: string[] = []
  forEachSchedule(mode).slice(0, upTo).forEach(({ it, step }) => {
    if (step === 'clean') staging = cleanup === 'truncate' ? [] : staging.filter((r) => !r.startsWith(`${it}`))
    if (step === 'load') staging = [...staging, `${it}a`, `${it}b`]
    if (step === 'copy') target.push(...staging.filter((r) => r.startsWith(`${it}`)))
  })
  return { staging, target }
}

export function AdfForEachViz() {
  const [mode, setMode] = useState<ForEachMode>('parallel')
  const [cleanup, setCleanup] = useState<Cleanup>('truncate')
  const ops = forEachSchedule(mode)
  const [n, setN] = useState(ops.length)
  const r = forEachRun(mode, cleanup, n)
  return (
    <Frame title="ForEach with a shared staging table" hint="Three iterations, two rows each">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Run as" value={mode} onChange={(m) => { setMode(m); setN(9) }} options={[{ value: 'sequential', label: 'Debug (sequential)' }, { value: 'parallel', label: 'Triggered (parallel)' }]} />
        <Seg label="Pre-copy cleanup" value={cleanup} onChange={setCleanup} options={[{ value: 'truncate', label: 'TRUNCATE staging' }, { value: 'own-rows', label: 'Delete only own rows' }]} />
      </div>
      <Slider label="Steps run" value={n} min={0} max={ops.length} onChange={setN} />
      <ol className="mt-3 flex flex-wrap gap-1.5 text-xs">
        {ops.map((o, i) => (
          <li key={i} className={`rounded-md px-2 py-1 font-mono ${i < n ? 'bg-ink text-white' : 'bg-canvas text-muted'}`}>it{o.it} {o.step}</li>
        ))}
      </ol>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">staging</div>
          <MiniTable columns={['row']} rows={r.staging.map((x) => [x])} />
        </div>
        <div className={`rounded-2xl p-3 ${n === ops.length && r.target.length < 6 ? 'bg-bad/10' : 'bg-canvas'}`}>
          <div className="mb-2 text-sm font-semibold">target ({r.target.length} of 6 rows)</div>
          <MiniTable columns={['row']} rows={r.target.map((x) => [x])} />
        </div>
      </div>
      <DocNote q={mode === 'sequential' ? F.foreach : cleanup === 'truncate' ? F.truncate : [F.truncate]} />
    </Frame>
  )
}

/** Tumbling windows from a start 4 days ago: the wave in which each window runs. */
export function tumblingWaves(windows: number, concurrency: number, selfDependency: boolean) {
  return Array.from({ length: windows }, (_, w) => (selfDependency ? w : Math.floor(w / concurrency)))
}

export function AdfTumblingViz() {
  const [conc, setConc] = useState(2)
  const [selfDep, setSelfDep] = useState(false)
  const [kind, setKind] = useState<'tumbling' | 'schedule'>('tumbling')
  const waves = kind === 'schedule' ? [0] : tumblingWaves(4, conc, selfDep)
  const overlap = kind === 'tumbling' && new Set(waves).size < waves.length
  return (
    <Frame title="Tumbling window vs schedule trigger" hint="Start date: 4 days ago, daily windows">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Trigger" value={kind} onChange={setKind} options={[{ value: 'tumbling', label: 'Tumbling window' }, { value: 'schedule', label: 'Schedule' }]} />
        {kind === 'tumbling' && (
          <>
            <Slider label="Concurrency" value={conc} min={1} max={4} onChange={setConc} />
            <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setSelfDep((s) => !s)} aria-pressed={selfDep}>Self-dependency: {selfDep ? 'on' : 'off'}</button>
          </>
        )}
      </div>
      <div className="mt-5 space-y-2">
        {waves.map((wave, w) => (
          <div key={`${kind}-${w}`} className="flex items-center gap-3">
            <span className="w-28 shrink-0 font-mono text-xs text-muted">{kind === 'schedule' ? 'next run' : `day −${4 - w} window`}</span>
            <div className="relative h-7 flex-1 rounded-lg bg-canvas">
              <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: wave * 0.25 }} className="absolute top-0 h-7 rounded-lg bg-p1/60 px-2 text-xs leading-7 text-white" style={{ left: `${wave * 24}%`, width: '22%' }}>
                run {kind === 'schedule' ? '' : `wave ${wave + 1}`}
              </motion.div>
            </div>
          </div>
        ))}
      </div>
      <Hint>{kind === 'schedule' ? 'A schedule trigger only fires at its next wall-clock time.' : overlap ? 'Some windows run at the same time.' : 'Windows run one after another.'}</Hint>
      <DocNote q={kind === 'schedule' ? F.schedule : overlap ? [F.tumbling, F.overlap] : F.tumbling} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 38: Azure DevOps */

export const NOTES_ADO = {
  hierarchy: [38, 'Pipeline hierarchy: pipeline → stages → jobs → steps.'],
  stage: [38, 'A stage groups jobs. You can rerun just the failed jobs of a stage instead of the whole pipeline.'],
  job: [38, 'A job is steps run on one agent, so different jobs can use different operating systems.'],
  step: [38, 'A step is the smallest unit: a task (prebuilt) or a script (CLI, PowerShell, Bash).'],
  trigger: [38, 'A trigger starts a run, e.g. a push to main.'],
  neverStarts: [38, 'Pipeline never starts: wrong branch filter in the YAML, or the trigger is disabled.'],
  queued: [38, 'Job stuck "queued": no free agent, not enough parallel jobs, or unmet agent demands.'],
  hosted: [38, 'Microsoft-hosted agents are modest: 2 vCPU / 7 GB RAM / 14 GB SSD on Linux and Windows, 3 vCPU / 14 GB / 14 GB on macOS.'],
  selfHosted: [38, 'Use self-hosted agents for heavy or incremental builds, since their filesystem persists between builds.'],
} as const satisfies Record<string, DocQuote>
const D = NOTES_ADO

export type JobState = 'Succeeded' | 'Failed' | 'Skipped' | 'Not run'
/** The example pipeline: build (tests on Linux and Windows, then a wheel) → deploy_dev. */
export const ADO_PIPELINE = [
  { stage: 'build', jobs: [{ job: 'test_linux', os: 'ubuntu-latest' }, { job: 'test_windows', os: 'windows-latest' }, { job: 'build_wheel', os: 'ubuntu-latest' }] },
  { stage: 'deploy_dev', dependsOn: 'build', jobs: [{ job: 'deploy', os: 'ubuntu-latest' }] },
] as const

/** Run once with `failing` jobs failing; optionally rerun only the failed jobs of build after a fix. */
export function adoRun(branch: string, include: string[], failing: string[], rerunFailed: boolean) {
  if (!include.includes(branch)) return { started: false, jobs: {} as Record<string, JobState>, reran: [] as string[] }
  const jobs: Record<string, JobState> = {}
  const build = ADO_PIPELINE[0].jobs.map((j) => j.job)
  build.forEach((j) => (jobs[j] = failing.includes(j) ? 'Failed' : 'Succeeded'))
  const reran = rerunFailed ? build.filter((j) => jobs[j] === 'Failed') : []
  reran.forEach((j) => (jobs[j] = 'Succeeded'))
  jobs.deploy = build.every((j) => jobs[j] === 'Succeeded') ? 'Succeeded' : 'Skipped'
  return { started: true, jobs, reran }
}
const JOB_TONE: Record<JobState, string> = { Succeeded: 'var(--color-good)', Failed: 'var(--color-bad)', Skipped: 'var(--color-muted)', 'Not run': 'var(--color-line)' }

export function AdoPipelineViz() {
  const [branch, setBranch] = useState('main')
  const [fail, setFail] = useState(true)
  const [rerun, setRerun] = useState(false)
  const r = adoRun(branch, ['main'], fail ? ['test_windows'] : [], rerun)
  return (
    <Frame title="One run of azure-pipelines.yml" hint="trigger: branches include [main]">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Push to" value={branch} onChange={(b) => { setBranch(b); setRerun(false) }} options={[{ value: 'main', label: 'main' }, { value: 'feature/x', label: 'feature/x' }]} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => { setFail((f) => !f); setRerun(false) }} aria-pressed={fail}>test_windows {fail ? 'fails' : 'passes'}</button>
        <button className="btn btn-primary !py-1.5 text-sm" disabled={!r.started || !fail || rerun} onClick={() => setRerun(true)}>Fix and rerun failed jobs</button>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {ADO_PIPELINE.map((s) => (
          <div key={s.stage} className="rounded-2xl bg-canvas p-3">
            <div className="mb-2 text-sm font-semibold">stage: {s.stage}{'dependsOn' in s ? ` (dependsOn: ${s.dependsOn})` : ''}</div>
            <div className="space-y-1.5">
              {s.jobs.map((j) => {
                const st: JobState = r.started ? r.jobs[j.job] : 'Not run'
                return (
                  <motion.div key={j.job} layout className="flex items-center justify-between rounded-lg px-3 py-1.5 text-xs text-white" style={{ background: JOB_TONE[st], color: st === 'Not run' ? 'var(--color-ink)' : undefined }}>
                    <span className="font-mono">job: {j.job}</span>
                    <span>{j.os} · {st}{r.reran.includes(j.job) ? ' (rerun)' : ''}</span>
                  </motion.div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <DocNote q={!r.started ? D.neverStarts : rerun ? D.stage : fail ? [D.hierarchy, D.job] : [D.trigger, D.step]} />
    </Frame>
  )
}

/** Minutes until each of `jobs` one-minute jobs starts, with `parallel` agents; null means queued forever (unmet demand). */
export function adoQueue(jobs: number, parallel: number, unmetDemand = 0) {
  return Array.from({ length: jobs }, (_, i) => (i >= jobs - unmetDemand ? null : Math.floor(i / Math.max(1, parallel))))
}

export function AdoQueueViz() {
  const [jobs, setJobs] = useState(6)
  const [parallel, setParallel] = useState(1)
  const [demand, setDemand] = useState(false)
  const starts = adoQueue(jobs, parallel, demand ? 1 : 0)
  const waits = starts.filter((s) => s !== null && s > 0).length
  return (
    <Frame title="Why is my job queued?" hint="Every job takes one minute">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Jobs in the run" value={jobs} min={1} max={8} onChange={setJobs} />
        <Slider label="Parallel jobs" value={parallel} min={1} max={4} onChange={setParallel} />
      </div>
      <button className="btn btn-ghost mt-3 !py-1.5 text-sm" onClick={() => setDemand((d) => !d)} aria-pressed={demand}>
        Last job demands a capability no agent has: {demand ? 'yes' : 'no'}
      </button>
      <div className="mt-4 space-y-1.5">
        {starts.map((s, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-14 shrink-0 font-mono text-xs text-muted">job {i + 1}</span>
            <div className="relative h-6 flex-1 rounded-lg bg-canvas">
              {s === null ? (
                <span className="absolute inset-0 flex items-center px-2 text-xs text-bad">queued: no matching agent</span>
              ) : (
                <motion.div animate={{ left: `${(s / 8) * 100}%` }} className="absolute top-0 h-6 rounded-lg bg-p1 px-2 text-xs leading-6 text-white" style={{ width: `${100 / 8}%` }}>{s}m</motion.div>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Jobs that had to wait" value={String(waits)} tone={waits ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Hosted Linux agent" value="2 vCPU / 7 GB" />
      </div>
      <DocNote q={demand || waits ? D.queued : [D.hosted, D.selfHosted]} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 39: Kubernetes */

export const NOTES_K8S = {
  cpu: [39, 'CPU is compressible. Over-use is throttled.'],
  memory: [39, "Memory is incompressible. Over the limit, the container is killed, because there's no way to ask a process to give memory back."],
  bestEffort: [39, 'Best-Effort: no requests or limits. Killed first.'],
  burstable: [39, 'Burstable: limits greater than requests. Killed next.'],
  guaranteed: [39, 'Guaranteed: requests equal limits.'],
  recMem: [39, 'Memory: set requests equal to limits.'],
  recCpu: [39, 'CPU: set requests but no limits, so containers can use spare CPU instead of being throttled.'],
  rolling: [39, 'RollingUpdate: tuned with maxUnavailable (how much capacity may be missing) and maxSurge (how many extra Pods may exist). Both accept an absolute number or a percentage of desired replicas.'],
  kurExample: [39, "KUR's example: 4 replicas with maxUnavailable: 50% finishes in four steps but runs at half capacity at times."],
  recreate: [39, 'Recreate: stop everything, then start the new version. Causes downtime.'],
  allow: [39, 'Allow (the default) lets runs overlap.'],
  forbid: [39, 'Forbid skips the new run while one is still going.'],
  replace: [39, 'Replace cancels the running one.'],
} as const satisfies Record<string, DocQuote>
const K = NOTES_K8S

export type Res = { cpuReq?: number; cpuLim?: number; memReq?: number; memLim?: number }
export type Qos = 'BestEffort' | 'Burstable' | 'Guaranteed'
/** The note's single-container QoS rule (KP ch2). */
export function qosClass(r: Res): Qos {
  const vals = [r.cpuReq, r.cpuLim, r.memReq, r.memLim]
  if (vals.every((v) => v === undefined)) return 'BestEffort'
  if (r.cpuLim !== undefined && r.memLim !== undefined && (r.cpuReq ?? r.cpuLim) === r.cpuLim && (r.memReq ?? r.memLim) === r.memLim) return 'Guaranteed'
  return 'Burstable'
}
const QOS_RANK: Record<Qos, number> = { BestEffort: 0, Burstable: 1, Guaranteed: 2 }
/** Under node memory pressure, the order the books give: Best-Effort first, then Burstable, Guaranteed last. */
export const evictionOrder = (pods: [string, Res][]) => [...pods].sort((a, b) => QOS_RANK[qosClass(a[1])] - QOS_RANK[qosClass(b[1])]).map(([n]) => n)
/** What happens when a container uses `use` of a resource with limit `lim`. */
export const overLimit = (kind: 'cpu' | 'memory', use: number, lim?: number) => (lim === undefined || use <= lim ? 'runs' : kind === 'cpu' ? 'throttled' : 'killed')

export const QOS_SHAPES: Record<string, Res> = {
  'no requests or limits': {},
  'KP: mem req = lim, CPU req only': { cpuReq: 0.5, memReq: 2, memLim: 2 },
  'requests = limits': { cpuReq: 1, cpuLim: 1, memReq: 2, memLim: 2 },
  'limits > requests': { cpuReq: 0.5, cpuLim: 1, memReq: 1, memLim: 2 },
}

export function K8sQosViz() {
  const names = Object.keys(QOS_SHAPES)
  const [pick, setPick] = useState(names[1])
  const [mem, setMem] = useState(1.5)
  const [cpu, setCpu] = useState(1.5)
  const res = QOS_SHAPES[pick]
  const q = qosClass(res)
  const pods: [string, Res][] = names.map((n) => [n, QOS_SHAPES[n]])
  const order = evictionOrder(pods)
  return (
    <Frame title="Requests, limits and QoS" hint="Pick a resource shape for the etl container">
      <Seg label="Resources" value={pick} onChange={setPick} options={names.map((n) => ({ value: n, label: n }))} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Slider label="Memory the job uses (GiB)" value={mem} min={0.5} max={3} step={0.5} onChange={setMem} />
        <Slider label="CPU the job wants (cores)" value={cpu} min={0.5} max={2} step={0.5} onChange={setCpu} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="QoS class" value={q} />
        <Stat label="CPU" value={overLimit('cpu', cpu, res.cpuLim)} tone={overLimit('cpu', cpu, res.cpuLim) === 'runs' ? 'var(--color-good)' : 'var(--color-p3)'} />
        <Stat label="Memory" value={overLimit('memory', mem, res.memLim)} tone={overLimit('memory', mem, res.memLim) === 'killed' ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>
      <div className="mt-4 text-sm font-semibold">Node runs out of memory: who goes first?</div>
      <ol className="mt-2 flex flex-wrap gap-2 text-xs">
        {order.map((n, i) => (
          <motion.li layout key={n} className={`rounded-lg px-2 py-1 ${n === pick ? 'bg-ink text-white' : 'bg-canvas'}`}>{i + 1}. {n} ({qosClass(QOS_SHAPES[n])})</motion.li>
        ))}
      </ol>
      <DocNote q={overLimit('memory', mem, res.memLim) === 'killed' ? K.memory : overLimit('cpu', cpu, res.cpuLim) === 'throttled' ? [K.cpu, K.recCpu] : q === 'BestEffort' ? K.bestEffort : q === 'Guaranteed' ? K.guaranteed : pick.startsWith('KP') ? [K.recMem, K.recCpu] : K.burstable} />
    </Frame>
  )
}

/** Pod counts at each step of a rollout, one action per step: add new Pods while under the surge cap, otherwise remove old ones down to the availability floor. */
export function rolloutSteps(replicas: number, maxUnavailable: number, maxSurge: number, strategy: 'RollingUpdate' | 'Recreate' = 'RollingUpdate') {
  if (strategy === 'Recreate') return [{ old: replicas, new: 0 }, { old: 0, new: 0 }, { old: 0, new: replicas }]
  const minAvail = replicas - maxUnavailable
  const maxTotal = replicas + maxSurge
  const steps = [{ old: replicas, new: 0 }]
  let old = replicas, nw = 0
  while ((old > 0 || nw < replicas) && steps.length < 40) {
    const total = old + nw
    if (nw < replicas && total < maxTotal) nw += Math.min(replicas - nw, maxTotal - total)
    else {
      const rm = Math.min(old, total - minAvail)
      if (rm <= 0) break
      old -= rm
    }
    steps.push({ old, new: nw })
  }
  return steps
}

export function K8sRolloutViz() {
  const [strategy, setStrategy] = useState<'RollingUpdate' | 'Recreate'>('RollingUpdate')
  const [unavail, setUnavail] = useState(2)
  const [surge, setSurge] = useState(0)
  const ok = unavail > 0 || surge > 0
  const steps = rolloutSteps(4, unavail, surge, strategy)
  const [i, setI] = useState(0)
  const at = steps[Math.min(i, steps.length - 1)]
  const minCap = Math.min(...steps.map((s) => s.old + s.new))
  return (
    <Frame title="Rolling out 4 replicas" hint="Each square is a Pod; v2 Pods are filled">
      <Seg label="Strategy" value={strategy} onChange={(s) => { setStrategy(s); setI(0) }} options={[{ value: 'RollingUpdate', label: 'RollingUpdate' }, { value: 'Recreate', label: 'Recreate' }]} />
      {strategy === 'RollingUpdate' && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Slider label="maxUnavailable" value={unavail} min={0} max={4} onChange={(v) => { setUnavail(v); setI(0) }} format={(v) => `${v} (${v * 25}%)`} />
          <Slider label="maxSurge" value={surge} min={0} max={4} onChange={(v) => { setSurge(v); setI(0) }} />
        </div>
      )}
      {!ok && strategy === 'RollingUpdate' ? (
        <Hint>With both at 0 the rollout can neither add nor remove a Pod.</Hint>
      ) : (
        <>
          <Slider label="Step" value={Math.min(i, steps.length - 1)} min={0} max={steps.length - 1} onChange={setI} format={(v) => `${v} of ${steps.length - 1}`} />
          <div className="mt-3 flex min-h-12 flex-wrap gap-2">
            {Array.from({ length: at.old }, (_, k) => <motion.span layout key={`o${k}`} className="grid h-10 w-10 place-items-center rounded-lg text-xs ring-2 ring-p1">v1</motion.span>)}
            {Array.from({ length: at.new }, (_, k) => <motion.span layout key={`n${k}`} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="grid h-10 w-10 place-items-center rounded-lg bg-p1 text-xs text-white">v2</motion.span>)}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="Pods serving now" value={`${at.old + at.new} of 4`} />
            <Stat label="Lowest during rollout" value={`${minCap} of 4`} tone={minCap < 4 ? 'var(--color-bad)' : 'var(--color-good)'} />
          </div>
        </>
      )}
      <DocNote q={strategy === 'Recreate' ? K.recreate : unavail === 2 && surge === 0 ? K.kurExample : K.rolling} />
    </Frame>
  )
}

export type CronPolicy = 'Allow' | 'Forbid' | 'Replace'
/** Hourly schedule over `ticks` hours; each run takes `minutes`. Returns what happened at each tick and the peak overlap. */
export function cronRuns(policy: CronPolicy, minutes: number, ticks = 5) {
  let running: { start: number; end: number }[] = []
  const events: ('started' | 'skipped' | 'replaced')[] = []
  let peak = 0
  for (let t = 0; t < ticks; t++) {
    const now = t * 60
    running = running.filter((r) => r.end > now)
    if (running.length && policy === 'Forbid') events.push('skipped')
    else {
      if (running.length && policy === 'Replace') (running = []), events.push('replaced')
      else events.push('started')
      running.push({ start: now, end: now + minutes })
    }
    peak = Math.max(peak, running.length)
  }
  return { events, peak }
}

export function K8sCronJobViz() {
  const [policy, setPolicy] = useState<CronPolicy>('Allow')
  const [mins, setMins] = useState(90)
  const r = cronRuns(policy, mins)
  return (
    <Frame title="CronJob concurrencyPolicy" hint={`schedule: "0 * * * *" · each run takes ${mins} min`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Seg label="concurrencyPolicy" value={policy} onChange={setPolicy} options={(['Allow', 'Forbid', 'Replace'] as const).map((p) => ({ value: p, label: p }))} />
        <Slider label="Run time (minutes)" value={mins} min={30} max={150} step={15} onChange={setMins} />
      </div>
      <div className="mt-4 grid grid-cols-5 gap-2">
        {r.events.map((e, t) => (
          <motion.div key={`${policy}-${mins}-${t}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: t * 0.08 }} className={`rounded-xl p-2 text-center text-xs ${e === 'skipped' ? 'bg-canvas text-muted' : e === 'replaced' ? 'bg-p3 text-white' : 'bg-p1 text-white'}`}>
            <div className="font-mono">{String(t).padStart(2, '0')}:00</div>
            <div className="font-semibold">{e}</div>
          </motion.div>
        ))}
      </div>
      <div className="mt-4"><Stat label="Most runs at once" value={String(r.peak)} tone={r.peak > 1 ? 'var(--color-bad)' : 'var(--color-good)'} /></div>
      <DocNote q={policy === 'Allow' ? K.allow : policy === 'Forbid' ? K.forbid : K.replace} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 40: Terraform */

export const NOTES_TF = {
  count: [40, 'count makes an array of resources addressed by index.'],
  countTrap: [40, 'If you remove an item from the middle of the list, Terraform deletes every resource after it and re-creates them, because their indexes shifted.'],
  forEach: [40, 'for_each makes a map keyed by value. Removing one item touches only that item.'],
  locking: [40, 'Locking, otherwise concurrent apply runs race and corrupt state.'],
  shared: [40, 'Shared storage so everyone sees the same state.'],
  stateMaps: [40, 'Terraform records what it created in terraform.tfstate: JSON mapping config resources to real IDs.'],
  inState: [40, 'Whatever method you use, secrets passed to resources end up in plain text in the state file and in saved plan files (terraform plan -out).'],
  sensitive: [40, 'sensitive = true on a variable hides it from Terraform output (TFCB 7.1). It does not remove it from state, per TFUR ch6.'],
  supply: [40, 'Supply them through environment variables, encrypted files (KMS and similar), or a secret store (Vault, AWS Secrets Manager).'],
} as const satisfies Record<string, DocQuote>
const T = NOTES_TF

export const TF_USERS = ['neo', 'trinity', 'morpheus']
export const tfAddresses = (names: string[], mode: 'count' | 'for_each'): Record<string, string> =>
  Object.fromEntries(names.map((n, i) => [mode === 'count' ? `aws_iam_user.example[${i}]` : `aws_iam_user.example["${n}"]`, n]))
/** The note's plan model: a changed name at the same address is a replacement. */
export function tfPlan(before: Record<string, string>, after: Record<string, string>) {
  const changes: [string, string][] = []
  for (const addr of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!(addr in after)) changes.push(['destroy', addr])
    else if (!(addr in before)) changes.push(['create', addr])
    else if (before[addr] !== after[addr]) changes.push(['replace', addr])
  }
  return changes.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
}

export function TfCountViz() {
  const [mode, setMode] = useState<'count' | 'for_each'>('count')
  const [removed, setRemoved] = useState<string | null>('trinity')
  const after = TF_USERS.filter((n) => n !== removed)
  const before = tfAddresses(TF_USERS, mode)
  const aft = tfAddresses(after, mode)
  const changes = tfPlan(before, aft)
  const tone: Record<string, string> = { destroy: 'bg-bad text-white', replace: 'bg-p3 text-white', create: 'bg-good text-white' }
  return (
    <Frame title="count vs for_each" hint="Remove one IAM user from var.user_names">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Loop with" value={mode} onChange={setMode} options={[{ value: 'count', label: 'count' }, { value: 'for_each', label: 'for_each' }]} />
        <Seg label="Remove" value={removed ?? 'none'} onChange={(v) => setRemoved(v === 'none' ? null : v)} options={[{ value: 'none', label: 'nobody' }, ...TF_USERS.map((u) => ({ value: u, label: u }))]} />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">State after the change</div>
          <MiniTable columns={['address', 'name']} rows={Object.entries(aft)} />
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">terraform plan</div>
          {changes.length ? (
            <ul className="space-y-1.5">
              {changes.map(([op, addr]) => (
                <motion.li key={`${mode}-${op}-${addr}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className={`rounded-lg px-2 py-1 font-mono text-xs ${tone[op]}`}>{op} {addr}</motion.li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No changes.</p>}
        </div>
      </div>
      <DocNote q={!removed ? (mode === 'count' ? T.count : T.forEach) : mode === 'count' ? T.countTrap : T.forEach} />
    </Frame>
  )
}

/** Two applies, A then B, each reads the state serial, adds its resource and writes serial+1. Without a lock B reads before A writes. */
export function tfApplies(locking: boolean) {
  const log: string[] = []
  let state = { serial: 1, resources: ['vpc'] }
  if (locking) {
    for (const [who, res] of [['A', 'bucket'], ['B', 'queue']] as const) {
      log.push(`${who} takes the lock and reads serial ${state.serial}`)
      state = { serial: state.serial + 1, resources: [...state.resources, res] }
      log.push(`${who} writes serial ${state.serial}`)
    }
    if (locking) log.splice(2, 0, 'B waits for the lock')
  } else {
    const a = { ...state }, b = { ...state }
    log.push(`A reads serial ${a.serial}`, `B reads serial ${b.serial}`)
    state = { serial: a.serial + 1, resources: [...a.resources, 'bucket'] }
    log.push(`A writes serial ${state.serial}`)
    state = { serial: b.serial + 1, resources: [...b.resources, 'queue'] }
    log.push(`B writes serial ${state.serial}: A's bucket is gone from state`)
  }
  return { log, state }
}

export function TfLockViz() {
  const [locking, setLocking] = useState(false)
  const r = tfApplies(locking)
  const [n, setN] = useState(r.log.length)
  return (
    <Frame title="Two applies at once" hint="A adds a bucket, B adds a queue. A simple model of the race: a lost update">
      <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => { setLocking((l) => !l); setN(9) }} aria-pressed={locking}>State locking: {locking ? 'on' : 'off'}</button>
      <Slider label="Events" value={Math.min(n, r.log.length)} min={0} max={r.log.length} onChange={setN} />
      <ol className="mt-2 space-y-1.5">
        {r.log.slice(0, n).map((l, i) => (
          <motion.li key={`${locking}-${i}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`rounded-lg px-3 py-1.5 font-mono text-xs ${l.includes('gone') ? 'bg-bad text-white' : 'bg-canvas'}`}>{l}</motion.li>
        ))}
      </ol>
      {n >= r.log.length && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Stat label="Resources in state" value={r.state.resources.join(', ')} />
          <Stat label="Really created" value="vpc, bucket, queue" tone={r.state.resources.length < 3 ? 'var(--color-bad)' : 'var(--color-good)'} />
        </div>
      )}
      <DocNote q={locking ? [T.shared, T.locking] : [T.locking, T.stateMaps]} />
    </Frame>
  )
}

export type SecretSource = 'hard-coded' | 'env var' | 'Vault'
/** Where the password appears after apply, by how it was supplied and whether the variable is sensitive. */
export function secretExposure(source: SecretSource, sensitive: boolean) {
  return { tfFiles: source === 'hard-coded', cliOutput: !sensitive, stateFile: true, planFile: true }
}

export function TfSecretsViz() {
  const [source, setSource] = useState<SecretSource>('Vault')
  const [sensitive, setSensitive] = useState(true)
  const e = secretExposure(source, sensitive)
  const places: [string, boolean][] = [['.tf files in Git', e.tfFiles], ['terraform apply output', e.cliOutput], ['terraform.tfstate', e.stateFile], ['saved plan (plan -out)', e.planFile]]
  return (
    <Frame title="Where does the database password end up?" hint="aws_db_instance with password = var.db_password">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Supplied by" value={source} onChange={setSource} options={(['hard-coded', 'env var', 'Vault'] as const).map((s) => ({ value: s, label: s }))} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setSensitive((s) => !s)} aria-pressed={sensitive}>sensitive = {String(sensitive)}</button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {places.map(([p, leaked]) => (
          <motion.div key={p} layout className={`rounded-2xl p-3 text-sm ${leaked ? 'bg-bad/10 ring-2 ring-bad' : 'bg-canvas'}`}>
            <div className="font-semibold">{p}</div>
            <div className="mt-1 font-mono text-xs">{leaked ? 'from-vault-123' : p.includes('output') ? '(sensitive value)' : 'not here'}</div>
          </motion.div>
        ))}
      </div>
      <DocNote q={source === 'hard-coded' ? [T.supply, T.inState] : sensitive ? T.sensitive : T.inState} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 41: AI for data engineering */

export const NOTES_AI = {
  rrf: [41, 'Merge separate rankings with reciprocal rank fusion (RRF): score(D) = Σᵢ 1/(k + rᵢ(D)). A typical k is 60.'],
  hybrid: [41, 'Combine the two, often as a cheap candidate fetch followed by a precise rerank.'],
  blur: [41, 'Can blur exact keywords such as error codes or product names.'],
  overlap: [41, 'Keeps boundary context, e.g. 2,048-character chunks with about 20 characters of overlap.'],
  wife: [41, 'The book\'s example: "I left my wife a note" split into "I left my wife" / "a note" loses the meaning.'],
  limits: [41, "Chunks must fit both the generator's and the embedding model's context limits."],
  writes: [41, 'Write actions (SQL that changes data, emails, payments) need tight controls.'],
  readOnly: [41, 'the generated SQL runs on a read-only connection, so a write is refused by the database itself.'],
  injection: [41, 'Natural-language access to databases is an injection risk, so screen with guardrails.'],
} as const satisfies Record<string, DocQuote>
const A = NOTES_AI

export const RRF_LISTS = { bm25: ['EADDRNOTAVAIL-runbook', 'network-faq', 'ports-guide'], dense: ['network-faq', 'ports-guide', 'EADDRNOTAVAIL-runbook'] }
/** RRF exactly as the note's block: rank starts at 1. Ties keep first-seen order. */
export function rrf(rankings: string[][], k = 60) {
  const scores = new Map<string, number>()
  rankings.forEach((r) => r.forEach((d, i) => scores.set(d, (scores.get(d) ?? 0) + 1 / (k + i + 1))))
  return [...scores.entries()].sort((a, b) => b[1] - a[1])
}

export function AiRrfViz() {
  const [k, setK] = useState(60)
  const [use, setUse] = useState<'both' | 'bm25' | 'dense'>('both')
  const lists = use === 'both' ? [RRF_LISTS.bm25, RRF_LISTS.dense] : [RRF_LISTS[use]]
  const fused = rrf(lists, k)
  const top = fused[0][1]
  return (
    <Frame title="Reciprocal rank fusion" hint='Query: "EADDRNOTAVAIL when binding a port"'>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Retrievers" value={use} onChange={setUse} options={[{ value: 'both', label: 'BM25 + dense' }, { value: 'bm25', label: 'BM25 only' }, { value: 'dense', label: 'Dense only' }]} />
        <Seg label="k" value={String(k)} onChange={(v) => setK(Number(v))} options={[0, 1, 60].map((n) => ({ value: String(n), label: `k = ${n}` }))} />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {(['bm25', 'dense'] as const).map((name) => (
          <div key={name} className={`rounded-2xl p-3 ${use === 'both' || use === name ? 'bg-canvas' : 'bg-canvas opacity-40'}`}>
            <div className="mb-2 text-sm font-semibold">{name === 'bm25' ? 'BM25 (terms)' : 'Dense (embeddings)'}</div>
            <ol className="space-y-1 font-mono text-xs">{RRF_LISTS[name].map((d, i) => <li key={d}>{i + 1}. {d}</li>)}</ol>
          </div>
        ))}
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Fused</div>
          <ol className="space-y-1.5">
            {fused.map(([d, s]) => (
              <motion.li layout key={d} className="text-xs">
                <div className="flex justify-between font-mono"><span>{d}</span><span>{s.toFixed(4)}</span></div>
                <motion.div className="mt-0.5 h-2 rounded-full bg-p1" animate={{ width: `${(s / top) * 100}%` }} />
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
      <DocNote q={use === 'dense' ? A.blur : use === 'both' ? [A.rrf, A.hybrid] : A.rrf} />
    </Frame>
  )
}

/** The note's chunker: fixed-size character windows that step by size - overlap. */
export function chunkText(text: string, size: number, overlap: number) {
  if (overlap < 0 || overlap >= size) throw new Error('overlap must be in [0, size)')
  const step = size - overlap
  const out: string[] = []
  for (let i = 0; i < Math.max(text.length - overlap, 1); i += step) out.push(text.slice(i, i + size))
  return out
}
export const CHUNK_TEXT = 'I left my wife a note'

export function AiChunkViz() {
  const [size, setSize] = useState(14)
  const [overlap, setOverlap] = useState(0)
  const ov = Math.min(overlap, size - 1)
  const chunks = chunkText(CHUNK_TEXT, size, ov)
  const kept = chunks.some((c) => c.includes('wife a note'))
  return (
    <Frame title="Chunking with overlap" hint={`"${CHUNK_TEXT}"`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Chunk size (characters)" value={size} min={6} max={21} onChange={setSize} />
        <Slider label="Overlap (characters)" value={ov} min={0} max={size - 1} onChange={setOverlap} />
      </div>
      <div className="mt-4 space-y-1.5">
        {chunks.map((c, i) => (
          <motion.div key={`${size}-${ov}-${i}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="font-mono text-sm">
            <span style={{ marginLeft: `${i * (size - ov) * 0.6}em` }} className={`inline-block rounded-md px-2 py-0.5 whitespace-pre ${c.includes('wife a note') ? 'bg-good text-white' : 'bg-canvas'}`}>{c}</span>
          </motion.div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Chunks to embed" value={String(chunks.length)} />
        <Stat label='"wife a note" kept together' value={kept ? 'yes' : 'no'} tone={kept ? 'var(--color-good)' : 'var(--color-bad)'} />
      </div>
      <DocNote q={kept ? (ov > 0 ? A.overlap : A.limits) : A.wife} />
    </Frame>
  )
}

export const GENERATED_SQL = {
  answer: "SELECT SUM(units) FROM sales WHERE product = 'Fruity Fedora'",
  injected: 'DROP TABLE sales',
  update: "UPDATE sales SET units = 0 WHERE product = 'Purr & Shake'",
}
const WRITE_WORDS = /^\s*(insert|update|delete|drop|create|alter|truncate|merge|copy|attach)\b/i
/** A model of the note's verified DuckDB block: on a read-only connection any write is refused. */
export function runGenerated(sql: string, readOnly: boolean) {
  const write = WRITE_WORDS.test(sql)
  if (write && readOnly) return { ok: false, result: 'Error: the database refused the write (read-only connection)', rowsLeft: 3 }
  if (/^\s*drop/i.test(sql)) return { ok: true, result: 'table dropped', rowsLeft: 0 }
  if (write) return { ok: true, result: '1 row changed', rowsLeft: 3 }
  return { ok: true, result: '4', rowsLeft: 3 }
}

export function AiSqlGuardViz() {
  const [pick, setPick] = useState<keyof typeof GENERATED_SQL>('injected')
  const [ro, setRo] = useState(true)
  const r = runGenerated(GENERATED_SQL[pick], ro)
  return (
    <Frame title="A guard that doesn't depend on the model" hint='Question: "How many Fruity Fedoras were sold?"'>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="The model generated" value={pick} onChange={setPick} options={[{ value: 'answer', label: 'the right SELECT' }, { value: 'injected', label: 'an injected DROP' }, { value: 'update', label: 'a hallucinated UPDATE' }]} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setRo((v) => !v)} aria-pressed={ro}>Connection: {ro ? 'read-only' : 'read-write'}</button>
      </div>
      <pre className="mt-4 overflow-x-auto rounded-xl bg-ink p-3 text-xs text-white">{GENERATED_SQL[pick]}</pre>
      <motion.div key={`${pick}-${ro}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`mt-3 rounded-xl p-3 text-sm ${r.result.startsWith('Error') ? 'bg-good/10' : r.rowsLeft === 0 || r.result.includes('changed') ? 'bg-bad/10' : 'bg-canvas'}`}>
        {r.result}
      </motion.div>
      <div className="mt-3"><Stat label="Rows left in sales" value={String(r.rowsLeft)} tone={r.rowsLeft ? 'var(--color-good)' : 'var(--color-bad)'} /></div>
      <DocNote q={ro ? A.readOnly : pick === 'answer' ? A.injection : [A.writes, A.injection]} />
    </Frame>
  )
}
