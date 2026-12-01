import { AnimatePresence, motion } from 'framer-motion'
import { FileJson, Laptop, Server } from 'lucide-react'
import { useState } from 'react'
import { pcolor } from '../ui'
import { Frame, Note, Seg, Slider, StepControls, useStepper } from './kit'

/* ---------- 20: spark-submit ---------- */
const SUBMIT_STEPS = ['A new Driver JVM is created', 'Driver connects to Cluster Manager', 'Cluster manager allocates executors', 'Executors register back with the driver', 'Driver schedules tasks', 'Job executes and exits']
export function SubmitViz() {
  const [mode, setMode] = useState<'client' | 'cluster'>('client')
  const [ex, setEx] = useState(4)
  const [cores, setCores] = useState(2)
  const [mem, setMem] = useState(4)
  const s = useStepper(SUBMIT_STEPS.length, 1500)
  const cmd = `spark-submit \\\n  --master spark://spark-master:7077 \\\n  --deploy-mode ${mode} \\\n  --num-executors ${ex} \\\n  --executor-cores ${cores} \\\n  --executor-memory ${mem}g \\\n  job.py`
  const driverOnClient = mode === 'client'
  return (
    <Frame title="Build and launch a spark-submit" onReset={s.reset}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <Seg label="Deploy mode" value={mode} onChange={(v) => { setMode(v); s.reset() }} options={[{ value: 'client', label: '--deploy-mode client' }, { value: 'cluster', label: '--deploy-mode cluster' }]} />
          <Slider label="--num-executors" value={ex} min={1} max={6} onChange={setEx} />
          <Slider label="--executor-cores" value={cores} min={1} max={5} onChange={setCores} />
          <Slider label="--executor-memory" value={mem} min={1} max={16} onChange={setMem} format={(v) => `${v}g`} />
        </div>
        <pre className="overflow-x-auto rounded-2xl bg-ink p-4 font-mono text-xs leading-relaxed text-[#9FE3C9] sm:text-sm">{cmd}</pre>
      </div>
      <div className="mt-5"><StepControls s={s} labels={SUBMIT_STEPS.map((_, i) => String(i + 1))} /></div>
      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_2fr]">
        <div className={`rounded-2xl p-4 ${driverOnClient ? 'bg-canvas' : 'border-2 border-dashed border-line'}`}>
          <div className="flex items-center gap-1.5 text-sm font-semibold"><Laptop size={15} /> Your machine</div>
          {driverOnClient && s.step >= 0 && <motion.div layoutId="driver" className="mt-3 w-fit rounded-xl bg-ink px-3 py-1.5 text-xs font-semibold text-white">Driver JVM</motion.div>}
          {!driverOnClient && <p className="mt-2 text-xs text-muted">spark-submit exits after submission</p>}
        </div>
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold"><Server size={15} /> Cluster</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {!driverOnClient && <motion.div layoutId="driver" className="rounded-xl bg-ink px-3 py-1.5 text-xs font-semibold text-white">Driver JVM (on a worker)</motion.div>}
            <AnimatePresence>
              {s.step >= 2 &&
                Array.from({ length: ex }, (_, i) => (
                  <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ delay: i * 0.08 }} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-white" style={{ background: pcolor(i), opacity: s.step === 5 ? 0.4 : 1 }}>
                    Executor {i + 1} · {cores}c · {mem}g {s.step >= 3 && s.step < 5 ? '✓' : ''}
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <Note>
        {SUBMIT_STEPS[s.step]}. {mode === 'client' ? 'Client mode: driver runs on the machine where spark-submit is executed. Good for development and debugging.' : 'Cluster mode: driver runs on a worker node. Used in production and automated pipelines.'}
      </Note>
    </Frame>
  )
}

