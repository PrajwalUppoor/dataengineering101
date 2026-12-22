/**
 * Every Python lab is executed with the Node build of Pyodide (the same release the browser
 * loads). The solution must print exactly the expected output, and the starting code must not
 * (it either raises or prints something else), so each lab really asks the learner to change it.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { modules } from '../../src/content'
import { runPy, sameOutput, trimTraceback, type PyodideLike } from '../../src/lib/py'
import { nodePython } from '../pyodide'

let py: PyodideLike
beforeAll(async () => {
  py = await nodePython()
}, 180000)

const labs = modules.flatMap((m) => m.sections.filter((s) => s.pylab).map((s) => [`${m.num} ${s.pylab!.title}`, s.pylab!] as const))

describe('Python labs run on Pyodide', () => {
  it('there are Python labs', () => {
    expect(labs.length).toBeGreaterThanOrEqual(10)
  })

  it.each(labs)('%s: the solution prints the expected output', async (_t, lab) => {
    const out = await runPy(py, lab.solution, lab.setup, lab.packages)
    expect(out.trim()).toBe(lab.expect.trim())
  })

  it.each(labs)('%s: the starting code does not already pass', async (_t, lab) => {
    let passes = false
    try {
      passes = sameOutput(await runPy(py, lab.start, lab.setup, lab.packages), lab.expect)
    } catch {
      passes = false
    }
    expect(passes).toBe(false)
  })

  it('each run gets a fresh namespace', async () => {
    await runPy(py, 'leftover = 1')
    await expect(runPy(py, 'print(leftover)')).rejects.toThrow(/NameError/)
  })

  it('captures stderr and trims tracebacks to the learner code', async () => {
    expect(await runPy(py, 'import sys; print("a"); print("b", file=sys.stderr)')).toBe('a\nb\n')
    await expect(runPy(py, 'x = 1\nraise ValueError("boom")')).rejects.toThrow(/^Traceback[\s\S]*line 2[\s\S]*ValueError: boom$/)
    expect(trimTraceback('no frames here\n')).toBe('no frames here')
  })

  it('compares output ignoring trailing spaces and blank edges', () => {
    expect(sameOutput('a  \nb\n\n', '\na\nb')).toBe(true)
    expect(sameOutput('a\nb', 'a\nc')).toBe(false)
  })
})
