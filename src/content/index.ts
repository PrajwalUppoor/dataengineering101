import type { Module, Track } from './types'
import { m01_05 } from './m01-05'
import { m06_10 } from './m06-10'
import { m11_17 } from './m11-17'
import { m18_25 } from './m18-25'
import { enrich } from './enrich'
import { research } from './research'
import { addMore, addReels } from './more'
import { MORE } from './practice'

export const modules: Module[] = addReels(addMore([...enrich([...m01_05, ...m06_10, ...m11_17, ...m18_25]), ...research], MORE)).sort((a, b) => a.num - b.num)

/** Lessons built from the cited research notes rather than the course PDFs. */
export const isResearch = (m: Module) => m.books !== undefined

/** Human-readable source of a lesson, e.g. for quiz evidence. */
export const sourceLabel = (m: Module) => (isResearch(m) ? `${m.title} (research notes)` : m.file.replace(/\.pdf$/, '').replace(/_+/g, ' '))

export const tracks: Track[] = [
  { id: 'foundations', title: 'Foundations', blurb: 'Why Big Data needed new tools, and how Hadoop and Spark answered.', modules: [1, 2, 3, 4, 5, 6, 7], color: '#2F6BFF' },
  { id: 'dataframes', title: 'DataFrames & tables', blurb: 'Read, shape, write and cache data with the high-level APIs.', modules: [8, 9, 10, 11, 12, 13, 14], color: '#19B39C' },
  { id: 'optimization', title: 'Under the hood', blurb: 'Joins, aggregates, Catalyst, AQE and sizing executors.', modules: [15, 16, 17, 18, 19], color: '#FF8A3D' },
  { id: 'production', title: 'Formats & production', blurb: 'spark-submit, JSON, Parquet, Delta Lake, YARN and memory.', modules: [20, 21, 22, 23, 24, 25], color: '#E64C8A' },
  { id: 'sql-warehouses', title: 'SQL, modelling & warehouses', blurb: 'SQL, data modelling, dbt, Snowflake and Snowflake Cortex, from our cited research notes, with SQL labs that run in your browser.', modules: [26, 27, 28, 29, 30], color: '#7A5CFF' },
  { id: 'streaming-lakehouse', title: 'Streaming, orchestration & lakehouse', blurb: 'Kafka, Airflow, Apache Iceberg, Spark 4 and Databricks, from our cited research notes.', modules: [31, 32, 33, 34, 35], color: '#0E9FB8' },
  { id: 'cloud-devops-ai', title: 'Cloud, DevOps & AI', blurb: 'AWS Glue, Azure Data Factory, Azure DevOps, Kubernetes, Terraform and AI for data engineering, from our cited research notes.', modules: [36, 37, 38, 39, 40, 41], color: '#C98A00' },
  { id: 'python-de', title: 'Python for data engineering', blurb: 'Native features, boto3, pandas, Snowflake loading, optimization, memory and system design, with Python labs that run in your browser.', modules: [42, 43, 44, 45, 46, 47, 48], color: '#3F8F3A' },
]

export const moduleByNum = (n: number) => modules.find((m) => m.num === n)
export const moduleBySlug = (s: string) => modules.find((m) => m.slug === s)
export const trackOf = (n: number) => tracks.find((t) => t.modules.includes(n))!
