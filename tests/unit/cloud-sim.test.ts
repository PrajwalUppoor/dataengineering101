/** Cloud / DevOps / AI simulators, checked against the research notes' worked examples and verified blocks. */
import { describe, expect, it } from 'vitest'
import { CHUNK_TEXT, GENERATED_SQL, RRF_LISTS, TF_USERS, adfRun, chunkText, rrf, runGenerated, adoQueue, adoRun, cronRuns, secretExposure, tfAddresses, tfApplies, tfPlan, evictionOrder, forEachRun, overLimit, qosClass, rolloutSteps, glueCost, glueRuns, partitionFetch, pipelineOutcome, timeoutBand, tumblingWaves } from '../../src/components/viz/ResearchCloud'

describe('AWS Glue (GLUE ch2-ch3, ch5, ch18)', () => {
  it('bookmarks read only new data, but a rewritten object counts as new and append-only writes duplicate it', () => {
    const runs = glueRuns(true, null)
    expect(runs[0].processed).toEqual(['Av1', 'Bv1'])
    expect(runs[1].processed).toEqual(['Av2', 'Cv1'])
    expect(runs[1].output).toEqual(['A', 'B', 'A', 'C'])
    expect(runs[2].processed).toEqual(['Dv1'])
  })
  it('without transformation_ctx every run reads everything', () => {
    expect(glueRuns(false, null)[1].processed).toHaveLength(3)
  })
  it('bounded execution without bookmarks reprocesses the same slice; with bookmarks it moves on', () => {
    expect(glueRuns(false, 1).map((r) => r.processed)).toEqual([['Av1'], ['Av2'], ['Av2']])
    expect(glueRuns(true, 1).map((r) => r.processed)).toEqual([['Av1'], ['Av2'], ['Bv1']])
  })
  it('job-side filtering fetches every partition; catalog-side returns only the matching ones', () => {
    expect(partitionFetch(3650, 7, 'job')).toEqual({ fetched: 3650, read: 7 })
    expect(partitionFetch(3650, 7, 'catalog')).toEqual({ fetched: 7, read: 7 })
  })
  it("reproduces the book's cost example and the 2–3× p95 timeout rule", () => {
    expect(glueCost(10, 0.5)).toBe(2.2)
    expect(timeoutBand(15)).toEqual([30, 45])
    expect(timeoutBand(30)[0]).toBe(60)
  })
})

describe('Azure Data Factory (ADFX ch6, ch11)', () => {
  it('reproduces the book\'s Fig 6-9 and Fig 6-10 outcomes', () => {
    expect(pipelineOutcome({ A1: ['A2', 'A3'] }, { A1: 'Failed', A2: 'Succeeded', A3: 'Skipped' }).outcome).toBe('Failed')
    expect(pipelineOutcome({ A1: ['A2'] }, { A1: 'Failed', A2: 'Succeeded' }).outcome).toBe('Succeeded')
  })
  it('the logger pair reports Failed when Copy fails; without the success logger a handled failure reports Succeeded', () => {
    expect(adfRun(true, true, true).outcome).toBe('Failed')
    expect(adfRun(true, false, true).outcome).toBe('Succeeded')
    expect(adfRun(false, true, true).outcome).toBe('Succeeded')
    expect(adfRun(true, false, false).outcome).toBe('Failed')
  })
  it('a shared TRUNCATE loses rows only when iterations run in parallel; own-row cleanup is safe', () => {
    expect(forEachRun('sequential', 'truncate').target).toHaveLength(6)
    expect(forEachRun('parallel', 'truncate').target.length).toBeLessThan(6)
    expect(forEachRun('parallel', 'own-rows').target).toHaveLength(6)
    expect(forEachRun('parallel', 'truncate', 0)).toEqual({ staging: [], target: [] })
  })
  it('tumbling windows: concurrency runs windows together; a self-dependency forces one at a time', () => {
    expect(tumblingWaves(4, 2, false)).toEqual([0, 0, 1, 1])
    expect(tumblingWaves(4, 1, false)).toEqual([0, 1, 2, 3])
    expect(tumblingWaves(4, 4, true)).toEqual([0, 1, 2, 3])
  })
})

describe('Azure DevOps (AZP ch1, ch12)', () => {
  it('a push outside the branch filter never starts the pipeline', () => {
    expect(adoRun('feature/x', ['main'], [], false).started).toBe(false)
  })
  it('a failed build job skips the dependent stage; rerunning only the failed job completes the run', () => {
    const failed = adoRun('main', ['main'], ['test_windows'], false)
    expect(failed.jobs).toMatchObject({ test_windows: 'Failed', test_linux: 'Succeeded', deploy: 'Skipped' })
    const rerun = adoRun('main', ['main'], ['test_windows'], true)
    expect(rerun.reran).toEqual(['test_windows'])
    expect(rerun.jobs.deploy).toBe('Succeeded')
  })
  it('jobs queue when parallel jobs run out, and forever with an unmet demand', () => {
    expect(adoQueue(4, 1)).toEqual([0, 1, 2, 3])
    expect(adoQueue(4, 2)).toEqual([0, 0, 1, 1])
    expect(adoQueue(3, 4, 1)).toEqual([0, 0, null])
  })
})

