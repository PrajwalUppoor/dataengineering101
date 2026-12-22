/**
 * Every SQL lab is executed with the Node build of DuckDB-WASM (the same engine the browser
 * loads). The solution must return exactly the expected rows, and the starting query must not
 * (it either errors or returns something else), so each lab really asks the learner to change it.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { modules } from '../../src/content'
import { formatCell, runLab, sameRows, toResult, type QueryFn } from '../../src/lib/sql'
import { nodeQuery } from '../duckdb'

let q: QueryFn
beforeAll(async () => {
  q = await nodeQuery()
})

const labs = modules.flatMap((m) => m.sections.filter((s) => s.lab).map((s) => [`${m.num} ${s.lab!.title}`, s.lab!] as const))

describe('SQL labs run on DuckDB', () => {
  it('there is a lab in most SQL sections', () => {
    expect(labs.length).toBeGreaterThanOrEqual(6)
  })

  it.each(labs)('%s: the solution returns the expected rows', async (_t, lab) => {
    const r = await runLab(q, lab.setup, lab.solution)
    expect(r.rows).toEqual(lab.expect)
  })

  it.each(labs)('%s: the starting query does not already pass', async (_t, lab) => {
    let passes = false
    try {
      passes = sameRows((await runLab(q, lab.setup, lab.start)).rows, lab.expect)
    } catch {
      passes = false
    }
    expect(passes).toBe(false)
  })

  it('each run starts from a clean schema', async () => {
    await runLab(q, 'CREATE TABLE leftover AS SELECT 1 x;', 'SELECT * FROM leftover')
    await expect(runLab(q, '', 'SELECT * FROM leftover')).rejects.toThrow(/leftover/)
  })
})

describe('result formatting', () => {
  it('formats decimals, dates, timestamps, big integers, lists and nulls', async () => {
    const r = await runLab(q, '', "SELECT 10.5 AS d, SUM(x) AS s, DATE '2025-03-01' AS dt, TIMESTAMP '2025-01-02 03:04:05' AS ts, [1, 2] AS l, NULL AS n, 'a' AS t, true AS b FROM (VALUES (1), (2)) v(x)")
    expect(r.columns).toEqual(['d', 's', 'dt', 'ts', 'l', 'n', 't', 'b'])
    expect(r.rows).toEqual([[10.5, 3, '2025-03-01', '2025-01-02 03:04:05', '[1,2]', null, 'a', true]])
  })

  it('keeps duplicate column names apart', async () => {
    expect((await runLab(q, '', 'SELECT 1 AS x, 2 AS x')).rows).toEqual([[1, 2]])
  })

  it('handles bigint and empty results', async () => {
    expect(formatCell(BigInt(7), 'Int64')).toBe(7)
    const empty = toResult(await q('SELECT 1 AS a WHERE false'))
    expect(empty).toEqual({ columns: ['a'], rows: [] })
  })

  it('compares rows by order and value', () => {
    expect(sameRows([[1, 'a']], [[1, 'a']])).toBe(true)
    expect(sameRows([[0.1 + 0.2]], [[0.3]])).toBe(true)
    expect(sameRows([[1]], [[2]])).toBe(false)
    expect(sameRows([[1]], [[1], [2]])).toBe(false)
    expect(sameRows([[1, 2]], [[1]])).toBe(false)
  })
})

describe('SQL simulators agree with DuckDB', () => {
  it('order-of-evaluation steps match what DuckDB returns', async () => {
    const { ORDER_DATA, ORDER_SQL, orderSteps } = await import('../../src/components/viz/Research')
    const setup = `CREATE TABLE orders AS SELECT * FROM (VALUES ${ORDER_DATA.map(([c, a]) => `('${c}', ${a})`).join(', ')}) t(cust, amt);`
    const steps = orderSteps()
    const final = await runLab(q, setup, ORDER_SQL.map(([, l]) => l).join('\n'))
    expect(final.rows).toEqual(steps[steps.length - 1].rows)
    const where = await runLab(q, setup, 'SELECT count(*) FROM orders WHERE amt > 5')
    expect(where.rows[0][0]).toBe(steps[1].rows.length)
    const having = await runLab(q, setup, 'SELECT count(*) FROM (SELECT cust FROM orders WHERE amt > 5 GROUP BY cust HAVING SUM(amt) > 20)')
    expect(having.rows[0][0]).toBe(steps[3].rows.length)
  })

  it.each([5, null])('three-valued logic for x = %s matches DuckDB', async (x) => {
    const { NULL_EXPRS, nullCases } = await import('../../src/components/viz/Research')
    const lit = x === null ? 'NULL::INTEGER' : String(x)
    const sql = `SELECT ${NULL_EXPRS.map((e) => e.replace(/\bx\b/g, `(${lit})`)).join(', ')}`
    const row = (await runLab(q, '', sql)).rows[0]
    const mine = nullCases(x)
    NULL_EXPRS.forEach((e, i) => {
      const db = row[i] === null ? 'NULL' : row[i] === true ? 'TRUE' : row[i] === false ? 'FALSE' : row[i]
      expect(mine[e], e).toBe(db)
    })
  })

  it('AVG skips the null as the simulator shows', async () => {
    const { AVG_VALUES } = await import('../../src/components/viz/Research')
    const r = await runLab(q, '', `SELECT SUM(v), AVG(v) FROM (VALUES ${AVG_VALUES.map((v) => `(${v ?? 'NULL'})`).join(', ')}) t(v)`)
    expect(r.rows).toEqual([[50, 12.5]])
  })

  it('sparse-window results match the note\'s two queries', async () => {
    const { SPARSE, sparseResult } = await import('../../src/components/viz/Research')
    const setup = `CREATE TABLE sales AS SELECT * FROM (VALUES ${SPARSE.sales.map(([i, m, a]) => `('${i}', DATE '${m}', ${a})`).join(', ')}) t(item, month, amt);`
    const naive = await runLab(q, setup, `SELECT item, r FROM (SELECT item, month, SUM(amt) OVER (PARTITION BY item ORDER BY month
        RANGE BETWEEN INTERVAL 2 MONTH PRECEDING AND CURRENT ROW) r FROM sales) WHERE month = DATE '2025-03-01' ORDER BY item`)
    const fixed = await runLab(q, setup, `WITH months AS (SELECT DATE '2025-01-01' + INTERVAL (m) MONTH AS month FROM range(3) t(m)),
        grid AS (SELECT DISTINCT item, months.month FROM sales, months)
        SELECT g.item, SUM(s.amt) FROM grid g LEFT JOIN sales s
          ON s.item = g.item AND s.month BETWEEN g.month - INTERVAL 2 MONTH AND g.month
        WHERE g.month = DATE '2025-03-01' GROUP BY 1 ORDER BY 1`)
    expect(naive.rows).toEqual(sparseResult('window'))
    expect(fixed.rows).toEqual(sparseResult('dimension'))
  })
})
