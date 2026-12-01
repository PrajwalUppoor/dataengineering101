import { FACTS } from './facts'

/** Doc 03: a file is split into fixed-size blocks; the last block holds the remainder. */
export function hdfsBlocks(fileMB: number, blockMB = FACTS.hdfsBlockSizeMB.value): number[] {
  const blocks: number[] = []
  let left = Math.max(0, Math.round(fileMB))
  while (left > 0) {
    blocks.push(Math.min(blockMB, left))
    left -= blockMB
  }
  return blocks
}

/**
 * Doc 03 block distribution pattern: replica r of block b lives on DataNode (b + r) mod n.
 * (DataNode 1: [Block1 Copy1] [Block2 Copy2] [Block3 Copy3] ...)
 */
export function replicaPlacement(blockCount: number, nodes: number, replication = FACTS.hdfsReplication.value) {
  const layout: { block: number; copy: number }[][] = Array.from({ length: nodes }, () => [])
  for (let b = 0; b < blockCount; b++) {
    for (let c = 0; c < Math.min(replication, nodes); c++) {
      const node = (((c - b) % nodes) + nodes) % nodes
      layout[node].push({ block: b + 1, copy: c + 1 })
    }
  }
  return layout
}

/** Doc 08/13: Number of partitions will be max(number of cores, filesize/128mb). */
export function initialPartitions(fileMB: number, cores: number, maxPartitionMB = FACTS.maxPartitionBytesMB.value) {
  return Math.max(cores, Math.ceil(fileMB / maxPartitionMB))
}

/** Doc 08: tasks per stage = partitions; parallel tasks = cores → number of "waves". */
export function taskWaves(partitions: number, cores: number) {
  return Math.ceil(partitions / Math.max(1, cores))
}

/** Doc 08: number of stages = 1 + number of wide transformations; jobs = number of actions. */
export function planShape(ops: { kind: 'narrow' | 'wide' | 'action' }[]) {
  const wide = ops.filter((o) => o.kind === 'wide').length
  const actions = ops.filter((o) => o.kind === 'action').length
  return { stages: 1 + wide, jobs: actions }
}

/** Doc 19: executor sizing walkthrough. */
export function executorSizing(opts: {
  nodes: number
  coresPerNode: number
  memPerNodeGB: number
  coresPerExecutor?: number
  reservedCores?: number
  reservedMemGB?: number
}) {
  const coresPerExecutor = opts.coresPerExecutor ?? FACTS.idealCoresPerExecutor.value
  const usableCores = opts.coresPerNode - (opts.reservedCores ?? FACTS.osReservedCores.value)
  const usableMem = opts.memPerNodeGB - (opts.reservedMemGB ?? FACTS.reservedNodeMemGB.value)
  const executorsPerNode = Math.max(0, Math.floor(usableCores / coresPerExecutor))
  const memPerExecutor = executorsPerNode ? usableMem / executorsPerNode : 0
  const totalExecutors = executorsPerNode * opts.nodes
  return {
    usableCores,
    usableMem,
    executorsPerNode,
    memPerExecutor,
    totalExecutors,
    totalCores: totalExecutors * coresPerExecutor,
    totalMemGB: Math.floor(memPerExecutor) * totalExecutors,
  }
}

/** Doc 25: on-heap regions of one executor (all values in MB). */
export function executorMemory(executorMB: number, fraction = FACTS.memoryFraction.value) {
  const reserved = FACTS.reservedMB.value
  const usable = Math.max(0, executorMB - reserved)
  const unified = usable * fraction
  const user = usable * (1 - fraction)
  const overhead = Math.max((executorMB * FACTS.overheadPct.value) / 100, FACTS.overheadMinMB.value)
  return { reserved, user, unified, overhead }
}

/** Doc 15: which join strategy fits the table sizes. */
export type JoinSize = 'small' | 'medium' | 'large'
export function pickJoin(a: JoinSize, b: JoinSize): 'broadcast' | 'shuffle-hash' | 'sort-merge' {
  if (a === 'small' || b === 'small') return 'broadcast'
  if (a === 'medium' || b === 'medium') return 'shuffle-hash'
  return 'sort-merge'
}

/** Doc 09: ranking functions over an ordered list of values. */
export function rankings(values: number[]) {
  const out: { row_number: number; rank: number; dense_rank: number }[] = []
  let rank = 0
  let dense = 0
  values.forEach((v, i) => {
    if (i === 0 || v !== values[i - 1]) {
      rank = i + 1
      dense += 1
    }
    out.push({ row_number: i + 1, rank, dense_rank: dense })
  })
  return out
}
