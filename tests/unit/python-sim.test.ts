/** Python-lesson simulators, checked against the research notes' verified code blocks. */
import { describe, expect, it } from 'vitest'
import { nodePython } from '../pyodide'
import { AGG_ROWS, ASOF_RATES, ASOF_TRADES, GIB, STAGED, bucketRun, fencingRun, rowsAfterRuns, columnBytes, refcounts, sizeWorkers, broadcastShape, queueRun, uniqueCost, billedCredits, copyDecision, creditsPerHour, asofMatch, backoffDelays, groupAgg, groupTransform, localDate, gatherRun, multipartPlan, paginate, retryLoad, sqsDeliveries, wallTime } from '../../src/components/viz/ResearchPython'

describe('Python native features (FP ch19-21, PYDOC-TASKS, AWS-BACKOFF)', () => {
  it('gather: the error reaches the caller first and the siblings finish', () => {
    const r = gatherRun('gather')
    expect(r.caller).toEqual({ at: 100, gets: 'RuntimeError raised' })
    expect(r.tasks.map((t) => t.state)).toEqual(['done', 'failed', 'done'])
  })
  it('return_exceptions=True: results in input order with the error as a value', () => {
    const r = gatherRun('gather(return_exceptions=True)')
    expect(r.caller.at).toBe(500)
    expect(r.caller.gets).toBe("['a', RuntimeError('bad failed'), 'slow']")
  })
  it('TaskGroup: siblings are cancelled and an ExceptionGroup is raised', () => {
    const r = gatherRun('TaskGroup')
    expect(r.tasks.map((t) => t.state)).toEqual(['cancelled', 'failed', 'cancelled'])
    expect(r.caller.gets).toBe('ExceptionGroup raised')
  })
  it('has the shape the books claim: threads help I/O, hurt pure-Python CPU work; processes use the cores', () => {
    expect(wallTime('I/O-bound', 'threads')).toBeLessThan(wallTime('I/O-bound', 'sequential'))
    expect(wallTime('CPU-bound', 'threads')).toBeGreaterThan(wallTime('CPU-bound', 'sequential'))
    expect(wallTime('CPU-bound', 'processes')).toBeLessThan(wallTime('CPU-bound', 'sequential'))
    expect(wallTime('CPU-bound', 'free-threaded threads')).toBeLessThan(wallTime('CPU-bound', 'sequential'))
  })
  it('backoff is capped and exponential; jitter stays under the ceiling; stacked retries multiply', () => {
    expect(backoffDelays(6, 0.01, 0.08, false)).toEqual([0.01, 0.02, 0.04, 0.08, 0.08, 0.08])
    const j = backoffDelays(6, 0.01, 0.08, true)
    j.forEach((d, n) => expect(d).toBeLessThanOrEqual(Math.min(0.08, 0.01 * 2 ** n)))
    expect(new Set(j).size).toBe(6)
    expect(retryLoad(3, 5)).toBe(243)
  })
})

describe('boto3 (B3-PAGE, S3-LIMITS, SQS-VIS, SQS-DLQ)', () => {
  it('paginates 2,500 keys in 3 calls; PageSize over 1,000 is capped; MaxItems stops early with a token', () => {
    expect(paginate(2500, 1000, null)).toEqual({ calls: [1000, 1000, 500], items: 2500, nextToken: false })
    expect(paginate(2500, 2000, null).calls).toEqual([1000, 1000, 500])
    expect(paginate(25, 10, null).calls).toEqual([10, 10, 5])
    expect(paginate(2500, 500, 1200)).toEqual({ calls: [500, 500, 200], items: 1200, nextToken: true })
  })
  it('multipart plans respect 10,000 parts and the 5 MiB minimum', () => {
    expect(multipartPlan(12, 5)).toEqual({ parts: 3, last: 2, problems: [] })
    expect(multipartPlan(100 * GIB, 8).problems).toEqual(['more than 10,000 parts'])
    expect(multipartPlan(100 * GIB, 16).problems).toEqual([])
    expect(multipartPlan(64, 4).problems).toEqual(['parts under 5 MiB'])
  })
  it('SQS: deleted in time; slow consumers are redelivered; repeated failures go to the DLQ', () => {
    expect(sqsDeliveries(20, 30, 0, 3).map((e) => e.outcome)).toEqual(['deleted'])
    expect(sqsDeliveries(20, 30, 1, 3).map((e) => e.outcome)).toEqual(['failed', 'deleted'])
    expect(sqsDeliveries(45, 30, 0, 3).map((e) => e.outcome)).toEqual(['timed out', 'timed out', 'timed out', 'to DLQ'])
    expect(sqsDeliveries(20, 30, 4, 3).at(-1)).toEqual({ at: 90, receive: 4, outcome: 'to DLQ' })
  })
})

