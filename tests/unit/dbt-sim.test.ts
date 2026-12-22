/** dbt simulators, checked against the assertions of the research note's real dbt runs and against DuckDB. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { INC_SOURCE, INC_TARGET, dbtBuild, dbtSelect, incrementalRun } from '../../src/components/viz/ResearchModelling'
import { runLab, type QueryFn } from '../../src/lib/sql'
import { nodeQuery } from '../duckdb'
import { KNOWLEDGE_DIR } from '../corpus'

const note = readFileSync(path.join(KNOWLEDGE_DIR, 'research/tools/10-dbt.md'), 'utf8')

describe('node selection matches the dbt ls block in the note', () => {
  const cases = [...note.matchAll(/assert ls\("([^"]+)"\) == \[([^\]]*)\]/g)].map((m) => [m[1], m[2].split(',').map((s) => s.trim().replace(/"/g, ''))] as const)
  it('the note has the checked selectors', () => expect(cases.length).toBeGreaterThanOrEqual(6))
  it.each(cases)('%s', (sel, want) => expect(dbtSelect(sel)).toEqual([...want].sort()))
  it('selects nothing for an unknown name', () => expect(dbtSelect('nope')).toEqual([]))
})

describe('build statuses match the note\'s observed failing build', () => {
  const observed = Object.fromEntries([...note.matchAll(/status\["(\w+)"\] == "(\w+)"/g)].map((m) => [m[1], m[2]]))
  it('reproduces fail / skipped / error', () => {
    expect(Object.keys(observed).length).toBe(3)
    const got = Object.fromEntries(dbtBuild(true, false).map(([n, , s]) => [n, s]))
    for (const [n, s] of Object.entries(observed)) expect(got[n]).toBe(s)
  })
  it('everything succeeds without the duplicate and with a matching contract', () => {
    expect(dbtBuild(false, true).every(([, , s]) => s === 'success' || s === 'pass')).toBe(true)
  })
})

describe('incremental strategies match DuckDB', () => {
  let q: QueryFn
  beforeAll(async () => {
    q = await nodeQuery()
  })
  const vals = (rows: (string | number)[][]) => rows.map(([i, s, d]) => `(${i}, '${s}', DATE '${d}')`).join(', ')
  const setup = `CREATE TABLE tgt AS SELECT * FROM (VALUES ${vals(INC_TARGET)}) t(id, status, updated_at);
CREATE TABLE src AS SELECT * FROM (VALUES ${vals(INC_SOURCE)}) t(id, status, updated_at);`
  const fmt = (rows: unknown[][]) => rows.map((r) => [r[0], r[1], r[2]])
  const filtered = 'SELECT * FROM src WHERE updated_at > (SELECT max(updated_at) FROM tgt)'
  it('append duplicates the changed order; delete+insert and merge upsert it', async () => {
    const append = await runLab(q, setup, `INSERT INTO tgt ${filtered}; SELECT * FROM tgt ORDER BY id, updated_at`)
    expect(fmt(incrementalRun('append', true).result)).toEqual(append.rows)
    const del = await runLab(q, setup, `CREATE TEMP TABLE b AS ${filtered}; DELETE FROM tgt WHERE id IN (SELECT id FROM b); INSERT INTO tgt SELECT * FROM b; SELECT * FROM tgt ORDER BY id, updated_at`)
    expect(fmt(incrementalRun('delete+insert', true).result)).toEqual(del.rows)
    expect(incrementalRun('merge', true).result).toEqual(incrementalRun('delete+insert', true).result)
    expect(incrementalRun('delete+insert', true).read).toHaveLength(2)
  })
  it('without the filter every source row is read, with the same result', async () => {
    const r = await runLab(q, setup, `SELECT count(*) FROM src`)
    expect(incrementalRun('delete+insert', false).read.length).toBe(r.rows[0][0])
    expect(incrementalRun('delete+insert', false).result).toEqual(incrementalRun('delete+insert', true).result)
    expect(incrementalRun('full', false).result).toEqual(INC_SOURCE)
  })
})
