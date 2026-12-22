/** The Kafka simulators' rules, checked against the claims and worked examples in the research note. */
import { describe, expect, it } from 'vitest'
import { assign, laneOf, movedPartitions, offsetSim, requiredConsumers, stickyAssign } from '../../src/components/viz/Research'

describe('partitions', () => {
  it('sends the same key to the same lane every time', () => {
    for (const n of [2, 3, 6]) for (const k of ['cust-1', 'cust-2', 'x']) expect(laneOf(k, n)).toBe(laneOf(k, n))
  })
  it('can move a key when the partition count grows (the remap warning)', () => {
    const keys = ['cust-1', 'cust-2', 'cust-3', 'cust-4']
    expect(keys.some((k) => laneOf(k, 3) !== laneOf(k, 4) || laneOf(k, 4) !== laneOf(k, 5))).toBe(true)
  })
})

describe('consumer groups', () => {
  it('leaves extra consumers idle (more consumers than partitions)', () => {
    const a = assign(4, 6)
    expect(a.filter((p) => p.length === 0)).toHaveLength(2)
    expect(a.flat().sort()).toEqual([0, 1, 2, 3])
  })
  it('sticky reassignment covers every partition once, stays balanced, and keeps most owners', () => {
    for (let p = 1; p <= 8; p++) {
      for (let c = 1; c <= 8; c++) {
        const before = assign(p, c)
        for (const c2 of [Math.max(1, c - 1), c + 1]) {
          const after = stickyAssign(before, p, c2)
          expect(after.flat().sort((x, y) => x - y)).toEqual(Array.from({ length: p }, (_, i) => i))
          const sizes = after.map((x) => x.length)
          expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1)
        }
      }
    }
    expect(movedPartitions(assign(4, 2), stickyAssign(assign(4, 2), 4, 3)).length).toBeLessThan(4)
  })
  it('reproduces the sizing example: 100 ms per message at a 100 msg/s peak needs 10 consumers', () => {
    expect(requiredConsumers(100, 100)).toBe(10)
    expect(requiredConsumers(100, 101)).toBe(11)
  })
})

describe('offsets', () => {
  it('commit-after-processing reprocesses after a crash (at-least-once), no loss', () => {
    const end = offsetSim('commit').at(-1)!
    expect(end.results).toEqual([0, 1, 2, 3, 4, 3, 4])
    expect(new Set(end.results)).toEqual(new Set([0, 1, 2, 3, 4]))
  })
  it('offsets stored in the same database transaction give no duplicates', () => {
    expect(offsetSim('db').at(-1)!.results).toEqual([0, 1, 2, 3, 4])
  })
  it('the consumer is down only at the crash step', () => {
    expect(offsetSim('commit').map((s) => s.up)).toEqual([true, true, true, true, false, true])
  })
})
