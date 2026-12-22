/** Streaming / orchestration / lakehouse simulators, checked against the assertions in the research notes' verified blocks. */
import { describe, expect, it } from 'vitest'
import { accumulatorValue, ansiResult, applyExpectation, branchDag, canTimeTravel, deltaSteps, icebergScan, sparkJoin, icebergState, rowChangeCost, ruleOutcome, sensorSlots, timetableRuns, wapSteps } from '../../src/components/viz/ResearchStreaming'

describe('Airflow timetables (the note\'s 3.4.1 timetable block)', () => {
  it('interval: first interval is start → start+1 day and runs after it closes; intervals are contiguous', () => {
    const [a, b] = timetableRuns('interval')
    expect(a).toEqual({ start: 0, end: 1, runAfter: 1 })
    expect(b.start).toBe(a.end)
  })
  it('trigger: runs at the scheduled time with an empty interval', () => {
    expect(timetableRuns('trigger')[0]).toEqual({ start: 0, end: 0, runAfter: 0 })
  })
  it('delta of 2 days gives 2-day intervals', () => {
    const [r] = timetableRuns('delta2')
    expect(r.end - r.start).toBe(2)
  })
})

describe('Airflow trigger rules (DPAA2 §6.4)', () => {
  it('all_success: skips and failures propagate', () => {
    expect(ruleOutcome('all_success', ['success', 'skipped'])).toBe('skipped')
    expect(ruleOutcome('all_success', ['failed', 'skipped'])).toBe('failed')
    expect(ruleOutcome('all_success', ['success', 'success'])).toBe('success')
  })
  it('none_failed tolerates skips but not failures; all_done always runs', () => {
    expect(ruleOutcome('none_failed', ['success', 'skipped'])).toBe('success')
    expect(ruleOutcome('none_failed', ['failed', 'skipped'])).toBe('failed')
    expect(ruleOutcome('all_done', ['failed'])).toBe('success')
  })
  it('the note\'s DAG: the default join is skipped after a branch, none_failed joins, cleanup always runs', () => {
    expect(branchDag('incremental', false, 'all_success')).toMatchObject({ full_refresh: 'skipped', join: 'skipped', cleanup: 'success' })
    expect(branchDag('incremental', false, 'none_failed').join).toBe('success')
    expect(branchDag('full_refresh', true, 'none_failed')).toMatchObject({ incremental: 'skipped', join: 'failed', cleanup: 'success' })
  })
})

describe('Airflow sensor deadlock (DPAA2 §7.1)', () => {
  it('3 sensors a day fill the 16-task limit by day 6 in poke mode', () => {
    expect(sensorSlots(5, 'poke')).toEqual({ waiting: 15, held: 15, blocked: false })
    expect(sensorSlots(6, 'poke')).toEqual({ waiting: 18, held: 16, blocked: true })
  })
  it('reschedule and deferrable modes hold no slot while waiting', () => {
    expect(sensorSlots(7, 'reschedule')).toEqual({ waiting: 21, held: 0, blocked: false })
    expect(sensorSlots(7, 'deferrable').held).toBe(0)
  })
})

