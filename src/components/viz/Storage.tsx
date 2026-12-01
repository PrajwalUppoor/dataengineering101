import { AnimatePresence, motion } from 'framer-motion'
import { Database, FileText, Folder, HardDrive, Server, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { hdfsBlocks, replicaPlacement } from '../../lib/calc'
import { FACTS } from '../../lib/facts'
import { pcolor } from '../ui'
import { DocNote, Frame, Hint, Seg, Slider, Stat, type DocQuote } from './kit'

export const NOTES_STORAGE = {
  vlimit: [1, 'Scaling is done by upgrading the same server with more RAM, CPU, or storage, but this approach has a natural physical limit.'],
  vertical: [1, 'Scaling = Add more RAM/CPU (Vertical Scaling)'],
  horizontal: [1, 'Scaling = Add more machines (Horizontal Scaling)'],
  replicated: [3, 'Each block is replicated multiple times for fault tolerance.'],
  survives: [1, 'Replication ensures that the system continues to operate even if one node fails, providing reliability and fault tolerance.'],
  imageClass: [5, 'Image = class Container = object (instance)'],
  anywhere: [5, 'Docker = Package your app once, run it anywhere.'],
  managed: [11, 'A managed table is a table where Spark/Hive manages both metadata AND data.'],
  managedDrop: [11, 'If you DROP the table data is deleted'],
  extMeta: [11, 'Spark stores ONLY metadata in the metastore'],
  extDrop: [11, 'DROP TABLE deletes only metadata, NOT data files'],
  partCols: [12, 'Partition columns are not written inside files'],
  lowCard: [12, 'Partition only on low cardinality columns'],
  columnar: [22, 'Parquet stores data column by column, not row by row.'],
  benefits: [22, 'less IO faster scans lower memory usage'],
  union: [21, 'Spark computes union of columns across files'],
  missingNull: [21, 'Missing columns null'],
  oneFile: [21, 'Spark reads schema from one file only'],
  notGuaranteed: [21, 'Which file is chosen is not guaranteed'],
} satisfies Record<string, DocQuote>
const N = NOTES_STORAGE

/* ---------- 01: vertical vs horizontal scaling ---------- */
export function ScalingViz() {
  const [mode, setMode] = useState<'mono' | 'dist'>('mono')
  const [volume, setVolume] = useState(4)
  const CAP = 6 // illustrative capacity of one machine, in data units
  const nodes = Math.max(1, Math.ceil(volume / 3))
  const overflow = mode === 'mono' && volume > CAP
  return (
    <Frame title="Scale up or scale out" hint="Grow the data and watch each design respond" onReset={() => setVolume(4)}>
      <div className="flex flex-wrap items-end gap-6">
        <Seg label="System" value={mode} onChange={setMode} options={[{ value: 'mono', label: 'Monolithic' }, { value: 'dist', label: 'Distributed' }]} />
        <div className="min-w-56 flex-1">
          <Slider label="Data volume" value={volume} min={1} max={15} onChange={setVolume} format={(v) => `${v} units`} />
        </div>
      </div>
      <div className="mt-6 flex min-h-56 flex-wrap items-end justify-center gap-4">
        {mode === 'mono' ? (
          <motion.div layout className="flex flex-col items-center gap-2">
            <motion.div
              layout
              animate={{ width: 90 + Math.min(volume, CAP) * 18, height: 70 + Math.min(volume, CAP) * 14 }}
              className={`grid place-items-center rounded-2xl border-2 ${overflow ? 'border-bad bg-bad/10' : 'border-ink bg-white'}`}
            >
              <div className="flex flex-wrap justify-center gap-1 p-2">
                {Array.from({ length: Math.min(volume, CAP) }, (_, i) => (
                  <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} className="h-4 w-4 rounded" style={{ background: pcolor(i) }} />
                ))}
              </div>
            </motion.div>
            <span className="text-sm text-muted">One machine: storage + processing</span>
          </motion.div>
        ) : (
          Array.from({ length: nodes }, (_, n) => (
            <motion.div key={n} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex w-28 flex-col items-center gap-1 rounded-2xl border-2 border-ink bg-white p-2">
              <Server size={18} aria-hidden="true" />
              <span className="text-xs font-semibold">Node {n + 1}</span>
              <div className="flex flex-wrap justify-center gap-1">
                {Array.from({ length: Math.min(3, volume - n * 3) }, (_, i) => (
                  <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} className="h-4 w-4 rounded" style={{ background: pcolor(n * 3 + i) }} />
                ))}
              </div>
              <span className="text-[0.7rem] text-muted">Data + Compute</span>
            </motion.div>
          ))
        )}
      </div>
      <DocNote q={mode === 'mono' ? (overflow ? N.vlimit : N.vertical) : N.horizontal} />
    </Frame>
  )
}

