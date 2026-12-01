import type { ComponentType } from 'react'
import type { VizId } from '../../content/types'
import { AggregateViz, AqeViz, CacheViz, CatalystViz, ExecutorsViz, JoinsViz, MemoryViz } from './Optimize'
import { LambdaViz, LazyDagViz, MapReduceViz, NarrowWideViz, PartitionsViz, RepartitionViz, SparkRunViz, UdfViz, WindowViz } from './Execution'
import { DeltaViz, SubmitViz, YarnViz } from './Platform'
import { DockerViz, HdfsViz, ParquetViz, ScalingViz, SchemaViz, TablesViz, WriterViz } from './Storage'

export const VIZ: Record<VizId, ComponentType> = {
  scaling: ScalingViz,
  hdfs: HdfsViz,
  mapreduce: MapReduceViz,
  'spark-run': SparkRunViz,
  docker: DockerViz,
  lambda: LambdaViz,
  'lazy-dag': LazyDagViz,
  partitions: PartitionsViz,
  'narrow-wide': NarrowWideViz,
  repartition: RepartitionViz,
  window: WindowViz,
  udf: UdfViz,
  tables: TablesViz,
  writer: WriterViz,
  cache: CacheViz,
  joins: JoinsViz,
  aggregate: AggregateViz,
  catalyst: CatalystViz,
  aqe: AqeViz,
  executors: ExecutorsViz,
  submit: SubmitViz,
  schema: SchemaViz,
  parquet: ParquetViz,
  delta: DeltaViz,
  yarn: YarnViz,
  memory: MemoryViz,
}