describe('Iceberg (the note\'s pyiceberg blocks)', () => {
  it('create + 2 appends: 3 metadata files, 2 manifest lists, 2 manifests, 2 day-partitioned data files', () => {
    const s = icebergState(2)
    expect([s.metadata.length, s.lists.length, s.manifests.length, s.data.length]).toEqual([3, 2, 2, 2])
    expect(s.data.map((d) => d.split('/')[0])).toEqual(['ts_day=2025-01-01', 'ts_day=2025-01-02'])
    expect(s.current).toBe(s.metadata.at(-1))
    expect(s.lists[1].manifests).toEqual(['m1.avro', 'm2.avro'])
  })
  it('a scan for day 3 after 3 appends plans one file', () => {
    expect(icebergScan(icebergState(3), 3)).toHaveLength(1)
  })
  it('write-audit-publish: audit finds -999, publish gives 10, 20, 30, rollback gives 2 rows, the tag keeps 2 rows', () => {
    const s = wapSteps()
    expect(s[1].main).toEqual([10, 20])
    expect(s[2].audit).toEqual([-999])
    expect([...s[4].main].sort((a, b) => a - b)).toEqual([10, 20, 30])
    expect(s[5].main).toHaveLength(2)
    expect(s[5].tag).toHaveLength(2)
  })
  it('copy-on-write rewrites more rows; merge-on-read makes readers open more files until compaction', () => {
    const cow = rowChangeCost('cow', 3, false)
    const mor = rowChangeCost('mor', 3, false)
    expect(cow.rowsWritten).toBeGreaterThan(mor.rowsWritten)
    expect(mor.filesRead).toBeGreaterThan(cow.filesRead)
    expect(rowChangeCost('mor', 3, true).filesRead).toBe(cow.filesRead)
    expect(rowChangeCost('mor', 0, true).rowsWritten).toBe(0)
  })
})

describe('Spark 4 (the note\'s PySpark 4.3.0 blocks)', () => {
  it('ANSI on raises CAST_INVALID_INPUT / DIVIDE_BY_ZERO; try_* return NULL', () => {
    expect(ansiResult("CAST('abc' AS INT)", true)).toMatch(/CAST_INVALID_INPUT.*try_cast/)
    expect(ansiResult('1/0', true)).toMatch(/DIVIDE_BY_ZERO/)
    expect(ansiResult("try_cast('abc' AS INT)", true)).toBe('NULL')
    expect(ansiResult('try_divide(1, 0)', true)).toBe('NULL')
    expect(ansiResult('1/0', false)).toBe('NULL')
  })
  it('joins: small side auto-broadcast; threshold -1 gives sort-merge; hints win', () => {
    expect(sparkJoin(1, true, 'none').join).toBe('BroadcastHashJoin')
    expect(sparkJoin(1, false, 'none').join).toBe('SortMergeJoin')
    expect(sparkJoin(1, false, 'shuffle_hash')).toEqual({ join: 'ShuffledHashJoin', shuffle: true, sort: false })
    expect(sparkJoin(1, false, 'broadcast')).toEqual({ join: 'BroadcastHashJoin', shuffle: false, sort: false })
    expect(sparkJoin(50, true, 'none').join).toBe('SortMergeJoin')
  })
  it('accumulator: two actions double count; caching counts once', () => {
    expect(accumulatorValue(2, false)).toBe(20)
    expect(accumulatorValue(2, true)).toBe(10)
    expect(accumulatorValue(0, true)).toBe(0)
  })
})

describe('Databricks (the note\'s deltalake blocks)', () => {
  const s = deltaSteps()
  it('4 appends → 4 files; OPTIMIZE adds 1 and removes 4; the default VACUUM removes nothing; a forced one removes the 4', () => {
    expect(s[3].current).toHaveLength(4)
    const opt = s[4].log.at(-1)!
    expect([opt.add.length, opt.remove.length]).toEqual([1, 4])
    expect(s[4].current).toHaveLength(1)
    expect(s[5].vacuumed).toEqual([])
    expect(s[6].vacuumed).toHaveLength(4)
  })
  it('time travel works until the old files are vacuumed', () => {
    expect(canTimeTravel(s[5], 0)).toEqual({ files: ['part-0.parquet'], ok: true })
    expect(canTimeTravel(s[6], 2).ok).toBe(false)
    expect(canTimeTravel(s[6], 4).ok).toBe(true)
  })
  it('expectations: keep records violations, DROP ROW discards them, FAIL UPDATE stops', () => {
    expect(applyExpectation('keep')).toMatchObject({ violations: 2, failed: false })
    expect(applyExpectation('keep').rows).toHaveLength(5)
    expect(applyExpectation('drop').rows.map((r) => r[0])).toEqual([1, 4, 5])
    expect(applyExpectation('fail')).toEqual({ rows: [], violations: 2, failed: true })
  })
})