describe('Kubernetes (KP ch2, KUR ch10, KUR ch12)', () => {
  it('QoS classes match the note\'s Python model', () => {
    expect(qosClass({})).toBe('BestEffort')
    expect(qosClass({ cpuReq: 0.5, memReq: 2, memLim: 2 })).toBe('Burstable')
    expect(qosClass({ cpuReq: 1, cpuLim: 1, memReq: 2, memLim: 2 })).toBe('Guaranteed')
    expect(qosClass({ cpuLim: 1, memLim: 2 })).toBe('Guaranteed')
  })
  it('Best-Effort is evicted first and Guaranteed last; CPU throttles, memory kills', () => {
    expect(evictionOrder([['g', { cpuLim: 1, memLim: 1 }], ['b', { memReq: 1 }], ['e', {}]])).toEqual(['e', 'b', 'g'])
    expect(overLimit('cpu', 2, 1)).toBe('throttled')
    expect(overLimit('memory', 2, 1)).toBe('killed')
    expect(overLimit('cpu', 2)).toBe('runs')
  })
  it("reproduces KUR's rollout: 4 replicas, maxUnavailable 50%, four steps at half capacity", () => {
    const s = rolloutSteps(4, 2, 0)
    expect(s).toHaveLength(5)
    expect(Math.min(...s.map((x) => x.old + x.new))).toBe(2)
    expect(s.at(-1)).toEqual({ old: 0, new: 4 })
  })
  it('maxSurge 1 with maxUnavailable 0 never drops capacity and never exceeds 5 Pods (the note\'s rolling_bounds)', () => {
    const s = rolloutSteps(4, 0, 1)
    expect(Math.min(...s.map((x) => x.old + x.new))).toBe(4)
    expect(Math.max(...s.map((x) => x.old + x.new))).toBe(5)
    expect(s.at(-1)).toEqual({ old: 0, new: 4 })
    expect(rolloutSteps(4, 0, 0)).toHaveLength(1)
    expect(rolloutSteps(4, 1, 0, 'Recreate')[1]).toEqual({ old: 0, new: 0 })
  })
  it('concurrencyPolicy: Allow overlaps, Forbid skips, Replace cancels', () => {
    expect(cronRuns('Allow', 90).peak).toBe(2)
    expect(cronRuns('Forbid', 90).events).toEqual(['started', 'skipped', 'started', 'skipped', 'started'])
    expect(cronRuns('Replace', 90).events).toEqual(['started', 'replaced', 'replaced', 'replaced', 'replaced'])
    expect(cronRuns('Replace', 90).peak).toBe(1)
    expect(cronRuns('Allow', 45).peak).toBe(1)
  })
})

describe('Terraform (TFUR ch3, ch5, ch6)', () => {
  it("reproduces the note's count vs for_each plans", () => {
    const after = ['neo', 'morpheus']
    expect(tfPlan(tfAddresses(TF_USERS, 'count'), tfAddresses(after, 'count'))).toEqual([['destroy', 'aws_iam_user.example[2]'], ['replace', 'aws_iam_user.example[1]']])
    expect(tfPlan(tfAddresses(TF_USERS, 'for_each'), tfAddresses(after, 'for_each'))).toEqual([['destroy', 'aws_iam_user.example["trinity"]']])
    expect(tfPlan(tfAddresses(TF_USERS, 'count'), tfAddresses(['neo', 'trinity'], 'count'))).toEqual([['destroy', 'aws_iam_user.example[2]']])
    expect(tfPlan(tfAddresses(['neo'], 'count'), tfAddresses(['neo', 'x'], 'count'))).toEqual([['create', 'aws_iam_user.example[1]']])
  })
  it('without locking, concurrent applies lose a resource from state; with locking both survive', () => {
    expect(tfApplies(false).state.resources).toEqual(['vpc', 'queue'])
    expect(tfApplies(true).state).toEqual({ serial: 3, resources: ['vpc', 'bucket', 'queue'] })
    expect(tfApplies(true).log[2]).toBe('B waits for the lock')
  })
  it('sensitive hides output only; state and plan files always hold the secret', () => {
    expect(secretExposure('Vault', true)).toEqual({ tfFiles: false, cliOutput: false, stateFile: true, planFile: true })
    expect(secretExposure('hard-coded', false).tfFiles).toBe(true)
  })
})

describe('AI for data engineering (AIE ch6, DEAWS ch8)', () => {
  it("reproduces the note's RRF numbers", () => {
    const fused = rrf([RRF_LISTS.bm25, RRF_LISTS.dense])
    expect(fused.map((f) => f[0])).toEqual(['network-faq', 'EADDRNOTAVAIL-runbook', 'ports-guide'])
    expect(Math.abs(fused[0][1] - (1 / 62 + 1 / 61))).toBeLessThan(1e-12)
    const simple = new Map(rrf([['d1', 'd2'], ['d2', 'd1']], 0))
    expect(simple.get('d1')).toBe(1.5)
    expect(simple.get('d2')).toBe(1.5)
  })
  it("reproduces the note's chunking example", () => {
    const plain = chunkText(CHUNK_TEXT, 14, 0)
    expect(plain[0]).toBe('I left my wife')
    expect(plain.some((p) => p.includes('wife a note'))).toBe(false)
    expect(chunkText(CHUNK_TEXT, 14, 10).some((p) => p.includes('wife a note'))).toBe(true)
    expect(() => chunkText(CHUNK_TEXT, 5, 5)).toThrow()
  })
  it('a read-only connection refuses every generated write; reads still answer', () => {
    expect(runGenerated(GENERATED_SQL.answer, true)).toMatchObject({ ok: true, result: '4' })
    expect(runGenerated(GENERATED_SQL.injected, true).ok).toBe(false)
    expect(runGenerated(GENERATED_SQL.update, true).ok).toBe(false)
    expect(runGenerated(GENERATED_SQL.injected, false).rowsLeft).toBe(0)
    expect(runGenerated(GENERATED_SQL.update, false).result).toBe('1 row changed')
  })
})
