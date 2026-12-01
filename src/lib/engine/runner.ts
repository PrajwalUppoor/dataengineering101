import { EngineError } from './expr'
import { DataFrame, Session, type OutputBlock } from './frame'
import { Interpreter } from './python'
import { DEFAULT_CLUSTER, configFromConf, partitionsOf, physicalPlanText, simulate, type ClusterConfig, type TwinReport } from './twin'

export interface RunResult {
  output: OutputBlock[]
  error?: { kind: string; message: string; line?: number }
  report: TwinReport
  session: Session
  /** DataFrames bound to variables after the run, by name */
  frames: Record<string, DataFrame>
  /** the DataFrame of the last show()/collect()/write action, used by case-study checks */
  lastResult?: DataFrame
}

export function runScript(src: string, cluster: ClusterConfig = DEFAULT_CLUSTER): RunResult {
  const s = new Session()
  s.conf.set('__cores', String(cluster.executors * cluster.executorCores))
  s.conf.set('spark.sql.shuffle.partitions', String(cluster.shufflePartitions))
  s.conf.set('spark.sql.adaptive.enabled', String(cluster.aqe))
  s.conf.set('spark.sql.autoBroadcastJoinThreshold', String(cluster.broadcastMB * 1024 * 1024))
  const eff = () => configFromConf(cluster, s.conf)
  s.partitionsOf = (p) => partitionsOf(p, eff())
  s.physicalPlan = (p) => physicalPlanText(p, eff())
  const interp = new Interpreter(s)
  let error: RunResult['error']
  try {
    interp.run(src)
  } catch (e) {
    const err = e instanceof EngineError ? e : new EngineError(String((e as Error)?.message ?? e), 'SparkException')
    error = { kind: err.kind, message: err.message, line: err.line }
    s.output.push({ kind: 'error', text: `${err.kind}: ${err.message}`, line: err.line })
  }
  const report = simulate(s.actions, cluster)
  // a driver OOM in the twin fails the script at that line, like a real job would
  const oom = report.jobs.find((j) => j.failed)
  if (oom && !error) {
    error = { kind: 'OutOfMemoryError', message: oom.failed!, line: oom.line }
    s.output.push({ kind: 'error', text: oom.failed!, line: oom.line })
  }
  const frames: Record<string, DataFrame> = {}
  for (const [k, v] of interp.env) if (v instanceof DataFrame) frames[k] = v
  const lastAction = [...s.actions].reverse().find((a) => a.kind !== 'inferSchema')
  const lastResult = lastAction ? new DataFrame(s, lastAction.plan) : undefined
  return { output: s.output, error, report, session: s, frames, lastResult }
}