/* ---------- 03: HDFS blocks + replication ---------- */
export function HdfsViz() {
  const [size, setSize] = useState(300)
  const [nodes, setNodes] = useState(3)
  const [dead, setDead] = useState<number | null>(null)
  const blocks = hdfsBlocks(size)
  const layout = replicaPlacement(blocks.length, nodes)
  const alive = (b: number) => layout.filter((list, n) => n !== dead && list.some((r) => r.block === b)).length
  return (
    <Frame title="Store a file in HDFS" hint={`Block size ${FACTS.hdfsBlockSizeMB.value} MB, replication factor ${FACTS.hdfsReplication.value}`} onReset={() => { setSize(300); setNodes(3); setDead(null) }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="File size" value={size} min={20} max={900} step={4} onChange={setSize} format={(v) => `${v} MB`} />
        <Slider label="DataNodes" value={nodes} min={3} max={6} onChange={(v) => { setNodes(v); setDead(null) }} />
      </div>
      <div className="mt-5">
        <div className="mb-1 flex items-center gap-2 text-sm text-muted">
          <FileText size={15} aria-hidden="true" /> orders.csv
        </div>
        <div className="flex h-11 w-full overflow-hidden rounded-xl ring-1 ring-line">
          {blocks.map((b, i) => (
            <motion.div key={i} layout className="grid place-items-center border-r-2 border-white text-xs font-semibold text-white" style={{ flexGrow: b, background: pcolor(i) }}>
              B{i + 1} · {b} MB
            </motion.div>
          ))}
        </div>
      </div>
      <div className="mt-5 rounded-2xl bg-ink p-4 text-white">
        <div className="flex items-center gap-2 font-semibold">
          <Database size={16} aria-hidden="true" /> NameNode <span className="font-normal text-white/60">(metadata only)</span>
        </div>
        <p className="mt-1 font-mono text-xs text-white/80">
          orders.csv → {blocks.map((_, i) => `B${i + 1}`).join(', ')} · {blocks.length} blocks × {FACTS.hdfsReplication.value} copies
        </p>
      </div>
      <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: `repeat(${nodes}, minmax(0, 1fr))` }}>
        {layout.map((list, n) => (
          <button
            key={n}
            onClick={() => setDead(dead === n ? null : n)}
            className={`rounded-2xl p-3 text-left ring-2 transition-colors ${dead === n ? 'bg-bad/10 ring-bad' : 'bg-canvas ring-transparent hover:ring-line'}`}
            aria-pressed={dead === n}
            aria-label={`DataNode ${n + 1}${dead === n ? ' (failed)' : ''}. Click to ${dead === n ? 'restore' : 'fail'} it`}
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <HardDrive size={15} aria-hidden="true" /> DataNode {n + 1}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <AnimatePresence>
                {list.map((r) => (
                  <motion.span
                    key={`${r.block}-${r.copy}`}
                    initial={{ scale: 0, y: -20 }}
                    animate={{ scale: 1, y: 0, opacity: dead === n ? 0.25 : 1 }}
                    exit={{ scale: 0 }}
                    transition={{ delay: (r.block - 1) * 0.05 + r.copy * 0.08 }}
                    className="rounded-md px-1.5 py-0.5 text-[0.7rem] font-semibold text-white"
                    style={{ background: pcolor(r.block - 1) }}
                  >
                    B{r.block}·c{r.copy}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          </button>
        ))}
      </div>
      {dead === null && <Hint>Click a DataNode to fail it.</Hint>}
      <DocNote q={dead === null ? N.replicated : N.survives} pre={dead === null ? undefined : `DataNode ${dead + 1} is down, yet every block still has ${Math.min(...blocks.map((_, b) => alive(b + 1)))}+ live copies.`} />
    </Frame>
  )
}

/* ---------- 05: Docker ---------- */
export function DockerViz() {
  const [built, setBuilt] = useState(false)
  const [containers, setContainers] = useState(0)
  return (
    <Frame title="From Dockerfile to running containers" onReset={() => { setBuilt(false); setContainers(0) }}>
      <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr_auto_1.3fr]">
        <div className="rounded-2xl bg-canvas p-4">
          <div className="text-sm font-semibold">Dockerfile</div>
          <pre className="mt-2 text-xs leading-relaxed text-muted">{'which base image to use\nwhat software to install\nhow to configure the environment'}</pre>
        </div>
        <button className="btn btn-primary" onClick={() => setBuilt(true)} disabled={built}>
          docker build
        </button>
        <motion.div animate={{ opacity: built ? 1 : 0.3, scale: built ? 1 : 0.95 }} className="rounded-2xl border-2 border-dashed border-ink p-4 text-center">
          <div className="text-sm font-semibold">Image</div>
          <div className="text-xs text-muted">Java · Spark · Python · libraries</div>
        </motion.div>
        <button className="btn btn-primary" onClick={() => setContainers((c) => Math.min(c + 1, 4))} disabled={!built}>
          docker run
        </button>
        <div className="flex min-h-24 flex-wrap gap-2">
          <AnimatePresence>
            {Array.from({ length: containers }, (_, i) => (
              <motion.div key={i} initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} className="rounded-xl px-3 py-2 text-xs font-semibold text-white" style={{ background: pcolor(i) }}>
                container {i + 1}
              </motion.div>
            ))}
          </AnimatePresence>
          {!containers && <span className="self-center text-sm text-muted">No containers yet</span>}
        </div>
      </div>
      <DocNote q={[N.imageClass, N.anywhere]} />
    </Frame>
  )
}

