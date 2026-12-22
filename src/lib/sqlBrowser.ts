import type { QueryFn } from './sql'

/**
 * Lazily starts DuckDB-WASM in a Web Worker the first time a lab runs. The library is a
 * separate chunk and the engine files come from the jsDelivr CDN, so lessons that never
 * run a query download nothing.
 */
let pending: Promise<QueryFn> | null = null

export function browserQuery(): Promise<QueryFn> {
  pending ??= (async () => {
    const duckdb = await import('@duckdb/duckdb-wasm')
    const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles())
    const workerUrl = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker!}");`], { type: 'text/javascript' }))
    const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(workerUrl))
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker)
    URL.revokeObjectURL(workerUrl)
    const conn = await db.connect()
    return (sql: string) => conn.query(sql)
  })()
  pending.catch(() => (pending = null))
  return pending
}
