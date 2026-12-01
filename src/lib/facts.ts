/**
 * Numeric facts used by the interactive simulators. Each one carries the verbatim
 * quote (and source doc number) it was taken from; tests/grounding.test.ts verifies
 * the quote exists in that PDF and that the value appears inside the quote.
 */
export interface Fact {
  value: number
  doc: number
  quote: string
}

export const FACTS = {
  hdfsBlockSizeMB: { value: 128, doc: 3, quote: 'Block size: 128 MB' },
  hdfsReplication: { value: 3, doc: 3, quote: 'default replication factor = 3' },
  maxPartitionBytesMB: { value: 128, doc: 8, quote: 'Each partition is roughly 128 MB by default' },
  shufflePartitions: { value: 200, doc: 8, quote: 'after wide transformation Spark creates 200 partitions by default.' },
  openCostMB: { value: 4, doc: 13, quote: 'spark.sql.files.openCostInBytes") # (default ~4 MB)' },
  reservedMB: { value: 300, doc: 25, quote: 'memory (default 300MB )' },
  memoryFraction: { value: 0.6, doc: 25, quote: 'spark.memory.fraction (0.6 by default)' },
  overheadPct: { value: 10, doc: 25, quote: 'the larger of either 10% of the container memory or 384 MB' },
  overheadMinMB: { value: 384, doc: 25, quote: 'the larger of either 10% of the container memory or 384 MB' },
  driverDefaultGB: { value: 1, doc: 25, quote: 'The default driver memory is 1 GB' },
  idealCoresPerExecutor: { value: 5, doc: 19, quote: 'Cores per executor = 5' },
  osReservedCores: { value: 1, doc: 19, quote: '1 core for OS' },
  reservedNodeMemGB: { value: 6, doc: 19, quote: 'Reserve ~6 GB memory' },
  sparkExampleExecutors: { value: 2, doc: 4, quote: 'we have a cluster where we have 2 executors' },
  sparkExampleCores: { value: 4, doc: 4, quote: '4 CPU cores' },
} satisfies Record<string, Fact>
