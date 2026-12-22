/**
 * Engine-independent half of the SQL labs: run a lab against any DuckDB connection and turn
 * the Arrow result into plain rows. The browser uses DuckDB-WASM (src/lib/sqlBrowser.ts);
 * tests/unit/sql-labs.test.ts uses the Node build of the same engine.
 */
export type Cell = string | number | boolean | null
export interface QueryResult {
  columns: string[]
  rows: Cell[][]
}

/** The slice of an Arrow table we read. */
export interface ArrowLike {
  numRows: number
  numCols: number
  schema: { fields: { name: string; type: { toString(): string; scale?: number } }[] }
  getChildAt(i: number): { get(r: number): unknown } | null
}

export type QueryFn = (sql: string) => Promise<ArrowLike>

/** A fresh schema for every run, so one learner query can't leak tables into the next. */
export const RESET_SQL = "DROP SCHEMA IF EXISTS lab CASCADE; CREATE SCHEMA lab; SET search_path = 'lab';"

const pad = (n: number) => String(n).padStart(2, '0')
function isoDate(ms: number) {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function formatCell(v: unknown, type: { toString(): string; scale?: number }): Cell {
  if (v === null || v === undefined) return null
  const t = String(type)
  if (typeof v === 'bigint') return Number(v)
  if (t.startsWith('Decimal')) return Number(String(v)) / 10 ** (type.scale ?? 0)
  if (t.startsWith('Date') && typeof v === 'number') return isoDate(v)
  if (t.startsWith('Timestamp') && typeof v === 'number') {
    const d = new Date(v)
    return `${isoDate(v)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
  }
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v
  const arr = (v as { toArray?: () => ArrayLike<unknown> }).toArray?.() ?? (v as ArrayLike<unknown>)
  return JSON.stringify(Array.from(arr as ArrayLike<unknown>, (x) => (typeof x === 'bigint' ? Number(x) : x)))
}

export function toResult(t: ArrowLike): QueryResult {
  const fields = t.schema.fields
  const cols = fields.map((_, i) => t.getChildAt(i))
  const rows: Cell[][] = []
  for (let r = 0; r < t.numRows; r++) rows.push(fields.map((f, i) => formatCell(cols[i]?.get(r), f.type)))
  return { columns: fields.map((f) => f.name), rows }
}

/** Reset, run the lab's setup, then the learner's query. Errors propagate to the caller. */
export async function runLab(query: QueryFn, setup: string, sql: string): Promise<QueryResult> {
  await query(RESET_SQL)
  if (setup.trim()) await query(setup)
  return toResult(await query(sql))
}

/** Same rows in the same order; numbers compared with a small tolerance. */
export function sameRows(a: Cell[][], b: Cell[][]): boolean {
  if (a.length !== b.length) return false
  return a.every((row, i) => row.length === b[i].length && row.every((c, j) => {
    const d = b[i][j]
    if (typeof c === 'number' && typeof d === 'number') return Math.abs(c - d) < 1e-9
    return c === d
  }))
}
