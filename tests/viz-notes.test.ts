/**
 * Every caption a simulator shows is declared as [source document, verbatim text] in a NOTES_*
 * table (or an exported list of steps). Each one must be found in that PDF. A static check also
 * makes sure no simulator renders free-text captions outside these tables.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { NOTES_FOUNDATIONS } from '../src/components/viz/Foundations'
import { NOTES_DATAFRAMES } from '../src/components/viz/DataFrames'
import { NOTES_TUNING } from '../src/components/viz/Tuning'
import { NOTES_PRODUCTION } from '../src/components/viz/Production'
import { NOTES_STORAGE } from '../src/components/viz/Storage'
import { NOTES_EXECUTION, UDF_STEPS } from '../src/components/viz/Execution'
import { NOTES_OPTIMIZE } from '../src/components/viz/Optimize'
import { NOTES_PLATFORM, SUBMIT_STEP_QUOTES, YARN } from '../src/components/viz/Platform'
import { NOTES_RESEARCH } from '../src/components/viz/Research'
import { NOTES_CORTEX, NOTES_DBT, NOTES_MODELLING, NOTES_SNOWFLAKE } from '../src/components/viz/ResearchModelling'
import { NOTES_AIRFLOW, NOTES_DATABRICKS, NOTES_ICEBERG, NOTES_SPARK4 } from '../src/components/viz/ResearchStreaming'
import { NOTES_ADF, NOTES_ADO, NOTES_AI, NOTES_GLUE, NOTES_K8S, NOTES_TF } from '../src/components/viz/ResearchCloud'
import { NOTES_BOTO3, NOTES_DESIGN, NOTES_MEM, NOTES_OPT, NOTES_PANDAS, NOTES_PYNATIVE, NOTES_SFLOAD } from '../src/components/viz/ResearchPython'
import { normalize } from '../src/lib/normalize'
import { ROOT, isGrounded } from './corpus'

const tables = { NOTES_FOUNDATIONS, NOTES_DATAFRAMES, NOTES_TUNING, NOTES_PRODUCTION, NOTES_STORAGE, NOTES_EXECUTION, NOTES_OPTIMIZE, NOTES_PLATFORM, NOTES_RESEARCH, NOTES_MODELLING, NOTES_DBT, NOTES_SNOWFLAKE, NOTES_CORTEX, NOTES_AIRFLOW, NOTES_ICEBERG, NOTES_SPARK4, NOTES_DATABRICKS, NOTES_GLUE, NOTES_ADF, NOTES_ADO, NOTES_K8S, NOTES_TF, NOTES_AI, NOTES_PYNATIVE, NOTES_BOTO3, NOTES_PANDAS, NOTES_SFLOAD, NOTES_OPT, NOTES_MEM, NOTES_DESIGN }
const lists: Record<string, (readonly [number, string])[]> = {
  UDF_STEPS: UDF_STEPS.map((t) => [10, t] as const),
  YARN_STEPS: YARN.map((y) => [24, y.d] as const),
  SUBMIT_STEPS: SUBMIT_STEP_QUOTES,
}

for (const [name, notes] of [...Object.entries(tables).map(([n, t]) => [n, Object.entries(t)] as const), ...Object.entries(lists).map(([n, l]) => [n, l.map((q, i) => [String(i), q] as const)] as const)]) {
  describe(name, () => {
    it.each(notes as [string, readonly [number, string]][])('%s', (_k, [doc, text]) => {
      expect(normalize(text).length).toBeGreaterThanOrEqual(8)
      expect(isGrounded(text, doc), `not found in doc ${doc}: "${text}"`).toBe(true)
    })
  })
}

describe('simulators only show captions from the checked tables', () => {
  const dir = path.join(ROOT, 'src', 'components', 'viz')
  const files = readdirSync(dir).filter((f) => f.endsWith('.tsx'))
  it.each(files)('%s has no untyped <Note> captions', (f) => {
    const src = readFileSync(path.join(dir, f), 'utf8')
    expect(src).not.toMatch(/<Note[\s>]/)
  })
  it.each(files)('%s passes only table entries or exported lists to <DocNote q=...>', (f) => {
    const src = readFileSync(path.join(dir, f), 'utf8')
    for (const m of src.matchAll(/<DocNote([^>]*?)\/>/gs)) {
      const q = m[1].match(/q=\{(.*)\}\s*(pre=|$)/s)?.[1] ?? m[1]
      // a literal string inside q={...} would be an unchecked fact
      expect(q, `${f}: ${m[0].slice(0, 120)}`).not.toMatch(/q=\{\s*\[\s*\d+\s*,\s*['"`]/)
      expect(q).not.toMatch(/q=\{\s*['"`]/)
    }
  })
})
