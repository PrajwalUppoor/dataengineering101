import { describe, expect, it } from 'vitest'
import { PRESETS, STEP_LABEL, generate, newStep, schemaTrail, type Scenario, type Step } from '../src/lib/engine/builder'
import { EXAMPLES } from '../src/lib/engine/examples'
import { runScript } from '../src/lib/engine/runner'

describe('playground examples (adapted from the course demos)', () => {
  it.each(EXAMPLES.map((e) => [e.id, e] as const))('%s runs', (id, e) => {
    const r = runScript(e.code)
    if (id === 'driver-oom') {
      expect(r.error?.kind).toBe('OutOfMemoryError')
      return
    }
    expect(r.error).toBeUndefined()
    // getNumPartitions() is not an action, so the partitions demo runs no job (just like Spark)
    if (id === 'partitions') expect(r.report.jobs.length).toBe(0)
    else expect(r.report.jobs.length).toBeGreaterThan(0)
  })
})

describe('scenario builder', () => {
  it.each(PRESETS.map((p) => [p.id, p] as const))('preset %s generates runnable PySpark', (_id, p) => {
    const r = runScript(generate(p.scenario))
    expect(r.error).toBeUndefined()
    expect(schemaTrail(p.scenario).every((s) => !s.error)).toBe(true)
  })

  it('every step type compiles and runs on orders', () => {
    const cols = ['order_id', 'customer_id', 'product_id', 'unit_price', 'order_date', 'order_status', 'state', 'quantity']
    for (const k of Object.keys(STEP_LABEL) as Step['k'][]) {
      const sc: Scenario = { source: 'orders', steps: [newStep(k, cols)], sink: { k: 'count' }, aqe: null, shufflePartitions: null }
      const r = runScript(generate(sc))
      expect(r.error, `${k}: ${r.error?.message}\n${generate(sc)}`).toBeUndefined()
    }
  })

  it('wide steps add stages in the twin', () => {
    const base: Scenario = { source: 'orders', steps: [], sink: { k: 'write', path: '', format: 'noop', mode: 'overwrite', partitionBy: '' }, aqe: null, shufflePartitions: null }
    const narrow = runScript(generate({ ...base, steps: [newStep('filter', ['order_status'])] }))
    const wide = runScript(generate({ ...base, steps: [newStep('filter', ['order_status']), newStep('groupBy', ['state'])] }))
    expect(narrow.report.jobs.at(-1)!.stages.length).toBe(1)
    expect(wide.report.jobs.at(-1)!.stages.length).toBe(2)
  })
})
