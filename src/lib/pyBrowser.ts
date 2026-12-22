import type { PyodideLike } from './py'

/**
 * Lazily starts Pyodide (CPython compiled to WebAssembly) the first time a Python lab runs.
 * The loader is a separate chunk and the runtime and packages (pandas, numpy) come from the
 * jsDelivr CDN, so lessons that never run Python download nothing.
 */
let pending: Promise<PyodideLike> | null = null

export function browserPython(): Promise<PyodideLike> {
  pending ??= (async () => {
    const { loadPyodide, version } = await import('pyodide')
    return (await loadPyodide({ indexURL: `https://cdn.jsdelivr.net/pyodide/v${version}/full/` })) as unknown as PyodideLike
  })()
  pending.catch(() => (pending = null))
  return pending
}