/* ---------- 11: managed vs external table ---------- */
export function TablesViz() {
  const [kind, setKind] = useState<'managed' | 'external'>('managed')
  const [dropped, setDropped] = useState(false)
  const filesGone = dropped && kind === 'managed'
  return (
    <Frame title="DROP TABLE: what survives?" onReset={() => setDropped(false)}>
      <div className="flex flex-wrap items-center gap-4">
        <Seg label="Table type" value={kind} onChange={(v) => { setKind(v); setDropped(false) }} options={[{ value: 'managed', label: 'Managed' }, { value: 'external', label: 'External' }]} />
        <button className="btn btn-primary" onClick={() => setDropped(true)} disabled={dropped}>
          <Trash2 size={16} /> DROP TABLE orders
        </button>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center gap-2 font-semibold"><Database size={16} /> Metastore</div>
          <AnimatePresence>
            {!dropped && (
              <motion.div exit={{ opacity: 0, x: 40 }} className="mt-3 rounded-lg bg-white p-2 font-mono text-xs ring-1 ring-line">
                orders (id INT, amount DOUBLE)
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="rounded-2xl bg-canvas p-4">
          <div className="flex items-center gap-2 font-semibold"><Folder size={16} /> {kind === 'managed' ? '<warehouse_dir>/orders/' : "LOCATION '/data/orders_external'"}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <AnimatePresence>
              {!filesGone &&
                [0, 1, 2].map((i) => (
                  <motion.span key={i} exit={{ opacity: 0, y: 30, rotate: 12 }} transition={{ delay: i * 0.08 }} className="rounded-lg px-2 py-1 font-mono text-xs text-white" style={{ background: pcolor(i) }}>
                    part-0000{i}.parquet
                  </motion.span>
                ))}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <DocNote q={kind === 'managed' ? [N.managed, N.managedDrop] : [N.extMeta, N.extDrop]} />
    </Frame>
  )
}

/* ---------- 12: partitionBy + pruning ---------- */
const SAMPLE = [
  ['DELIVERED', 'Goa'],
  ['PLACED', 'Punjab'],
  ['DELIVERED', 'Assam'],
  ['CANCELLED', 'Goa'],
  ['PLACED', 'Goa'],
  ['DELIVERED', 'Punjab'],
  ['SHIPPED', 'Assam'],
  ['DELIVERED', 'Goa'],
]
export function WriterViz() {
  const [by, setBy] = useState<'none' | 'order_status' | 'state'>('order_status')
  const [filter, setFilter] = useState(false)
  const groups = useMemo(() => {
    if (by === 'none') return [{ key: 'part-00000.csv', rows: SAMPLE }]
    const col = by === 'order_status' ? 0 : 1
    const m = new Map<string, string[][]>()
    SAMPLE.forEach((r) => m.set(r[col], [...(m.get(r[col]) ?? []), r]))
    return [...m.entries()].map(([k, rows]) => ({ key: `${by}=${k}/`, rows }))
  }, [by])
  const target = by === 'order_status' ? 'order_status=DELIVERED/' : by === 'state' ? 'state=Goa/' : null
  return (
    <Frame title="partitionBy writes folders, filters skip them" hint="Sample rows for illustration">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Partition column" value={by} onChange={(v) => { setBy(v); setFilter(false) }} options={[{ value: 'none', label: 'No partitionBy' }, { value: 'order_status', label: 'order_status' }, { value: 'state', label: 'state' }]} />
        <button className="btn btn-ghost" onClick={() => setFilter((f) => !f)} aria-pressed={filter}>
          {filter ? 'Clear filter' : by === 'state' ? "Read where state = 'Goa'" : "Read where order_status = 'DELIVERED'"}
        </button>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {groups.map((g, gi) => {
          const read = !filter || target === null || g.key === target
          return (
            <motion.div key={g.key} layout animate={{ opacity: read ? 1 : 0.3 }} className="rounded-2xl bg-canvas p-3">
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold"><Folder size={14} /> {g.key}</div>
              <div className="mt-2 space-y-1">
                {g.rows.map((r, i) => (
                  <motion.div layoutId={`${r.join()}-${i}-${gi}`} key={i} className="flex gap-2 rounded-md bg-white px-2 py-1 text-xs ring-1 ring-line">
                    {by !== 'order_status' && <span>{r[0]}</span>}
                    {by !== 'state' && <span className="text-muted">{r[1]}</span>}
                  </motion.div>
                ))}
              </div>
              {filter && target && <div className={`mt-2 text-xs font-semibold ${read ? 'text-good' : 'text-muted'}`}>{read ? 'read' : 'skipped'}</div>}
            </motion.div>
          )
        })}
      </div>
      <DocNote q={[N.partCols, N.lowCard]} />
    </Frame>
  )
}

/* ---------- 22: Parquet columnar ---------- */
const PQ = [
  ['1', 'A', 'BLR'],
  ['2', 'B', 'DEL'],
  ['3', 'C', 'MYS'],
  ['4', 'D', 'MYS'],
  ['5', 'E', 'MYS'],
]
const COLS = ['id', 'name', 'city']
export function ParquetViz() {
  const [layout, setLayout] = useState<'row' | 'col'>('col')
  const [query, setQuery] = useState<'all' | 'id'>('id')
  const [dict, setDict] = useState(false)
  const cellsRead = query === 'all' || layout === 'row' ? 15 : 5
  const dictMap: Record<string, string> = { BLR: '1', DEL: '2', MYS: '3' }
  return (
    <Frame title="Row vs columnar storage" hint="Example table from the notes">
      <div className="flex flex-wrap gap-3">
        <Seg label="Layout" value={layout} onChange={setLayout} options={[{ value: 'row', label: 'Row (CSV)' }, { value: 'col', label: 'Columnar (Parquet)' }]} />
        <Seg label="Query" value={query} onChange={setQuery} options={[{ value: 'id', label: 'select id' }, { value: 'all', label: 'select *' }]} />
        {layout === 'col' && (
          <button className="btn btn-ghost" aria-pressed={dict} onClick={() => setDict((d) => !d)}>
            {dict ? 'Show raw city values' : 'Dictionary-encode city'}
          </button>
        )}
      </div>
      <div className="mt-5 space-y-2">
        {layout === 'row'
          ? PQ.map((r, i) => (
              <motion.div layout key={i} className="flex gap-1">
                {r.map((c, j) => (
                  <span key={j} className="grid h-9 w-14 place-items-center rounded-lg font-mono text-sm text-white ring-2 ring-p5" style={{ background: pcolor(j) }}>
                    {c}
                  </span>
                ))}
              </motion.div>
            ))
          : COLS.map((name, j) => {
              const hit = query === 'all' || name === 'id'
              return (
                <motion.div layout key={name} className="flex items-center gap-1">
                  <span className="w-12 text-sm font-semibold">{name}</span>
                  {PQ.map((r, i) => (
                    <motion.span
                      key={i}
                      animate={{ opacity: hit ? 1 : 0.25 }}
                      className={`grid h-9 w-11 place-items-center rounded-lg font-mono text-sm text-white ${hit ? 'ring-2 ring-p5' : ''}`}
                      style={{ background: pcolor(j) }}
                    >
                      {dict && name === 'city' ? dictMap[r[2]] : r[j]}
                    </motion.span>
                  ))}
                  {dict && name === 'city' && <span className="ml-2 font-mono text-xs text-muted">{'{BLR:1 , DEL:2 , MYS:3}'}</span>}
                </motion.div>
              )
            })}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:max-w-md">
        <Stat label="Cells scanned" value={`${cellsRead} / 15`} tone={cellsRead < 15 ? 'var(--color-good)' : undefined} />
        <Stat label="Columns read" value={query === 'id' && layout === 'col' ? 'only id' : 'all'} />
      </div>
      <DocNote q={[N.columnar, N.benefits]} />
    </Frame>
  )
}

/* ---------- 21: schema evolution / mergeSchema ---------- */
export function SchemaViz() {
  const [merge, setMerge] = useState(false)
  const [picked, setPicked] = useState<0 | 1>(0)
  const base = ['order_id', 'customer_id', 'unit_price', 'quantity']
  const files = [
    { name: 'part-0 (original write)', cols: base },
    { name: 'part-1 (appended)', cols: [...base, 'sales'] },
  ]
  const schema = merge ? [...base, 'sales'] : files[picked].cols
  return (
    <Frame title="Appending a new column" hint="The notes' demo: sales is added in a later write">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="mergeSchema" value={merge ? 'on' : 'off'} onChange={(v) => setMerge(v === 'on')} options={[{ value: 'off', label: 'Default read' }, { value: 'on', label: 'mergeSchema = true' }]} />
        {!merge && (
          <button className="btn btn-ghost" onClick={() => setPicked((p) => (p ? 0 : 1))}>
            Spark happens to pick {files[picked ? 0 : 1].name.split(' ')[0]}
          </button>
        )}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {files.map((f, i) => (
          <div key={i} className={`rounded-2xl p-3 ring-2 ${!merge && picked === i ? 'ring-p1' : 'ring-transparent'} bg-canvas`}>
            <div className="text-sm font-semibold">{f.name}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {f.cols.map((c) => (
                <span key={c} className={`rounded-md px-2 py-0.5 font-mono text-xs ${c === 'sales' ? 'bg-p2 text-white' : 'bg-white ring-1 ring-line'}`}>
                  {c}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-2xl bg-ink p-4 text-white">
        <div className="text-sm text-white/60">Schema Spark reads</div>
        <div className="mt-2 flex flex-wrap gap-1">
          <AnimatePresence>
            {schema.map((c) => (
              <motion.span layout key={c} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className={`rounded-md px-2 py-0.5 font-mono text-xs ${c === 'sales' ? 'bg-p2' : 'bg-white/15'}`}>
                {c}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      </div>
      <DocNote q={merge ? [N.union, N.missingNull] : [N.oneFile, N.notGuaranteed]} />
    </Frame>
  )
}
