/** The Node build of DuckDB-WASM: the same engine the browser loads, for tests. */
import { createRequire } from 'node:module'
import path from 'node:path'
import type { QueryFn } from '../src/lib/sql'

const require = createRequire(import.meta.url)
const dist = path.resolve(__dirname, '../node_modules/@duckdb/duckdb-wasm/dist')

let shared: Promise<QueryFn> | null = null

export function nodeQuery(): Promise<QueryFn> {
  shared ??= (async () => {
    const duckdb = require(path.join(dist, 'duckdb-node-blocking.cjs'))
    const db = await duckdb.createDuckDB(
      {
        mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm'), mainWorker: path.join(dist, 'duckdb-node-mvp.worker.cjs') },
        eh: { mainModule: path.join(dist, 'duckdb-eh.wasm'), mainWorker: path.join(dist, 'duckdb-node-eh.worker.cjs') },
      },
      new duckdb.VoidLogger(),
      duckdb.NODE_RUNTIME,
    )
    await db.instantiate()
    const conn = db.connect()
    return async (sql: string) => conn.query(sql)
  })()
  return shared
}
