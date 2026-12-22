/** The modelling simulators' numbers, checked against DuckDB running the research note's own examples. */
import { beforeAll, describe, expect, it } from 'vitest'
import { BALANCES, RATIO_SALES, SCD_HISTORY, SCD_SALES, balanceSum, costRatio, hashKey, scdDim, scdReport, vaultLoad } from '../../src/components/viz/ResearchModelling'
import { runLab, type QueryFn } from '../../src/lib/sql'
import { nodeQuery } from '../duckdb'

let q: QueryFn
beforeAll(async () => {
  q = await nodeQuery()
})
const one = async (setup: string, sql: string) => (await runLab(q, setup, sql)).rows

describe('additivity (DWT ch2)', () => {
  const setup = `CREATE TABLE fct_balance AS SELECT * FROM (VALUES ${BALANCES.map(([d, a, b]) => `(${d}, '${a}', ${b})`).join(', ')}) t(date_key, acct, balance);
CREATE TABLE fct_sales AS SELECT * FROM (VALUES ${RATIO_SALES.map(([c, r]) => `(${c}.0, ${r}.0)`).join(', ')}) t(cost, revenue);`
  it('sums across accounts on one day, but double counts across days', async () => {
    expect(await one(setup, 'SELECT SUM(balance) FROM fct_balance WHERE date_key = 20250102')).toEqual([[balanceSum('accounts').sum]])
    expect(await one(setup, "SELECT SUM(balance) FROM fct_balance WHERE acct = 'A'")).toEqual([[balanceSum('time').sum]])
    expect(await one(setup, "SELECT balance FROM fct_balance WHERE acct = 'A' ORDER BY date_key DESC LIMIT 1")).toEqual([[balanceSum('time').latestA]])
    expect([balanceSum('accounts').sum, balanceSum('time').sum, balanceSum('time').latestA]).toEqual([170, 200, 100])
  })
  it('average of ratios vs ratio of sums', async () => {
    const [[avg]] = await one(setup, 'SELECT AVG(cost / revenue)::DOUBLE FROM fct_sales')
    const [[sums]] = await one(setup, 'SELECT (SUM(cost) / SUM(revenue))::DOUBLE FROM fct_sales')
    expect(costRatio('avg')).toBeCloseTo(avg as number, 9)
    expect(costRatio('sums')).toBeCloseTo(sums as number, 9)
    expect([+costRatio('avg').toFixed(4), +costRatio('sums').toFixed(4)]).toEqual([0.4505, 0.0827])
  })
})

describe('slowly changing dimensions (the note\'s window-function Type 2 / Type 6 / Type 7 example)', () => {
  const setup = `CREATE TABLE src AS SELECT * FROM (VALUES ${SCD_HISTORY.map(([t, d]) => `(100, '${t}', DATE '${d}')`).join(', ')}) t(customer_id, tier, ldts);
CREATE VIEW dim AS SELECT ROW_NUMBER() OVER (ORDER BY ldts) AS customer_sk, customer_id, tier, ldts AS valid_from,
  COALESCE(LEAD(ldts) OVER w, DATE '9999-12-31') AS valid_to, LEAD(ldts) OVER w IS NULL AS is_current,
  LAST_VALUE(tier) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS current_tier
  FROM src WINDOW w AS (PARTITION BY customer_id ORDER BY ldts);
CREATE TABLE sales AS SELECT * FROM (VALUES ${SCD_SALES.map(([d, a]) => `(100, DATE '${d}', ${a})`).join(', ')}) t(customer_id, sold_at, amount);`
  it('Type 2 and Type 6 dimension rows match DuckDB', async () => {
    expect(await one(setup, 'SELECT * FROM dim ORDER BY customer_sk')).toEqual(scdDim('6').rows)
    expect(scdDim('2').rows).toEqual(scdDim('6').rows.map((r) => r.slice(0, 6)))
  })
  it('as-was and as-is reports match DuckDB', async () => {
    const asWas = await one(setup, 'SELECT d.tier, SUM(amount) FROM sales s JOIN dim d ON s.customer_id = d.customer_id AND s.sold_at >= d.valid_from AND s.sold_at < d.valid_to GROUP BY 1 ORDER BY 1')
    const asIs = await one(setup, 'SELECT d.tier, SUM(amount) FROM sales s JOIN dim d ON s.customer_id = d.customer_id AND d.is_current GROUP BY 1')
    expect(scdReport('2')).toEqual(asWas)
    expect(scdReport('6', 'as-was')).toEqual(asWas)
    expect(scdReport('6', 'as-is')).toEqual(asIs)
  })
  it('Types 0, 1 and 3 keep the original, overwrite, or keep a prior column', () => {
    expect(scdDim('0').rows).toEqual([[1, 100, 'Basic']])
    expect(scdDim('1').rows).toEqual([[1, 100, 'Premium']])
    expect(scdDim('3').rows).toEqual([[1, 100, 'Premium', 'Basic']])
    expect(scdReport('0')).toEqual([['Basic', 120]])
    expect(scdReport('1')).toEqual([['Premium', 120]])
    expect(scdReport('3')).toEqual([['Premium', 120]])
  })
})

describe('Data Vault loading (the note\'s hub + satellite example)', () => {
  it('inserts 2 hub rows and 3 satellite rows; only the changed customer gets a new satellite row', () => {
    const v = vaultLoad()
    expect(v.hub).toHaveLength(2)
    expect(v.sat).toHaveLength(3)
    expect(v.sat.at(-1)!.slice(3)).toEqual(['Bo', 'Gold'])
    expect(v.log).toContain('C-1: same hash diff, no satellite row')
    expect(vaultLoad(0)).toEqual({ hub: [], sat: [], log: [] })
  })
  it('normalizes business keys before hashing', () => {
    expect(hashKey(' c-1 ')).toBe(hashKey('C-1'))
    expect(hashKey('C-1')).not.toBe(hashKey('C-2'))
  })
})
