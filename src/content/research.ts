import type { Module } from './types'
import { sql } from './notes/sql'
import { kafka } from './notes/kafka'
import { airflow } from './notes/airflow'
import { iceberg } from './notes/iceberg'
import { spark4 } from './notes/spark4'
import { databricks } from './notes/databricks'
import { dataModelling } from './notes/data-modelling'
import { dbt } from './notes/dbt'
import { snowflake } from './notes/snowflake'
import { cortex } from './notes/cortex'
import { glue } from './notes/glue'
import { adf } from './notes/adf'
import { azureDevops } from './notes/azure-devops'
import { kubernetes } from './notes/kubernetes'
import { terraform } from './notes/terraform'
import { aiDe } from './notes/ai-de'
import { pyNative } from './notes/py-native'
import { pyBoto3 } from './notes/py-boto3'
import { pyPandas } from './notes/py-pandas'
import { pySnowflake } from './notes/py-snowflake'
import { pyOptimize } from './notes/py-optimize'
import { pyMemory } from './notes/py-memory'
import { pyDesign } from './notes/py-design'

/**
 * Lessons built from the cited research notes in knowledge/research, one file per topic in
 * ./notes. Lesson numbers follow the tracks in ./index.ts.
 *
 * GROUND-TRUTH RULE (same as the PDF lessons): every point, callout, table cell, citation,
 * flashcard answer, correct quiz option, quiz evidence and reel line must appear in the
 * lesson's research note, compared after normalisation. tests/grounding.test.ts enforces it.
 * The notes themselves are written from O'Reilly books and cite them by chapter and section;
 * no book text is copied into the app.
 */
export const research: Module[] = [sql, dataModelling, dbt, snowflake, cortex, kafka, airflow, iceberg, spark4, databricks, glue, adf, azureDevops, kubernetes, terraform, aiDe, pyNative, pyBoto3, pyPandas, pySnowflake, pyOptimize, pyMemory, pyDesign].sort((a, b) => a.num - b.num)

/** Lesson number → its research note, relative to knowledge/. */
export const RESEARCH_DOCS: Record<number, string> = Object.fromEntries(research.map((m) => [m.num, m.file]))
