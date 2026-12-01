import { motion } from 'framer-motion'
import { AlertTriangle, ArrowRight, Cpu, Database, HardDrive, Lightbulb, Pause, Play, Server, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { moduleByNum } from '../../content'
import { fmtMB, type TwinJob, type TwinReport, type TwinStage } from '../../lib/engine/twin'
import { pcolor } from '../ui'

const KIND = {
  scan: { label: 'scan', color: 'var(--color-p1)' },
  shuffle: { label: 'shuffle read', color: 'var(--color-p2)' },
  broadcast: { label: 'broadcast', color: 'var(--color-p3)' },
  cache: { label: 'from cache', color: 'var(--color-p5)' },
}
const secs = (s: number) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(s < 10 ? 2 : 1)} s`)

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-xl bg-canvas px-3 py-2">
      <div className="text-[0.7rem] text-muted">{label}</div>
      <div className="font-display text-lg font-bold tabular-nums" style={{ color: tone }}>
        {value}
      </div>
    </div>
  )
}

function StageDag({ job, stageColor }: { job: TwinJob; stageColor: (id: number) => string }) {
  const depth = new Map<number, number>()
  const byId = new Map(job.stages.map((s) => [s.id, s]))
  const d = (s: TwinStage): number => {
    if (depth.has(s.id)) return depth.get(s.id)!
    const v = s.parents.length ? 1 + Math.max(...s.parents.map((p) => (byId.get(p) ? d(byId.get(p)!) : 0))) : 0
    depth.set(s.id, v)
    return v
  }
  job.stages.forEach(d)
  const cols = Math.max(0, ...depth.values()) + 1
  return (
    <div className="flex items-stretch gap-2 overflow-x-auto pb-2">
      {Array.from({ length: cols }, (_, c) => (
        <div key={c} className="flex items-center gap-2">
          {c > 0 && <ArrowRight size={18} className="shrink-0 text-muted" aria-hidden="true" />}
          <div className="flex flex-col gap-2">
            {job.stages
              .filter((s) => depth.get(s.id) === c)
              .map((s) => (
                <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: c * 0.08 }} className="w-56 rounded-xl bg-white p-3 ring-2" style={{ ['--tw-ring-color' as string]: stageColor(s.id) }}>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold">Stage {s.id}</span>
                    <span className="rounded-full px-2 py-0.5 text-[0.65rem] font-semibold text-white" style={{ background: KIND[s.kind].color }}>
                      {KIND[s.kind].label}
                    </span>
                  </div>
                  <ol className="mt-1.5 space-y-0.5 font-mono text-[0.68rem] text-ink/80">
                    {s.ops.map((o, i) => (
                      <li key={i} className="truncate" title={o}>
                        {o}
                      </li>
                    ))}
                  </ol>
                  <div className="mt-2 grid grid-cols-2 gap-x-2 text-[0.68rem] text-muted">
                    <span>{s.tasks} tasks</span>
                    <span>{secs(s.end - s.start)}</span>
                    {s.shuffleReadMB > 0 && <span>read {fmtMB(s.shuffleReadMB)}</span>}
                    {s.shuffleWriteMB > 0 && <span>write {fmtMB(s.shuffleWriteMB)}</span>}
                    {s.inputMB > 0 && <span>input {fmtMB(s.inputMB)}</span>}
                    {s.spillMB > 1 && <span className="font-semibold text-bad">spill {fmtMB(s.spillMB)}</span>}
                  </div>
                  {s.note && <div className="mt-1.5 rounded bg-p3/15 px-1.5 py-0.5 text-[0.68rem] font-semibold text-p3">{s.note}</div>}
                  {s.maxTask > 4 * Math.max(s.medianTask, 0.02) && s.tasks > 3 && s.maxTask > 1 && <div className="mt-1.5 rounded bg-bad/10 px-1.5 py-0.5 text-[0.68rem] font-semibold text-bad">skew: slowest task {secs(s.maxTask)}</div>}
                </motion.div>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function Timeline({ job, slots, cores, t, stageColor }: { job: TwinJob; slots: number; cores: number; t: number | null; stageColor: (id: number) => string }) {
  const span = Math.max(0.001, job.end - job.start)
  const rowH = slots > 32 ? 7 : 12
  const W = 1000
  const H = slots * rowH + 18
  const ticks = 5
  return (
    <div className="overflow-x-auto rounded-xl bg-canvas p-2">
      <svg viewBox={`0 0 ${W + 70} ${H}`} className="w-full min-w-[640px]" role="img" aria-label={`Task timeline for job ${job.id}: ${job.tasks.length} tasks on ${slots} cores`}>
        {Array.from({ length: slots }, (_, s) => (
          <g key={s}>
            <rect x={70} y={s * rowH} width={W} height={rowH - 1} fill={s % 2 ? '#E7EAF4' : '#EEF0F7'} />
            {(rowH >= 10 || s % cores === 0) && (
              <text x={64} y={s * rowH + rowH - 2.5} fontSize={Math.min(9, rowH)} textAnchor="end" fill="var(--color-muted)">
                {`E${Math.floor(s / cores) + 1}.c${(s % cores) + 1}`}
              </text>
            )}
          </g>
        ))}
        {job.tasks.map((k, i) => (
          <rect key={i} x={70 + ((k.start - job.start) / span) * W} y={k.slot * rowH + 1} width={Math.max(1.5, (k.dur / span) * W - 1)} height={rowH - 3} rx={1.5} fill={k.spillMB > 0 ? 'var(--color-bad)' : stageColor(k.stage)} opacity={t === null || k.start <= t ? 1 : 0.2}>
            <title>{`Stage ${k.stage} task ${k.idx}: ${fmtMB(k.mb)}, ${secs(k.dur)}${k.spillMB > 0 ? `, spilled ${fmtMB(k.spillMB)}` : ''}`}</title>
          </rect>
        ))}
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <text key={i} x={70 + (i / ticks) * W} y={H - 4} fontSize={9} textAnchor={i === 0 ? 'start' : i === ticks ? 'end' : 'middle'} fill="var(--color-muted)">
            {secs((span * i) / ticks)}
          </text>
        ))}
        {t !== null && <line x1={70 + ((t - job.start) / span) * W} x2={70 + ((t - job.start) / span) * W} y1={0} y2={H - 14} stroke="var(--color-ink)" strokeWidth={2} />}
      </svg>
    </div>
  )
}

export function TwinView({ report }: { report: TwinReport }) {
  const jobs = report.jobs
  const main = useMemo(() => {
    let best = jobs.length - 1
    jobs.forEach((j, i) => {
      if (j.failed) best = i
      else if (j.stages.length > (jobs[best]?.stages.length ?? 0) && !jobs[best]?.failed) best = i
    })
    return Math.max(0, best)
  }, [jobs])
  const [sel, setSel] = useState(main)
  useEffect(() => setSel(main), [main, report])
  const job = jobs[sel]
  const cfg = report.cfg
  const slots = cfg.executors * cfg.executorCores
  const stageIds = useMemo(() => [...new Set(jobs.flatMap((j) => j.stages.map((s) => s.id)))], [jobs])
  const stageColor = (id: number) => pcolor(stageIds.indexOf(id))

  // replay: sweep a cursor through the job's timeline
  const [t, setT] = useState<number | null>(null)
  const raf = useRef(0)
  const play = () => {
    if (!job) return
    cancelAnimationFrame(raf.current)
    const t0 = performance.now()
    const dur = 3200
    const step = (now: number) => {
      const f = Math.min(1, (now - t0) / dur)
      setT(job.start + f * (job.end - job.start))
      if (f < 1) raf.current = requestAnimationFrame(step)
      else setTimeout(() => setT(null), 600)
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  useEffect(() => setT(null), [sel, report])
  const active = (slot: number) => (t === null || !job ? null : job.tasks.find((k) => k.slot === slot && k.start <= t && k.start + k.dur > t))

  if (!jobs.length)
    return (
      <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-line">
        <p className="font-display text-xl font-bold">No jobs yet</p>
        <p className="mt-1 text-muted">Transformations are lazy. Add an action such as .show(), .count() or .write to see the cluster work.</p>
      </div>
    )

  const memUnified = (cfg.executorMemoryGB * 1024 - 300) * 0.6
  const memUser = (cfg.executorMemoryGB * 1024 - 300) * 0.4

  return (
    <section className="min-w-0 space-y-4" aria-label="Digital twin">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Stat label="Jobs (= actions)" value={report.totals.jobs} />
        <Stat label="Stages" value={report.totals.stages} />
        <Stat label="Tasks" value={report.totals.tasks} />
        <Stat label="Simulated time" value={secs(report.totals.time)} />
        <Stat label="Shuffled" value={fmtMB(report.totals.shuffleMB)} />
        <Stat label="Spilled" value={report.totals.spillMB > 1 ? fmtMB(report.totals.spillMB) : '0'} tone={report.totals.spillMB > 1 ? 'var(--color-bad)' : 'var(--color-good)'} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-line">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold">Cluster</h3>
            <button className="btn btn-ghost !px-3 !py-1 text-sm" onClick={t === null ? play : () => setT(null)}>
              {t === null ? <Play size={14} /> : <Pause size={14} />} {t === null ? `Replay job ${job?.id ?? ''}` : 'Stop'}
            </button>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <div className={`w-36 rounded-xl p-2.5 text-white ${job?.failed ? 'bg-bad' : 'bg-ink'}`}>
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Database size={14} /> Driver
              </div>
              <div className="mt-1 text-[0.7rem] text-white/70">{cfg.driverMemoryMB} MB · plans DAG, schedules tasks</div>
              {job?.failed && <div className="mt-1 text-[0.7rem] font-semibold">OutOfMemoryError</div>}
            </div>
            {Array.from({ length: cfg.executors }, (_, e) => (
              <div key={e} className="w-40 rounded-xl bg-canvas p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Server size={13} /> Executor {e + 1}
                </div>
                <div className="mt-1.5 grid grid-cols-4 gap-1">
                  {Array.from({ length: cfg.executorCores }, (_, c) => {
                    const k = active(e * cfg.executorCores + c)
                    return (
                      <motion.div key={c} animate={{ backgroundColor: k ? (k.spillMB > 0 ? '#C8324F' : stageColor(k.stage)) : '#FFFFFF' }} transition={{ duration: 0.12 }} className="grid h-6 place-items-center rounded ring-1 ring-line" title={k ? `Stage ${k.stage} task ${k.idx}` : 'idle'}>
                        <Cpu size={11} className={k ? 'text-white' : 'text-muted/50'} />
                      </motion.div>
                    )
                  })}
                </div>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full" title={`heap ${cfg.executorMemoryGB} GB: reserved 300 MB, user ${fmtMB(memUser)}, unified ${fmtMB(memUnified)}`}>
                  <i className="block bg-ink" style={{ flexGrow: 300 }} />
                  <i className="block bg-p5" style={{ flexGrow: memUser }} />
                  <i className="block bg-p2" style={{ flexGrow: memUnified / 2 }} />
                  <i className="block bg-p1" style={{ flexGrow: memUnified / 2 }} />
                </div>
                <div className="mt-1 text-[0.65rem] text-muted">{cfg.executorMemoryGB} GB heap</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[0.68rem] text-muted">
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-ink" /> reserved</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-p5" /> user</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-p2" /> execution</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-p1" /> storage</span>
            <span>AQE {cfg.aqe ? 'on' : 'off'} · shuffle partitions {cfg.shufflePartitions} · broadcast ≤ {cfg.broadcastMB < 0 ? 'off' : `${cfg.broadcastMB} MB`}</span>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-line">
          <h3 className="mb-2 font-display text-base font-bold">Jobs</h3>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs text-muted">
                <tr>
                  <th className="py-1 pr-2">Job</th>
                  <th className="py-1 pr-2">Action</th>
                  <th className="py-1 pr-2">Line</th>
                  <th className="py-1 pr-2">Stages</th>
                  <th className="py-1 pr-2">Tasks</th>
                  <th className="py-1">Time</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j, i) => (
                  <tr key={j.id} onClick={() => setSel(i)} className={`cursor-pointer border-t border-line ${i === sel ? 'bg-p1/10' : 'hover:bg-canvas'}`} aria-selected={i === sel}>
                    <td className="py-1.5 pr-2 font-semibold">
                      {j.failed ? <XCircle size={13} className="mr-1 inline text-bad" /> : null}
                      {j.id}
                    </td>
                    <td className="max-w-[12rem] truncate py-1.5 pr-2 font-mono text-xs" title={j.action}>
                      {j.action}
                    </td>
                    <td className="py-1.5 pr-2 text-muted">{j.line}</td>
                    <td className="py-1.5 pr-2">{j.stages.length}</td>
                    <td className="py-1.5 pr-2">{j.stages.reduce((a, s) => a + s.tasks, 0)}</td>
                    <td className="py-1.5 tabular-nums">{secs(j.end - j.start)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.joins.length > 0 && (
            <div className="mt-3 space-y-1">
              {report.joins.map((j, i) => (
                <p key={i} className="text-xs">
                  <b className="font-mono">{j.strategy}</b> <span className="text-muted">(line {j.line}): {j.reason}</span>
                </p>
              ))}
            </div>
          )}
          {report.writes.length > 0 && (
            <div className="mt-3 space-y-1">
              {report.writes.map((w, i) => (
                <p key={i} className="flex flex-wrap items-center gap-1 break-all text-xs">
                  <HardDrive size={12} /> <span className="font-mono">{w.path}</span>
                  <span className="text-muted">
                    {w.format}, {w.mode}
                    {w.partitionBy.length ? `, partitionBy(${w.partitionBy.join(', ')})` : ''}, ~{w.files} files
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {job && (
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-line">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
            <h3 className="font-display text-base font-bold">
              Job {job.id}: <span className="font-mono text-sm">{job.action}</span>
            </h3>
            <span className="text-sm text-muted">
              line {job.line} · {job.stages.length} stage{job.stages.length === 1 ? '' : 's'} · {secs(job.end - job.start)}
            </span>
          </div>
          {job.failed && <p className="mb-3 rounded-xl bg-bad px-3 py-2 text-sm font-semibold text-white">{job.failed}</p>}
          <StageDag job={job} stageColor={stageColor} />
          <h4 className="mb-1 mt-4 text-sm font-semibold">Task timeline (each row is one executor core)</h4>
          <Timeline job={job} slots={slots} cores={cfg.executorCores} t={t} stageColor={stageColor} />
          <p className="mt-1 text-[0.7rem] text-muted">Bars are tasks, coloured by stage; red bars spilled to disk. Timings are illustrative.</p>
        </div>
      )}

      {report.warnings.length > 0 && (
        <ul className="space-y-2" aria-label="Findings">
          {report.warnings.map((w, i) => {
            const m = moduleByNum(w.lesson)
            return (
              <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className={`flex flex-wrap gap-x-3 gap-y-1 rounded-xl px-4 py-3 text-sm sm:flex-nowrap ${w.level === 'error' ? 'bg-bad/10' : w.level === 'warn' ? 'bg-p2/15' : 'bg-p3/10'}`}>
                {w.level === 'tip' ? <Lightbulb size={16} className="mt-0.5 shrink-0 text-p3" /> : <AlertTriangle size={16} className={`mt-0.5 shrink-0 ${w.level === 'error' ? 'text-bad' : 'text-p2'}`} />}
                <span className="min-w-0 flex-1 break-words">
                  {w.line ? <b>Line {w.line}: </b> : null}
                  {w.text}
                </span>
                {m && (
                  <Link to={`/learn/${m.slug}`} className="shrink-0 self-start rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold ring-1 ring-line hover:ring-ink">
                    Lesson {w.lesson}
                  </Link>
                )}
              </motion.li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
