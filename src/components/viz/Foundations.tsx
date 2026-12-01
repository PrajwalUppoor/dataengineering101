import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, Cpu, Database, HardDrive, Heart, Image as ImageIcon, Laptop, Play, RotateCcw, Server, Table2, FileJson, Zap } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { pcolor } from '../ui'
import { DocNote, Frame, Pill, Seg, Slider, Stat, StepControls, useStepper, useTicker, type DocQuote } from './kit'

export const NOTES_FOUNDATIONS = {
  slow: [1, 'Slow Processing: Hadoop uses disk-based processing, making jobs much slower than modern in-memory engines like Spark.'],
  avoids: [4, 'Avoids repeated disk writes dramatically faster. (only in case of wide transformations the data is written to disk)'],
  hdfs: [1, 'HDFS is the storage layer of Hadoop.'],
  yarn: [1, 'YARN is the resource management layer. It decides which application runs where and how much compute it gets.'],
  mr: [1, 'The Map phase processes the input and extracts key-value pairs, while the Reduce phase aggregates or summarizes results.'],
  nnMeta: [3, 'Stores metadata about files, directories, and block locations.'],
  heartbeat: [3, 'Send heartbeat and block reports to the NameNode.'],
  spof: [3, 'If the NameNode goes down, the entire system becomes inaccessible.'],
  replica: [3, 'Ensures data is safe even if a machine fails.'],
  coupled: [3, 'Storage is tightly couples with compute . If cluster goes down then you can not access data.'],
  hwScale: [3, 'To store more data, companies must buy and manage more servers.'],
  elastic: [3, 'Scale storage instantly without buying hardware.'],
  separate: [3, 'Compute engines (Spark, Snowflake, Databricks, BigQuery) can scale independently.'],
  wh: [3, 'Schema-on-write (data must be modeled before storing)'],
  lake: [3, 'Schema-on-read (structure applied at query time)'],
  lh: [3, 'Supports raw data storage + analytics + ACID transactions'],
  standalone: [4, "Spark's built-in resource manager with master and worker nodes. Best for learning, demos, and small clusters."],
  yarnRm: [4, "Hadoop's resource manager that runs Spark in containers. Used widely in on-prem and Hadoop based enterprises."],
  k8s: [4, 'Runs Spark driver and executors as containers in pods. Preferred for cloud-native, elastic, Docker based workloads.'],
  mesos: [4, 'General purpose cluster manager that can run Spark and other frameworks. Largely replaced by Kubernetes and rarely used today.'],
  lineage: [7, 'Spark does not replicate RDD data Instead, it stores how the RDD was created'],
  recompute: [7, 'Resilient : Resilient to failures if I lose RDD3 then it can be again recreated from RDD2.'],
  eager: [7, 'if transformations are not lazy then rdd1 will load 1 gb of data in memory'],
  lazy: [7, 'as they are lazy so when you call the action then it will bring only 10 records from storage to memory'],
  filterFirst: [7, 'spark with apply the filter first and then apply the map transformation'],
  rddGoal: [7, 'top 5 states with highest total sales for delivered orders'],
} satisfies Record<string, DocQuote>
const N = NOTES_FOUNDATIONS

