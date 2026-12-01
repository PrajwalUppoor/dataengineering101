import type { Module, Track } from './types'
import { m01_05 } from './m01-05'
import { m06_10 } from './m06-10'
import { m11_17 } from './m11-17'
import { m18_25 } from './m18-25'
import { enrich } from './enrich'

export const modules: Module[] = enrich([...m01_05, ...m06_10, ...m11_17, ...m18_25].sort((a, b) => a.num - b.num))

export const tracks: Track[] = [
  { id: 'foundations', title: 'Foundations', blurb: 'Why Big Data needed new tools, and how Hadoop and Spark answered.', modules: [1, 2, 3, 4, 5, 6, 7], color: '#2F6BFF' },
  { id: 'dataframes', title: 'DataFrames & tables', blurb: 'Read, shape, write and cache data with the high-level APIs.', modules: [8, 9, 10, 11, 12, 13, 14], color: '#19B39C' },
  { id: 'optimization', title: 'Under the hood', blurb: 'Joins, aggregates, Catalyst, AQE and sizing executors.', modules: [15, 16, 17, 18, 19], color: '#FF8A3D' },
  { id: 'production', title: 'Formats & production', blurb: 'spark-submit, JSON, Parquet, Delta Lake, YARN and memory.', modules: [20, 21, 22, 23, 24, 25], color: '#E64C8A' },
]

export const moduleByNum = (n: number) => modules.find((m) => m.num === n)
export const moduleBySlug = (s: string) => modules.find((m) => m.slug === s)
export const trackOf = (n: number) => tracks.find((t) => t.modules.includes(n))!
