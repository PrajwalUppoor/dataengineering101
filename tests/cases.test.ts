import { describe, expect, it } from 'vitest'
import { CASES, clusterFor, grade } from '../src/lib/engine/cases'
import { runScript } from '../src/lib/engine/runner'

describe('case studies', () => {
  it('have unique ids and cite lessons', () => {
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length)
    for (const c of CASES) {
      expect(c.lessons.length).toBeGreaterThan(0)
      c.hints.forEach((h) => expect(h.lesson).toBeGreaterThanOrEqual(1))
    }
  })

  it.each(CASES.map((c) => [c.id, c] as const))('%s: the reference solution passes every check', (_id, c) => {
    const r = runScript(c.solution, clusterFor(c))
    expect(r.error).toBeUndefined()
    const out = grade(c, r)
    expect(out.filter((o) => !o.ok)).toEqual([])
  })

  it.each(CASES.map((c) => [c.id, c] as const))('%s: the starter leaves something to fix', (_id, c) => {
    const r = runScript(c.starter, clusterFor(c))
    const out = grade(c, r)
    expect(out.some((o) => !o.ok)).toBe(true)
  })
})