/* ---------- 01/04: disk-based MapReduce vs in-memory Spark ---------- */
type Op = { kind: 'disk' | 'cpu' | 'mem'; label: string; d: number }
function lane(engine: 'mr' | 'spark', steps: number): Op[] {
  const ops: Op[] = []
  if (engine === 'mr') {
    for (let i = 0; i < steps; i++) ops.push({ kind: 'disk', label: 'read', d: 3 }, { kind: 'cpu', label: `step ${i + 1}`, d: 1 }, { kind: 'disk', label: 'write', d: 3 })
  } else {
    ops.push({ kind: 'disk', label: 'read', d: 3 })
    for (let i = 0; i < steps; i++) ops.push({ kind: 'mem', label: `step ${i + 1}`, d: 1 })
    ops.push({ kind: 'disk', label: 'write', d: 3 })
  }
  return ops
}
export function DiskVsMemoryViz() {
  const [steps, setSteps] = useState(3)
  const [t, setT] = useState(0)
  const [running, setRunning] = useState(false)
  const mr = lane('mr', steps)
  const sp = lane('spark', steps)
  const total = (l: Op[]) => l.reduce((a, o) => a + o.d, 0)
  const max = total(mr)
  const tick = useCallback(() => setT((x) => (x >= max ? x : x + 0.25)), [max])
  useTicker(running, 60, tick)
  useEffect(() => {
    if (t >= max) setRunning(false)
  }, [t, max])
  const color = { disk: 'var(--color-p2)', cpu: 'var(--color-p1)', mem: 'var(--color-p3)' }
  const Lane = ({ name, ops }: { name: string; ops: Op[] }) => {
    let start = 0
    const done = Math.min(t, total(ops)) >= total(ops)
    return (
      <div>
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-semibold">{name}</span>
          <span className={done ? 'font-semibold text-good' : 'text-muted'}>{done ? `finished at ${total(ops)} units` : `${ops.filter((o) => o.kind === 'disk').length} disk I/Os`}</span>
        </div>
        <div className="relative flex h-10 overflow-hidden rounded-xl bg-canvas">
          {ops.map((o, i) => {
            const s = start
            start += o.d
            const fill = Math.max(0, Math.min(1, (t - s) / o.d))
            return (
              <div key={i} className="relative border-r border-white" style={{ width: `${(o.d / max) * 100}%` }}>
                <div className="absolute inset-y-0 left-0" style={{ width: `${fill * 100}%`, background: color[o.kind] }} />
                <span className="relative z-10 grid h-full place-items-center text-[0.65rem] font-semibold" style={{ color: fill > 0.5 ? 'white' : 'var(--color-muted)' }}>
                  {o.kind === 'disk' ? <HardDrive size={12} /> : o.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <Frame title="Race: an iterative job on disk vs in memory" hint="Illustrative timings: a disk read or write costs 3 units, a compute step 1" onReset={() => { setT(0); setRunning(false) }}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-56"><Slider label="Processing steps" value={steps} min={1} max={6} onChange={(v) => { setSteps(v); setT(0); setRunning(false) }} /></div>
        <button className="btn btn-primary" onClick={() => { if (t >= max) setT(0); setRunning(true) }}><Play size={16} /> Run both</button>
      </div>
      <div className="mt-5 space-y-4">
        <Lane name="Hadoop MapReduce" ops={mr} />
        <Lane name="Apache Spark" ops={sp} />
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-p2" /> disk</span>
        <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-p1" /> compute</span>
        <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-p3" /> compute in memory</span>
      </div>
      <DocNote q={t >= total(sp) && t < max ? N.avoids : N.slow} />
    </Frame>
  )
}

/* ---------- 01: Hadoop layers ---------- */
export function HadoopStackViz() {
  const [layer, setLayer] = useState<'hdfs' | 'yarn' | 'mr'>('hdfs')
  const info = { hdfs: N.hdfs, yarn: N.yarn, mr: N.mr }
  return (
    <Frame title="Hadoop's three layers on one cluster" hint="Pick a layer to see where it lives">
      <Seg label="Layer" value={layer} onChange={setLayer} options={[{ value: 'hdfs', label: 'HDFS' }, { value: 'yarn', label: 'YARN' }, { value: 'mr', label: 'MapReduce' }]} />
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((n) => (
          <div key={n} className="rounded-2xl bg-canvas p-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold"><Server size={15} /> Node {n + 1}</div>
            <motion.div animate={{ opacity: layer === 'mr' ? 1 : 0.3, scale: layer === 'mr' ? 1.02 : 1 }} className="mt-2 flex gap-1">
              {['map', n === 2 ? 'reduce' : 'map'].map((t, i) => <Pill key={i} color={t === 'map' ? 'var(--color-p1)' : 'var(--color-p4)'}>{t} task</Pill>)}
            </motion.div>
            <motion.div animate={{ opacity: layer === 'yarn' ? 1 : 0.3, scale: layer === 'yarn' ? 1.02 : 1 }} className="mt-2 flex items-center gap-2 rounded-lg bg-white p-2 text-xs ring-1 ring-line">
              <Cpu size={14} /> 4 cores · 16 GB <span className="ml-auto font-semibold text-p3">managed</span>
            </motion.div>
            <motion.div animate={{ opacity: layer === 'hdfs' ? 1 : 0.3, scale: layer === 'hdfs' ? 1.02 : 1 }} className="mt-2 flex gap-1">
              {[0, 1, 2].map((b) => <span key={b} className="h-6 flex-1 rounded-md" style={{ background: pcolor((b + n) % 3) }} title={`Block ${((b + n) % 3) + 1}`} />)}
            </motion.div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 text-center text-xs text-muted"><span>tasks (MapReduce)</span><span>CPU & memory (YARN)</span><span>blocks (HDFS)</span></div>
      <DocNote q={info[layer]} />
    </Frame>
  )
}

/* ---------- 03: NameNode, DataNodes, heartbeats, read path ---------- */
export function NameNodeViz() {
  const [nnDown, setNnDown] = useState(false)
  const [dnDown, setDnDown] = useState<number | null>(null)
  const [beat, setBeat] = useState(0)
  const [read, setRead] = useState<0 | 1 | 2>(0)
  const tick = useCallback(() => setBeat((b) => b + 1), [])
  useTicker(true, 1400, tick)
  const blocks = [[1, 2, 3], [1, 2, 3], [1, 2, 3]] // replication 3 on 3 nodes
  const source = (b: number) => [0, 1, 2].find((n) => n !== dnDown && blocks[n].includes(b))
  const doRead = () => {
    setRead(1)
    setTimeout(() => setRead(2), 900)
  }
  const q = nnDown ? N.spof : dnDown !== null ? N.replica : read ? N.nnMeta : N.heartbeat
  return (
    <Frame title="Reading a file from HDFS" onReset={() => { setNnDown(false); setDnDown(null); setRead(0) }}>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={doRead}>Read orders.csv</button>
        <button className="btn btn-ghost" onClick={() => { setNnDown((d) => !d); setRead(0) }} aria-pressed={nnDown}>{nnDown ? 'Restart NameNode' : 'Crash the NameNode'}</button>
        <button className="btn btn-ghost" onClick={() => { setDnDown((d) => (d === null ? 0 : null)); setRead(0) }} aria-pressed={dnDown !== null}>{dnDown !== null ? 'Restore DataNode 1' : 'Crash DataNode 1'}</button>
      </div>
      <div className="mt-6 grid items-start gap-4 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-2xl bg-canvas p-3 font-semibold"><Laptop size={16} /> Client</div>
          <motion.div animate={{ opacity: nnDown ? 0.4 : 1 }} className={`rounded-2xl p-3 text-white ${nnDown ? 'bg-bad' : 'bg-ink'}`}>
            <div className="flex items-center gap-2 font-semibold"><Database size={16} /> NameNode {nnDown && '(down)'}</div>
            <div className="mt-1 font-mono text-xs text-white/75">orders.csv → B1, B2, B3 on DN{[1, 2, 3].filter((n) => n - 1 !== dnDown).join(', DN')}</div>
          </motion.div>
          <AnimatePresence>
            {read > 0 && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`rounded-xl px-3 py-2 text-sm ${nnDown ? 'bg-bad/10 text-bad' : 'bg-good/10'}`}>
                {nnDown ? 'Read failed: no one knows where the blocks are.' : read === 1 ? '1. Client asks the NameNode for block locations' : `2. Client reads B1, B2, B3 from DN${source(1)! + 1}, DN${source(2)! + 1}, DN${source(3)! + 1}`}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {blocks.map((bl, n) => (
            <div key={n} className={`relative rounded-2xl p-3 ${dnDown === n ? 'bg-bad/10 ring-2 ring-bad' : 'bg-canvas'}`}>
              <div className="flex items-center gap-1 text-xs font-semibold"><HardDrive size={13} /> DN{n + 1}</div>
              <div className="mt-2 space-y-1">
                {bl.map((b) => {
                  const reading = read === 2 && !nnDown && source(b) === n
                  return <motion.div key={b} animate={{ scale: reading ? 1.08 : 1, opacity: dnDown === n ? 0.3 : 1 }} className={`rounded-md px-2 py-1 text-center text-[0.7rem] font-semibold text-white ${reading ? 'ring-2 ring-p5' : ''}`} style={{ background: pcolor(b - 1) }}>B{b}</motion.div>
                })}
              </div>
              {dnDown !== n && !nnDown && (
                <motion.span key={beat} initial={{ opacity: 1, y: 0, scale: 1 }} animate={{ opacity: 0, y: -26, scale: 1.4 }} transition={{ duration: 1.1, delay: n * 0.15 }} className="absolute -top-1 right-2 text-p4" aria-hidden="true">
                  <Heart size={14} fill="currentColor" />
                </motion.span>
              )}
            </div>
          ))}
        </div>
      </div>
      <DocNote q={q} />
    </Frame>
  )
}

/* ---------- 03: coupled HDFS vs cloud object storage ---------- */
export function CloudStorageViz() {
  const [tb, setTb] = useState(10)
  const [down, setDown] = useState(false)
  const hdfsNodes = Math.ceil((tb * 3) / 12) // 12 TB of disk per node, 3 copies
  return (
    <Frame title="On-prem HDFS vs cloud storage" hint="Illustrative: 12 TB disks per node" onReset={() => { setTb(10); setDown(false) }}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-64"><Slider label="Data to store" value={tb} min={2} max={60} step={2} onChange={setTb} format={(v) => `${v} TB`} /></div>
        <button className="btn btn-ghost" onClick={() => setDown((d) => !d)} aria-pressed={down}>{down ? 'Start the compute cluster' : 'Shut down the compute cluster'}</button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center justify-between font-semibold"><span className="flex items-center gap-2"><Server size={16} /> HDFS</span><span className="text-sm text-muted">{tb * 3} TB raw (x3)</span></div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Array.from({ length: hdfsNodes }, (_, i) => (
              <motion.div key={i} layout initial={{ scale: 0 }} animate={{ scale: 1, opacity: down ? 0.25 : 1 }} className="flex h-12 w-10 flex-col items-center justify-center gap-0.5 rounded-lg bg-white ring-1 ring-line">
                <Cpu size={11} /><HardDrive size={11} />
              </motion.div>
            ))}
          </div>
          <p className="mt-3 text-sm">{hdfsNodes} servers to buy and run. {down ? <b className="text-bad">Data unreachable.</b> : ''}</p>
        </div>
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center justify-between font-semibold"><span className="flex items-center gap-2"><Cloud size={16} /> S3 / ADLS / GCS</span><span className="text-sm text-muted">{tb} TB billed</span></div>
          <motion.div layout className="mt-3 rounded-xl bg-p1/10 p-2">
            <div className="text-xs text-muted">bucket</div>
            <motion.div animate={{ width: `${Math.min(100, (tb / 60) * 100)}%` }} className="mt-1 h-4 rounded bg-p1" />
          </motion.div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {['Spark', 'Snowflake', 'BigQuery'].map((e, i) => (
              <motion.span key={e} animate={{ opacity: down && i === 0 ? 0.3 : 1 }}><Pill color={pcolor(i + 1)}>{e}{down && i === 0 ? ' (off)' : ''}</Pill></motion.span>
            ))}
          </div>
          <p className="mt-3 text-sm">{down ? <b className="text-good">Data still there for every other engine.</b> : 'Storage and compute scale separately.'}</p>
        </div>
      </div>
      <DocNote q={down ? N.coupled : tb > 30 ? N.hwScale : N.separate} />
    </Frame>
  )
}

/* ---------- 03: warehouse vs lake vs lakehouse ---------- */
const ARRIVALS = [
  { id: 'rows', label: 'SQL rows', kind: 'structured', icon: Table2 },
  { id: 'json', label: 'clickstream JSON', kind: 'semi', icon: FileJson },
  { id: 'img', label: 'product images', kind: 'unstructured', icon: ImageIcon },
] as const
export function LakehouseViz() {
  const [dest, setDest] = useState<'wh' | 'lake' | 'lh'>('wh')
  const [sent, setSent] = useState(false)
  const accepts = (k: string) => dest !== 'wh' || k === 'structured'
  return (
    <Frame title="Where does each kind of data go?" onReset={() => setSent(false)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Destination" value={dest} onChange={(v) => { setDest(v); setSent(false) }} options={[{ value: 'wh', label: 'Data Warehouse' }, { value: 'lake', label: 'Data Lake' }, { value: 'lh', label: 'Lakehouse' }]} />
        <button className="btn btn-primary" onClick={() => setSent(true)} disabled={sent}>Load the data</button>
      </div>
      <div className="mt-6 grid items-center gap-4 md:grid-cols-[1fr_auto_1.3fr]">
        <div className="space-y-2">
          {ARRIVALS.map((a, i) => (
            <AnimatePresence key={a.id}>
              {!(sent && accepts(a.kind)) && (
                <motion.div layoutId={`lk-${a.id}`} exit={{ opacity: 0 }} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white ${sent ? 'opacity-50' : ''}`} style={{ background: pcolor(i) }}>
                  <a.icon size={15} /> {a.label} {sent && <span className="ml-auto text-xs">rejected</span>}
                </motion.div>
              )}
            </AnimatePresence>
          ))}
        </div>
        <div className="hidden text-center text-xs text-muted md:block">{dest === 'wh' ? 'model + clean first' : 'store as-is'}<br />→</div>
        <div className="min-h-40 rounded-2xl border-2 border-ink p-4">
          <div className="flex items-center justify-between font-semibold">
            <span>{dest === 'wh' ? 'Data Warehouse' : dest === 'lake' ? 'Data Lake' : 'Lakehouse'}</span>
            {dest === 'lh' && <Pill color="var(--color-good)">ACID</Pill>}
          </div>
          <div className="mt-3 space-y-2">
            {sent && ARRIVALS.filter((a) => accepts(a.kind)).map((a) => (
              <motion.div key={a.id} layoutId={`lk-${a.id}`} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white" style={{ background: pcolor(ARRIVALS.indexOf(a)) }} transition={{ type: 'spring', stiffness: 200, damping: 22 }}>
                <a.icon size={15} /> {a.label}
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      <DocNote q={dest === 'wh' ? N.wh : dest === 'lake' ? N.lake : N.lh} />
    </Frame>
  )
}

/* ---------- 04: cluster resource managers ---------- */
export function ClusterManagersViz() {
  const [cm, setCm] = useState<'standalone' | 'yarn' | 'k8s' | 'mesos'>('standalone')
  const cfg = {
    standalone: { master: 'Spark Master', unit: 'worker', q: N.standalone },
    yarn: { master: 'YARN ResourceManager', unit: 'container', q: N.yarnRm },
    k8s: { master: 'Kubernetes API server', unit: 'pod', q: N.k8s },
    mesos: { master: 'Mesos master', unit: 'framework task', q: N.mesos },
  }[cm]
  return (
    <Frame title="Same Spark app, different resource managers">
      <Seg label="Resource manager" value={cm} onChange={setCm} options={[{ value: 'standalone', label: 'Standalone' }, { value: 'yarn', label: 'YARN' }, { value: 'k8s', label: 'Kubernetes' }, { value: 'mesos', label: 'Mesos' }]} />
      <div className="mt-6 flex flex-col items-center gap-3">
        <motion.div key={cm} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-2xl bg-ink px-5 py-3 font-semibold text-white">{cfg.master}</motion.div>
        <div className="text-xs text-muted">allocates CPU & memory, launches executors, monitors apps</div>
        <div className="grid w-full gap-3 sm:grid-cols-3">
          {['Driver', 'Executor 1', 'Executor 2'].map((p, i) => (
            <motion.div key={cm + p} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1 + i * 0.1 }} className={`rounded-2xl p-3 ${cm === 'k8s' ? 'border-2 border-dashed border-p1' : 'bg-canvas'}`}>
              <div className="text-xs text-muted">{cfg.unit}</div>
              <div className="mt-1 font-semibold">{p}</div>
            </motion.div>
          ))}
        </div>
      </div>
      <DocNote q={cfg.q} />
    </Frame>
  )
}

/* ---------- 07: lineage-based recovery ---------- */
const RDDS = ['rdd1 = load(orders.csv)', 'rdd2 = rdd1.map(...)', 'rdd3 = rdd2.filter(...)']
export function LineageViz() {
  const [lost, setLost] = useState(false)
  const [rebuild, setRebuild] = useState(-1)
  useEffect(() => {
    if (rebuild < 0 || rebuild > 2) return
    const t = setTimeout(() => setRebuild((r) => r + 1), 700)
    return () => clearTimeout(t)
  }, [rebuild])
  const recovered = rebuild > 2
  return (
    <Frame title="Lose a partition, rebuild it from lineage" onReset={() => { setLost(false); setRebuild(-1) }}>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost" onClick={() => { setLost(true); setRebuild(-1) }} disabled={lost && !recovered}><Zap size={15} /> Executor dies (lose P2 of rdd3)</button>
        <button className="btn btn-primary" onClick={() => setRebuild(0)} disabled={!lost || rebuild >= 0}><RotateCcw size={15} /> Recompute from lineage</button>
      </div>
      <div className="mt-6 space-y-3">
        {RDDS.map((r, row) => (
          <div key={r} className="flex items-center gap-3">
            <span className="w-44 shrink-0 font-mono text-xs sm:text-sm">{r}</span>
            {[0, 1, 2].map((p) => {
              const isLost = lost && row === 2 && p === 1 && !recovered
              const glowing = lost && p === 1 && rebuild === row
              return (
                <motion.span key={p} animate={{ scale: glowing ? 1.15 : 1, opacity: isLost ? 0.3 : 1 }} className={`grid h-10 flex-1 place-items-center rounded-lg text-xs font-semibold ${isLost ? 'border-2 border-dashed border-bad text-bad' : 'text-white'} ${glowing ? 'ring-4 ring-p5' : ''}`} style={isLost ? undefined : { background: pcolor(row) }}>
                  {isLost ? 'lost' : `P${p + 1}`}
                </motion.span>
              )
            })}
          </div>
        ))}
      </div>
      <DocNote q={lost ? N.recompute : N.lineage} />
    </Frame>
  )
}

/* ---------- 07: why laziness pays off ---------- */
export function LazyTakeViz() {
  const [lazy, setLazy] = useState(true)
  const [ex, setEx] = useState<'take' | 'filter'>('take')
  const [ran, setRan] = useState(false)
  const loaded = ex === 'take' ? (lazy ? 0.01 : 1) : lazy ? 0.1 : 1 // fraction of 1 GB
  return (
    <Frame title={ex === 'take' ? 'rdd1.take(10) on a 1 GB file' : 'map then filter(category = Technology)'} onReset={() => setRan(false)}>
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Example" value={ex} onChange={(v) => { setEx(v); setRan(false) }} options={[{ value: 'take', label: 'take(10)' }, { value: 'filter', label: 'map + filter' }]} />
        <Seg label="Evaluation" value={lazy ? 'lazy' : 'eager'} onChange={(v) => { setLazy(v === 'lazy'); setRan(false) }} options={[{ value: 'eager', label: 'If Spark were eager' }, { value: 'lazy', label: 'Lazy (real Spark)' }]} />
        <button className="btn btn-primary" onClick={() => setRan(true)}><Play size={15} /> Call the action</button>
      </div>
      <div className="mt-6">
        <div className="mb-1 flex justify-between text-sm"><span className="text-muted">Data pulled from storage into memory</span><span className="font-semibold tabular-nums">{ran ? (loaded >= 1 ? '1 GB' : ex === 'take' ? '10 records' : '100 MB') : '0'}</span></div>
        <div className="h-8 overflow-hidden rounded-xl bg-canvas">
          <motion.div className="h-full rounded-xl" style={{ background: loaded >= 1 ? 'var(--color-bad)' : 'var(--color-good)' }} animate={{ width: ran ? `${Math.max(loaded * 100, 1.5)}%` : '0%' }} transition={{ duration: 1.2 }} />
        </div>
        {ex === 'filter' && ran && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 flex flex-wrap items-center gap-2 font-mono text-sm">
            {(lazy ? ['filter', 'map'] : ['map', 'filter']).map((o, i) => (
              <span key={o} className="flex items-center gap-2">{i > 0 && '→'}<Pill color={pcolor(i)}>{o}</Pill></span>
            ))}
          </motion.div>
        )}
      </div>
      <DocNote q={ex === 'filter' ? N.filterFirst : lazy ? N.lazy : N.eager} />
    </Frame>
  )
}

/* ---------- 07: the RDD demo, step by step ---------- */
const RAW = [
  '1,11,101,200,2025-01-01,DELIVERED,Goa,2',
  '2,12,102,50,2025-01-01,PLACED,Assam,1',
  '3,13,103,100,2025-01-02,DELIVERED,Punjab,3',
  '4,14,101,200,2025-01-02,DELIVERED,Goa,1',
  '5,15,104,80,2025-01-03,CANCELLED,Punjab,1',
  '6,16,102,50,2025-01-03,DELIVERED,Assam,4',
]
const RDD_STEPS = ['textFile', 'map(split)', 'filter(DELIVERED)', 'map((state, sales))', 'reduceByKey(+)', 'sortBy(desc).take(5)']
export function RddDemoViz() {
  const s = useStepper(RDD_STEPS.length, 1700)
  const split = RAW.map((r) => r.split(','))
  const delivered = split.filter((x) => x[5] === 'DELIVERED')
  const pairs = delivered.map((x) => [x[6], Number(x[3]) * Number(x[7])] as const)
  const reduced = useMemo(() => {
    const m = new Map<string, number>()
    pairs.forEach(([k, v]) => m.set(k, (m.get(k) ?? 0) + v))
    return [...m.entries()]
  }, [pairs])
  const sorted = [...reduced].sort((a, b) => b[1] - a[1])
  const view: string[] = [
    RAW.map((r) => `'${r}'`),
    split.map((x) => `[${x.join(', ')}]`),
    delivered.map((x) => `[${x.join(', ')}]`),
    pairs.map(([k, v]) => `('${k}', ${v})`),
    reduced.map(([k, v]) => `('${k}', ${v})`),
    sorted.map(([k, v]) => `('${k}', ${v})`),
  ][s.step]
  return (
    <Frame title="Top states by delivered sales, one RDD at a time" hint="Sample rows; x[5]=status, x[6]=state, x[3]=price, x[7]=quantity" onReset={s.reset}>
      <StepControls s={s} labels={RDD_STEPS} />
      <div className="mt-5 min-h-56 space-y-1.5 rounded-2xl bg-ink p-4">
        <AnimatePresence mode="popLayout">
          {view.map((v, i) => (
            <motion.div key={`${s.step}-${i}`} layout initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: i * 0.05 }} className="font-mono text-xs text-[#E6E8F5] sm:text-sm">
              {v}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Stat label="Records" value={view.length} />
        <Stat label="Wide (shuffle)?" value={s.step >= 4 ? 'yes' : 'no'} />
      </div>
      <DocNote q={N.rddGoal} />
    </Frame>
  )
}