/* ---------- 24: Spark on YARN ---------- */
const YARN = [
  { t: 'Job Submission', from: 'client', to: 'asm', d: 'The Client submits an application (job) to the cluster through Driver. This request is received specifically by the Applications Manager inside the Resource Manager.' },
  { t: 'Negotiating the Master', from: 'asm', to: 'sched', d: 'The Applications Manager registers the job and asks the Scheduler for a single resource container to run the Application Master.' },
  { t: 'Launching the Master', from: 'asm', to: 'w1', d: 'The Applications Manager connects to Worker Node W-1 and instructs it to start the Application Master container.' },
  { t: 'Requesting Resources', from: 'w1', to: 'sched', d: 'The now-running Application Master calculates what resources the job needs. It sends a specific request to the Scheduler inside the Resource Manager (e.g., "I need 2 containers with 4GB RAM each").' },
  { t: 'Allocating Resources', from: 'sched', to: 'w1', d: 'The Scheduler checks the cluster\'s availability. Once space is found, it sends "Container Tokens" (permission slips) back to the Application Master.' },
  { t: 'Task Execution', from: 'w1', to: 'w38', d: 'The Application Master connects directly to Worker Nodes W-3 and W-8. It presents the tokens to start the actual task containers.' },
  { t: 'Completion & Cleanup', from: 'w1', to: 'client', d: 'Once the job is finished, the Application Master reports the final status to the Client and the Resource Manager. The Application Master then shuts down, and the Scheduler reclaims the resources for other jobs.' },
]
export function YarnViz() {
  const s = useStepper(YARN.length, 2600)
  const cur = YARN[s.step]
  const on = (id: string) => cur.from === id || cur.to === id
  const box = (id: string, label: string, sub: string, extra = '') => (
    <motion.div animate={{ scale: on(id) ? 1.04 : 1 }} className={`rounded-2xl p-3 text-sm ring-2 transition-colors ${on(id) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line'} ${extra}`}>
      <div className="font-semibold">{label}</div>
      <div className={`text-xs ${on(id) ? 'text-white/70' : 'text-muted'}`}>{sub}</div>
    </motion.div>
  )
  return (
    <Frame title="Spark on YARN, step by step" onReset={s.reset}>
      <StepControls s={s} labels={YARN.map((y) => y.t)} />
      <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1.6fr_1.6fr]">
        <div className="space-y-3">{box('client', 'Client', 'spark-submit')}</div>
        <div className="space-y-3 rounded-3xl bg-canvas p-3">
          <div className="text-xs font-semibold text-muted">ResourceManager</div>
          {box('asm', 'Applications Manager', 'accepts jobs, restarts AMs')}
          {box('sched', 'Scheduler', 'pure allocator: FIFO / Capacity / Fair')}
        </div>
        <div className="space-y-3 rounded-3xl bg-canvas p-3">
          <div className="text-xs font-semibold text-muted">Worker nodes</div>
          {box('w1', 'W-1', s.step >= 2 ? 'Application Master container' : 'idle')}
          <div className="grid grid-cols-2 gap-2">
            {box('w38', 'W-3', s.step >= 5 && s.step < 6 ? 'container-01' : s.step === 6 ? 'released' : 'idle')}
            {box('w38', 'W-8', s.step >= 5 && s.step < 6 ? 'container-02' : s.step === 6 ? 'released' : 'idle')}
          </div>
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={s.step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 rounded-xl bg-p5/20 px-4 py-2.5">
          <b>{String(s.step + 1).padStart(2, '0')}.</b> {cur.d}
        </motion.p>
      </AnimatePresence>
    </Frame>
  )
}

/* ---------- 23: Delta optimistic concurrency ---------- */
type Scenario = 'no-conflict' | 'conflict'
export function DeltaViz() {
  const [sc, setSc] = useState<Scenario>('no-conflict')
  const s = useStepper(5, 1700)
  const log = ['00000000000000010.json']
  if (s.step >= 3) log.push('00000000000000011.json')
  if (s.step >= 4 && sc === 'no-conflict') log.push('00000000000000012.json')
  const jobB = sc === 'no-conflict' ? 'Inserts new orders' : 'deletes order_id = 101'
  const jobA = sc === 'no-conflict' ? 'Updates orders where state = "KA"' : 'updates order_id = 101'
  const text = [
    'Both read: Table version = 10. Both jobs see a consistent snapshot. No locks are taken.',
    'Both jobs do their work independently and write new data files, but nothing is visible yet.',
    'Files are written to storage. But nothing is visible yet. No table state has changed.',
    'Job A says: "I read version 10 and want to commit version 11". The table has not changed, so the commit succeeds.',
    sc === 'no-conflict' ? "Job B can still commit. Job B becomes version 12. Both jobs succeed." : "Both touch same data. Delta rejects Job B's commit. Job B fails with a concurrency exception.",
  ]
  return (
    <Frame title="Two writers, one Delta table" onReset={s.reset}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Scenario" value={sc} onChange={(v) => { setSc(v); s.reset() }} options={[{ value: 'no-conflict', label: 'Different data' }, { value: 'conflict', label: 'Same row' }]} />
      </div>
      <div className="mt-4"><StepControls s={s} labels={['Read', 'Work', 'Write files', 'A commits', 'B commits']} /></div>
      <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1fr_1.2fr]">
        {[
          { name: 'Job A', what: jobA, color: 'var(--color-p1)', ok: s.step >= 3 },
          { name: 'Job B', what: jobB, color: 'var(--color-p2)', ok: s.step >= 4 && sc === 'no-conflict', fail: s.step >= 4 && sc === 'conflict' },
        ].map((j) => (
          <motion.div key={j.name} animate={{ x: j.fail ? [0, -6, 6, -4, 4, 0] : 0 }} className={`rounded-2xl p-4 ring-2 ${j.fail ? 'bg-bad/10 ring-bad' : j.ok ? 'bg-good/10 ring-good' : 'bg-canvas ring-transparent'}`}>
            <div className="flex items-center gap-2 font-semibold"><i className="h-3 w-3 rounded-full" style={{ background: j.color }} />{j.name}</div>
            <div className="mt-1 text-sm">{j.what}</div>
            <div className="mt-2 text-xs text-muted">read version 10</div>
            {s.step >= 2 && <div className="mt-2 flex gap-1">{[0, 1].map((f) => <span key={f} className="rounded px-1.5 py-0.5 font-mono text-[0.65rem] text-white" style={{ background: j.color }}>part-{f}.parquet</span>)}</div>}
            <div className="mt-2 text-sm font-semibold">{j.fail ? 'concurrency exception → retry' : j.ok ? 'committed' : ''}</div>
          </motion.div>
        ))}
        <div className="rounded-2xl bg-ink p-4 text-white">
          <div className="flex items-center gap-2 font-semibold"><FileJson size={16} /> _delta_log/</div>
          <ul className="mt-3 space-y-1.5">
            <AnimatePresence>
              {log.map((f, i) => (
                <motion.li key={f} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="rounded-lg bg-white/10 px-2 py-1 font-mono text-xs">
                  {f} <span className="text-white/50">v{10 + i}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </div>
      <Note>{text[s.step]}</Note>
    </Frame>
  )
}
