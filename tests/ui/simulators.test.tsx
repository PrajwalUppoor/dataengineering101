// @vitest-environment happy-dom
/**
 * Every simulator survives being used: all buttons clicked, sliders moved to min/mid/max, every
 * option picked and timers run, without throwing or logging React warnings. Plus targeted checks
 * that key simulators show the numbers the notes state.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VIZ } from '../../src/components/viz'

afterEach(cleanup)

let errors: unknown[][]
beforeEach(() => {
  errors = []
  vi.spyOn(console, 'error').mockImplementation((...a) => void errors.push(a))
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

function exercise(root: HTMLElement) {
  for (let round = 0; round < 3; round++) {
    for (const r of [...root.querySelectorAll<HTMLInputElement>('input[type=range]')]) {
      // real sliders snap to their step, so the middle value does too
      const step = Number(r.step || 1)
      const mid = Number(r.min) + Math.round((Number(r.max) - Number(r.min)) / 2 / step) * step
      for (const v of [r.min, String(mid), r.max]) fireEvent.change(r, { target: { value: v } })
    }
    for (const s of [...root.querySelectorAll<HTMLSelectElement>('select')]) for (const o of [...s.options]) fireEvent.change(s, { target: { value: o.value } })
    for (const i of [...root.querySelectorAll<HTMLInputElement>('input[type=text], input:not([type])')]) fireEvent.change(i, { target: { value: 'Goa' } })
    for (const b of [...root.querySelectorAll<HTMLButtonElement>('button')]) if (!b.disabled && b.isConnected) fireEvent.click(b)
    tick(4000)
  }
}

describe('every simulator survives heavy use', () => {
  it.each(Object.keys(VIZ))('%s', (id) => {
    const Viz = VIZ[id as keyof typeof VIZ]
    const { container } = render(<Viz />)
    exercise(container)
    tick(20000)
    expect(container.querySelector('figure')).toBeTruthy()
    expect(container.textContent).toMatch(/From lesson \d+/)
    // a reset button, when present, brings the simulator back without errors
    const reset = container.querySelector<HTMLButtonElement>('button[aria-label="Reset simulator"]')
    if (reset) fireEvent.click(reset)
    expect(errors.filter((e) => String(e[0]).includes('Warning') || String(e[0]).includes('Error'))).toEqual([])
  })
})

const show = (id: keyof typeof VIZ) => {
  const Viz = VIZ[id]
  return render(<Viz />)
}

describe('simulators show the numbers from the notes', () => {
  it('HDFS: 300 MB with 128 MB blocks is 3 blocks, the last one 44 MB', () => {
    show('hdfs')
    expect(screen.getByText(/B3 · 44 MB/)).toBeTruthy()
    expect(screen.getByText(/3 blocks × 3 copies/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /DataNode 1\. Click to fail it/ }))
    expect(screen.getByText(/DataNode 1 is down, yet every block still has 2\+ live copies/)).toBeTruthy()
  })
  it('partitions: max(cores, size/128 MB)', () => {
    show('partitions')
    expect(screen.getByText(/max\(4 cores, ⌈300 MB \/ 128 MB⌉ = 3\) =/)).toBeTruthy()
    expect(screen.getByText('4 partitions')).toBeTruthy()
  })
  it('executors: the 6 node × 16 core × 64 GB example gives 3 per node, 18 total, 90 cores, ~19 GB', () => {
    const { container } = show('executors')
    const stat = (label: string) => screen.getByText(label).nextElementSibling!.textContent
    expect(stat('Executors per node')).toBe('3')
    expect(stat('Total executors')).toBe('18')
    expect(stat('Total cores')).toBe('90')
    expect(stat('Heap per executor')).toBe('~19 GB')
    expect(container.textContent).toMatch(/4-5 cores per executor is ideal/)
  })
  it('memory: 300 MB reserved, the rest split 0.6 unified / 0.4 user, overhead max(10%, 384 MB)', () => {
    show('memory')
    expect(screen.getByText(/unified = \(4096 − 300\) × 0\.6 = 2278 MB · user = \(4096 − 300\) × 0\.4 = 1518 MB · overhead = max\(10%, 384 MB\) = 410 MB/)).toBeTruthy()
  })
  it('joins: a small table gets a broadcast hash join, two large tables sort-merge', () => {
    show('joins')
    expect(screen.getByRole('heading', { name: 'Broadcast Hash Join' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('radio', { name: 'Large' })[1])
    expect(screen.getByRole('heading', { name: 'Shuffle Sort Merge Join' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('radio', { name: 'Medium' })[1])
    expect(screen.getByRole('heading', { name: 'Shuffle Hash Join' })).toBeTruthy()
  })
  it('window: tied salaries in dept 100 rank 1, 2, 2, 4 and dense-rank 1, 2, 2, 3', () => {
    show('window')
    const rows = screen.getAllByRole('row').slice(1).map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent))
    expect(rows.map((r) => r.slice(2))).toEqual([['1', '1', '1'], ['2', '2', '2'], ['3', '2', '2'], ['4', '4', '3']])
  })
  it('lazy DAG: stages = 1 + wide transformations, jobs = actions', () => {
    show('lazy-dag')
    fireEvent.click(screen.getByRole('button', { name: /groupBy/ }))
    fireEvent.click(screen.getByRole('button', { name: /join/ }))
    fireEvent.click(screen.getByRole('button', { name: /show/ }))
    expect(screen.getByText('Jobs (= actions)').nextElementSibling!.textContent).toBe('1')
    expect(screen.getByText('Stages (1 + wide)').nextElementSibling!.textContent).toBe('3')
  })
  it('read modes: FAILFAST stops the job, DROPMALFORMED drops the two bad rows', () => {
    show('read-modes')
    fireEvent.click(screen.getByRole('radio', { name: 'FAILFAST' }))
    tick(500)
    expect(screen.getByText(/Malformed records are detected/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'DROPMALFORMED' }))
    tick(500)
    // the outgoing table may still be fading out; the new one has the header + 3 good rows
    expect(screen.getAllByRole('table').some((t) => t.querySelectorAll('tr').length === 1 + 3 && !t.textContent!.includes('two'))).toBe(true)
  })
  it('join types: counts on employee/dept match the notes data', () => {
    show('join-types')
    const count = () => Number(screen.getByText(/^\d+ rows/).textContent!.match(/^(\d+)/)![1])
    const expected: Record<string, number> = { inner: 9, left: 10, right: 10, full: 11, left_semi: 9, left_anti: 1, cross: 40 }
    for (const [name, n] of Object.entries(expected)) {
      fireEvent.click(screen.getByRole('radio', { name }))
      expect(count(), name).toBe(n)
    }
  })
  it('set operations on data1/data2: union 5 rows, distinct 4, intersect 1, subtract 2', () => {
    show('set-ops')
    const n = () => Number(screen.getByText(/\d+ rows/).textContent!.match(/(\d+)/)![1])
    expect(n()).toBe(5)
    for (const [name, want] of [['union + distinct', 4], ['intersect', 1], ['subtract', 2]] as const) {
      fireEvent.click(screen.getByRole('radio', { name }))
      expect(n(), name).toBe(want)
    }
  })
  it('Delta: two writers on the same row, the second commit is rejected', () => {
    show('delta')
    fireEvent.click(screen.getByRole('radio', { name: 'Same row' }))
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect(screen.getByText(/concurrency exception → retry/)).toBeTruthy()
    expect(screen.getByText(/Delta rejects Job B's commit/)).toBeTruthy()
  })
  it('config priority: the spark-submit value wins, then code, then defaults', () => {
    show('config-priority')
    expect(screen.getByText('10', { selector: 'b' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Unset' })[0])
    expect(screen.getByText('5', { selector: 'b' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Unset' })[0])
    expect(screen.getByText('200', { selector: 'b' })).toBeTruthy()
  })
  it('row groups: a filter above a row group max skips it', () => {
    show('row-groups')
    expect(screen.getByText('Row groups read').nextElementSibling!.textContent).toBe('2/4')
  })
  it('driver OOM: collect() of 1 GB into a 500 MB driver crashes, show() does not', () => {
    show('driver-oom')
    fireEvent.change(screen.getByRole('slider'), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    expect(screen.queryByText(/OutOfMemoryError/)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: '.collect()' }))
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    expect(screen.getByText(/java\.lang\.OutOfMemoryError/)).toBeTruthy()
  })
})