describe('pandas (PDC ch5, ch8, ch9; PD-ASOF), checked against real pandas on Pyodide', () => {
  it('agg reduces to one row per group; transform keeps every row', () => {
    expect(groupAgg(AGG_ROWS)).toEqual([['eu', 100], ['us', 100]])
    expect(groupTransform(AGG_ROWS).map((r) => r[2])).toEqual([100, 100, 100, 100, 100])
  })
  it('merge_asof matches pandas for every direction, with and without tolerance', async () => {
    const py = await nodePython()
    await py.loadPackage(['pandas'], { messageCallback: () => {} })
    for (const direction of ['backward', 'forward', 'nearest'] as const) {
      for (const tol of [null, 10]) {
        const code = `
import pandas as pd, json
t = pd.DataFrame({"ts": pd.to_datetime("2026-01-01 10:00") + pd.to_timedelta(${JSON.stringify(ASOF_TRADES)}, unit="min")})
r = pd.DataFrame({"ts": pd.to_datetime("2026-01-01 10:00") + pd.to_timedelta(${JSON.stringify(ASOF_RATES.map((x) => x[0]))}, unit="min"), "rate": ${JSON.stringify(ASOF_RATES.map((x) => x[1]))}})
o = pd.merge_asof(t, r, on="ts", direction="${direction}"${tol ? `, tolerance=pd.Timedelta(minutes=${tol})` : ''})
json.dumps([None if pd.isna(v) else v for v in o.rate])`
        const real = JSON.parse(String(await py.runPythonAsync(code)))
        expect(ASOF_TRADES.map((t) => asofMatch(t, ASOF_RATES, direction, tol)?.[1] ?? null), `${direction} ${tol}`).toEqual(real)
      }
    }
  }, 120_000)
  it('midnight UTC lands on the previous day in US/Eastern, as tz_convert says', async () => {
    const py = await nodePython()
    await py.loadPackage(['pandas', 'tzdata'], { messageCallback: () => {} })
    const real = String(await py.runPythonAsync(`
import pandas as pd
str(pd.Timestamp("2026-01-01 00:00", tz="UTC").tz_convert("US/Eastern").date())`))
    expect(localDate('2026-01-01T00:00:00Z', -5)).toBe(real)
    expect(localDate('2026-01-01T05:00:00Z', -5)).toBe('2026-01-01')
    expect(localDate('2026-01-01T00:00:00Z', 0)).toBe('2026-01-01')
  }, 120_000)
})

describe('Snowflake loading (SFDE ch3, SF-WH)', () => {
  it('COPY skips loaded files, retries failed ones, skips uncertain ones unless asked', () => {
    expect(STAGED.map((f) => copyDecision(f))).toEqual(['skip (already loaded)', 'load', 'load', 'skip (uncertain)'])
    expect(copyDecision(STAGED[3], { loadUncertain: true })).toBe('load')
    expect(STAGED.every((f) => copyDecision(f, { force: true }) === 'load')).toBe(true)
  })
  it("reproduces the note's credit arithmetic", () => {
    expect(creditsPerHour('X-Small')).toBe(1)
    expect(creditsPerHour('Large')).toBe(8)
    expect(billedCredits('X-Small', 10)).toBe(billedCredits('X-Small', 60))
    expect(billedCredits('Medium', 600)).toBe((4 * 600) / 3600)
    expect(billedCredits('Large', 300)).toBe(billedCredits('Small', 1200))
  })
})

