/**
 * Engine-independent half of the Python labs: run learner code in a fresh namespace of any
 * Pyodide instance and capture what it prints. The browser loads Pyodide from the jsDelivr CDN
 * (src/lib/pyBrowser.ts); tests/unit/py-labs.test.ts uses the Node build of the same release.
 */

/** The slice of the Pyodide API the labs use. */
export interface PyodideLike {
  loadPackage(names: string[], opts?: { messageCallback?: (m: string) => void }): Promise<unknown>
  setStdout(o: { batched?: (s: string) => void }): void
  setStderr(o: { batched?: (s: string) => void }): void
  runPythonAsync(code: string, opts?: { globals?: unknown }): Promise<unknown>
  globals: { get(name: string): unknown }
}

export type PyEngine = () => Promise<PyodideLike>

/**
 * Runs `setup` then `code` in one new globals dict, so nothing leaks between runs.
 * Returns stdout (and stderr, e.g. warnings) as one string. Python exceptions are re-thrown
 * with the traceback trimmed to the learner's own code.
 */
export async function runPy(py: PyodideLike, code: string, setup = '', packages: string[] = []): Promise<string> {
  if (packages.length) await py.loadPackage(packages, { messageCallback: () => {} })
  let out = ''
  const write = { batched: (s: string) => (out += s + '\n') }
  py.setStdout(write)
  py.setStderr(write)
  const ns = (py.globals.get('dict') as () => { destroy?: () => void })()
  try {
    if (setup.trim()) await py.runPythonAsync(setup, { globals: ns })
    await py.runPythonAsync(code, { globals: ns })
  } catch (e) {
    throw new Error(trimTraceback(e instanceof Error ? e.message : String(e)))
  } finally {
    ns.destroy?.()
    py.setStdout({})
    py.setStderr({})
  }
  return out
}

/** Drop Pyodide's own frames: keep the lines from the first frame in learner code ("<exec>"). */
export function trimTraceback(msg: string): string {
  const lines = msg.trimEnd().split('\n')
  const first = lines.findIndex((l) => l.includes('File "<exec>"'))
  return first < 0 ? lines.join('\n') : ['Traceback (most recent call last):', ...lines.slice(first)].join('\n')
}

/** Output comparison that ignores trailing spaces and blank lines at the ends. */
export function sameOutput(a: string, b: string): boolean {
  const clean = (s: string) => s.split('\n').map((l) => l.trimEnd()).join('\n').trim()
  return clean(a) === clean(b)
}
