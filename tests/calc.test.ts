/**
 * The simulators compute numbers live. These tests pin them to the worked examples
 * printed in the course documents, so a simulator can never contradict the notes.
 */
import { describe, expect, it } from 'vitest'
import { executorMemory, executorSizing, hdfsBlocks, initialPartitions, pickJoin, planShape, rankings, replicaPlacement, taskWaves } from '../src/lib/calc'
import { isGrounded } from './corpus'

describe('doc 03: HDFS blocks', () => {
  it('splits 300 MB into 128 + 128 + 44 (File is split into 3 blocks)', () => {
    expect(hdfsBlocks(300)).toEqual([128, 128, 44])
    expect(isGrounded('Block 3 44 MB (remaining data)', 3)).toBe(true)
  })

  it('places replicas exactly like the "Block Distribution Example"', () => {
    const fmt = replicaPlacement(3, 3).map((node) => node.map((r) => `[Block${r.block} Copy${r.copy}]`).join(' '))
    const expected = [
      'DataNode 1: [Block1 Copy1] [Block2 Copy2] [Block3 Copy3]',
      'DataNode 2: [Block1 Copy2] [Block2 Copy3] [Block3 Copy1]',
      'DataNode 3: [Block1 Copy3] [Block2 Copy1] [Block3 Copy2]',
    ]
    fmt.forEach((line, i) => {
      expect(`DataNode ${i + 1}: ${line}`).toBe(expected[i])
      expect(isGrounded(expected[i], 3)).toBe(true)
    })
  })

  it('never puts two copies of a block on the same node', () => {
    for (const node of replicaPlacement(7, 4)) {
      const blocks = node.map((r) => r.block)
      expect(new Set(blocks).size).toBe(blocks.length)
    }
  })
})

describe('doc 04/08/13: partitions and tasks', () => {
  it('uses max(number of cores, filesize/128mb)', () => {
    expect(isGrounded('Number of partitions will be max(number of cores , filesize/128mb)', 13)).toBe(true)
    expect(initialPartitions(40, 8)).toBe(8)
    expect(initialPartitions(1000, 4)).toBe(8)
    expect(initialPartitions(300, 2)).toBe(3)
  })

  it('2 executors x 4 cores run 8 tasks in parallel; extra tasks wait for the next round', () => {
    expect(isGrounded('in total, we can run 8 tasks in parallel', 4)).toBe(true)
    expect(taskWaves(8, 8)).toBe(1)
    expect(taskWaves(9, 8)).toBe(2)
  })

  it('stages = 1 + wide transformations, jobs = actions', () => {
    expect(isGrounded('number of stages = 1 + number of wide transformations.', 8)).toBe(true)
    expect(isGrounded('number of jobs = number of actions', 8)).toBe(true)
    const shape = planShape([{ kind: 'narrow' }, { kind: 'wide' }, { kind: 'narrow' }, { kind: 'wide' }, { kind: 'action' }])
    expect(shape).toEqual({ stages: 3, jobs: 1 })
  })
})

describe('doc 19: executor sizing worked example', () => {
  const r = executorSizing({ nodes: 6, coresPerNode: 16, memPerNodeGB: 64 })
  it('gives 15 usable cores and ~58 GB per node', () => {
    expect(r.usableCores).toBe(15)
    expect(r.usableMem).toBe(58)
    expect(isGrounded('1 core for OS usable cores = 15', 19)).toBe(true)
  })
  it('gives 3 executors per node with ~19 GB each', () => {
    expect(r.executorsPerNode).toBe(3)
    expect(Math.round(r.memPerExecutor)).toBe(19)
    expect(isGrounded('Executors per node = 15 / 5 = 3', 19)).toBe(true)
  })
  it('gives 18 executors and 90 cores in total', () => {
    expect(r.totalExecutors).toBe(18)
    expect(r.totalCores).toBe(90)
    expect(isGrounded('18 executors 90 total cores', 19)).toBe(true)
  })
})

describe('doc 25: executor memory regions', () => {
  it('reserves 300 MB, splits the rest 60/40', () => {
    const m = executorMemory(4096)
    expect(m.reserved).toBe(300)
    expect(m.unified).toBeCloseTo((4096 - 300) * 0.6)
    expect(m.user).toBeCloseTo((4096 - 300) * 0.4)
  })
  it('overhead is max(10% of container memory, 384 MB)', () => {
    expect(executorMemory(1024).overhead).toBe(384)
    expect(executorMemory(8192).overhead).toBeCloseTo(819.2)
    expect(isGrounded('Formula: max(10% of Container Memory, 384 MB)', 25)).toBe(true)
  })
})

describe('doc 15: join strategy choice', () => {
  it('broadcasts when one side is small, else shuffle-hash for medium, else sort-merge', () => {
    expect(pickJoin('large', 'small')).toBe('broadcast')
    expect(pickJoin('large', 'medium')).toBe('shuffle-hash')
    expect(pickJoin('large', 'large')).toBe('sort-merge')
    expect(isGrounded('Default strategy for big data joins.', 15)).toBe(true)
  })
})

describe('doc 09: ranking functions', () => {
  it('row_number is sequential, rank has gaps, dense_rank has none', () => {
    // dept 100 salaries from employee_data, ordered desc: 15000, 10000, 10000, 5000
    const r = rankings([15000, 10000, 10000, 5000])
    expect(r.map((x) => x.row_number)).toEqual([1, 2, 3, 4])
    expect(r.map((x) => x.rank)).toEqual([1, 2, 2, 4])
    expect(r.map((x) => x.dense_rank)).toEqual([1, 2, 2, 3])
    expect(isGrounded('(2, "Mohit", 100, 15000, 5, 48)', 9)).toBe(true)
  })
})
