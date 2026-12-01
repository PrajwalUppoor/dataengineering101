import { Settings2 } from 'lucide-react'
import type { ClusterConfig } from '../../lib/engine/twin'
import { Slider } from '../viz/kit'

export function ClusterPanel({ cfg, onChange, compact = false }: { cfg: ClusterConfig; onChange: (c: ClusterConfig) => void; compact?: boolean }) {
  const set = (k: keyof ClusterConfig) => (v: number | boolean) => onChange({ ...cfg, [k]: v })
  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-line" aria-label="Cluster settings">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <Settings2 size={15} /> Cluster
        <span className="ml-auto text-xs font-normal text-muted">
          {cfg.executors * cfg.executorCores} cores · {cfg.executors * cfg.executorMemoryGB} GB
        </span>
      </div>
      <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-1'}`}>
        <Slider label="Executors" value={cfg.executors} min={1} max={10} onChange={set('executors')} />
        <Slider label="Cores per executor" value={cfg.executorCores} min={1} max={8} onChange={set('executorCores')} />
        <Slider label="Executor memory" value={cfg.executorMemoryGB} min={0.5} max={16} step={0.5} onChange={set('executorMemoryGB')} format={(v) => `${v} GB`} />
        <Slider label="Driver memory" value={cfg.driverMemoryMB} min={512} max={8192} step={256} onChange={set('driverMemoryMB')} format={(v) => `${v} MB`} />
        <Slider label="spark.sql.shuffle.partitions" value={cfg.shufflePartitions} min={1} max={400} onChange={set('shufflePartitions')} />
        <Slider label="Broadcast threshold" value={cfg.broadcastMB} min={-1} max={64} onChange={set('broadcastMB')} format={(v) => (v < 0 ? 'off' : `${v} MB`)} />
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.aqe} onChange={(e) => set('aqe')(e.target.checked)} className="h-4 w-4 accent-[var(--color-p1)]" />
        Adaptive Query Execution (AQE)
      </label>
      <p className="mt-2 text-xs text-muted">spark.conf.set(...) or SparkSession.builder.config(...) in the script overrides these.</p>
    </section>
  )
}