describe('Code optimization (HPP3 ch4, NP-BCAST, HPP3 ch9)', () => {
  it('unique names: quadratic with a list, linear with a set', () => {
    expect(uniqueCost(1000, 'list')).toBe(499_500)
    expect(uniqueCost(1000, 'set')).toBe(1000)
  })
  it('broadcastShape agrees with real NumPy on every preset pair', async () => {
    const py = await nodePython()
    await py.loadPackage(['numpy'], { messageCallback: () => {} })
    const shapes = [[3, 4], [4], [3], [3, 1], [1, 4], [2, 3, 4]]
    for (const a of shapes) for (const b of shapes) {
      const real = String(await py.runPythonAsync(`
import numpy as np
try:
    r = str(list((np.zeros(${JSON.stringify(a)}) + np.zeros(${JSON.stringify(b)})).shape))
except ValueError:
    r = "null"
r`))
      expect(JSON.stringify(broadcastShape(a, b)).replace(/,/g, ', '), `${a} + ${b}`).toBe(real === 'null' ? 'null' : real)
    }
  }, 120_000)
  it('an unbounded queue grows without limit; a bounded one caps memory and blocks the producer', () => {
    const free = queueRun(20, 3, null)
    expect(free.peak).toBe(40)
    expect(free.blocked).toBe(0)
    const capped = queueRun(20, 3, 5)
    expect(capped.peak).toBeLessThanOrEqual(5)
    expect(capped.blocked).toBeGreaterThan(0)
    expect(queueRun(10, 1, null).peak).toBe(0)
  })
})

describe('Memory management (FP ch6, PD-CAT, the note\'s size_workers)', () => {
  it('without a cycle reference counting frees both; with one, only gc.collect does', () => {
    expect(refcounts(3, false)).toEqual({ A: null, B: null, collected: 0 })
    expect(refcounts(2, false)).toEqual({ A: null, B: 1, collected: 0 })
    expect(refcounts(3, true)).toEqual({ A: 1, B: 1, collected: 0 })
    expect(refcounts(4, true)).toEqual({ A: null, B: null, collected: 2 })
  })
  it('matches CPython: gc.collect() finds the 2-object cycle', async () => {
    const py = await nodePython()
    const n = await py.runPythonAsync(`
import gc
class A: pass
class B: pass
gc.collect()
a, b = A(), B()
a.other, b.other = b, a
del a, b
gc.collect()`)
    expect(Number(n)).toBeGreaterThanOrEqual(2)
  }, 120_000)
  it('category wins at low cardinality and loses when every value is unique (sign checked against pandas)', async () => {
    expect(columnBytes(100_000, 3).category).toBeLessThan(columnBytes(100_000, 3).strings)
    expect(columnBytes(100_000, 100_000).category).toBeGreaterThan(columnBytes(100_000, 100_000).strings)
    const py = await nodePython()
    await py.loadPackage(['pandas'], { messageCallback: () => {} })
    const real = String(await py.runPythonAsync(`
import pandas as pd
low = pd.Series([("NEW","PAID","SHIPPED")[i % 3] for i in range(100_000)])
uniq = pd.Series([f"u{i:07d}" for i in range(100_000)])
f"{low.astype('category').memory_usage(deep=True) < low.memory_usage(deep=True)} {uniq.astype('category').memory_usage(deep=True) > uniq.memory_usage(deep=True)}"`))
    expect(real).toBe('True True')
  }, 120_000)
  it("reproduces the note's size_workers asserts", () => {
    expect(sizeWorkers(4096, 600, 8)).toBe(5)
    expect(sizeWorkers(4096, 600, 2)).toBe(2)
    expect(sizeWorkers(null, 600, 8)).toBe(8)
    expect(sizeWorkers(1024, 2048, 8)).toBe(1)
  })
})

describe('System design (CEDP ch4, DDIA2 ch9, the note\'s TokenBucket)', () => {
  it('only append duplicates on rerun', () => {
    expect(rowsAfterRuns('append', 3)).toBe(9)
    expect(rowsAfterRuns('delete-then-write', 3)).toBe(3)
    expect(rowsAfterRuns('merge on key', 3)).toBe(3)
  })
  it('fencing rejects the zombie, as in the note', () => {
    expect(fencingRun(true).data).toEqual(['from worker-2'])
    expect(fencingRun(false).data).toEqual(['from worker-2', 'from worker-1'])
  })
  it("reproduces the note's token bucket asserts (8 tries, +0.3 s, 8 tries, +10 s, 8 tries)", () => {
    const run = bucketRun(10, 5, [8, 0, 0, 8])
    expect(run[0].ok).toBe(5)
    expect(run[3].ok).toBe(3)
    const long = bucketRun(10, 5, [8, ...Array(100).fill(0), 8])
    expect(long.at(-1)!.ok).toBe(5)
  })
})
