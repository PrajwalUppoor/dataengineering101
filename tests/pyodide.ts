/** The Node build of Pyodide: the same release the browser loads, for tests. */
import path from 'node:path'
import type { PyodideLike } from '../src/lib/py'

let shared: Promise<PyodideLike> | null = null

/** Packages such as pandas are fetched from the CDN once, then read from .cache/pyodide. */
export function nodePython(): Promise<PyodideLike> {
  shared ??= (async () => {
    const { loadPyodide } = await import('pyodide')
    return (await loadPyodide({ packageCacheDir: path.resolve(__dirname, '../.cache/pyodide') })) as unknown as PyodideLike
  })()
  return shared
}
