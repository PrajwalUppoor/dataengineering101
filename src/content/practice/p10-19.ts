import type { More } from '../more'

export const p10_19: Record<number, More> = {
  10: {
    'JVM and Py4J': {
      q: [['What lets the Python driver talk to the JVM processes?', 'Py4J', 'PyArrow', 'Kryo', 'Py4J facilitates the communication between the Python driver program and the Java Virtual Machine processes in the Spark cluster']],
    },
    'Driver and executor JVMs': {
      x: { kind: 'match', prompt: 'Match the part with its job.', pairs: [
        { left: 'Driver', right: 'Creates DAG, stages, tasks' },
        { left: 'Executor', right: 'Each executor is one JVM process.' },
        { left: 'Thread', right: 'Each thread executes one task' },
        { left: 'Parallelism', right: 'Number of concurrent tasks = executor cores' },
      ] },
    },
    Serialization: {
      q: [['What is serialization?', 'Converting an in-memory object into a stream of bytes so it can be sent or stored.', 'Converting a byte stream back into an in-memory object.', 'Sorting a partition by its key.']],
    },
    'Why Python UDFs are slow': {
      q: [['Where is the recommendation to implement a UDF?', 'in Java/Scala', 'in SQL only', 'in a notebook cell', 'the recommendation is to implement UDF in Java/Scala']],
    },
  },
  11: {
    'External tables': {
      x: { kind: 'sort', prompt: 'External table: true, or what it protects you from?', buckets: ['Spark keeps', 'Spark does not do'], items: [
        { text: 'ONLY metadata in the metastore', bucket: 0 },
        { text: 'DROP TABLE deletes only metadata', bucket: 0 },
        { text: 'own the data', bucket: 1 },
        { text: 'accidental DROP TABLE to delete data', bucket: 1 },
      ] },
    },
    'Key differences': {
      q: [['What does DROP TABLE delete on a managed table?', 'Deletes metadata + data', 'Deletes metadata only', 'Deletes nothing']],
    },
  },
  12: {
    'Writing data': {
      c: [['Which formats can the writer produce?', 'Different formats (csv, parquet, json, delta, etc.)']],
      q: [['Which of these is a table target for the writer?', 'Tables (Hive metastore, Spark catalog)', 'The driver\'s log file', 'The Spark UI']],
    },
    'File formats': {
      q: [['Which format is the recommended default?', 'Parquet', 'CSV', 'Plain text', 'Parquet (recommended default)']],
    },
    Bucketing: {
      q: [['Which save method does bucketing work with?', 'saveAsTable', 'save', 'collect', 'Works only with saveAsTable']],
    },
    'Files, noop and tips': {
      x: { kind: 'match', prompt: 'Match the writer tip.', pairs: [
        { left: 'Output file count', right: 'Number of output files = number of partitions' },
        { left: 'Fewer files', right: 'Use coalesce to reduce files' },
        { left: 'noop', right: 'Triggers full execution' },
        { left: 'Partitioning', right: 'Partition only on low cardinality columns' },
        { left: 'Frequent joins', right: 'Use bucketing for frequent joins' },
      ] },
    },
  },
  14: {
    'Why cache?': {
      c: [['What does caching avoid?', 'Caching avoids this by storing intermediate results in memory or disk.']],
      q: [['What happens when an uncached DataFrame is used several times?', 'Recompute it again and again Read data again from source Repeat transformations', 'Spark reuses the first result automatically', 'The second action fails']],
    },
    'persist() and storage levels': {
      c: [['What does persist() give you over cache()?', 'full control over how data is stored']],
      q: [['Which level spills to disk when memory is insufficient?', 'MEMORY_AND_DISK', 'MEMORY_ONLY', 'DISK_ONLY', 'Spill to disk if memory is insufficient']],
    },
    'MEMORY_ONLY when data does not fit': {
      x: { kind: 'sort', prompt: 'With MEMORY_ONLY and too little memory, what does Spark do?', buckets: ['Spark does', 'Spark does not'], items: [
        { text: 'Recompute the partition from lineage/DAG', bucket: 0 },
        { text: 'If a partition fits, it is cached', bucket: 0 },
        { text: 'Spill to disk', bucket: 1 },
        { text: 'Throw an error', bucket: 1 },
        { text: 'Block execution', bucket: 1 },
      ] },
    },
    'Best practices': {
      c: [['What should you do with a cache when you are done?', 'Always unpersist() when done']],
      q: [['What should follow cache() so the data is materialized?', 'Trigger full action like count() after cache', 'Call unpersist() immediately', 'Restart the Spark session']],
      x: { kind: 'order', prompt: 'Order the life of a cache.', steps: [
        'Cache after expensive transformations (joins, aggregations)',
        'Trigger full action like count() after cache',
        'Always unpersist() when done',
      ] },
    },
  },
  15: {
    'What "hash" means': {
      q: [['What does "hash" mean in a hash join?', 'building an in memory hash table on the join key', 'sorting both sides on the join key', 'writing both sides to disk first', 'Hash = building an in memory hash table on the join key.']],
    },
    'Bucket join': {
      q: [['What must both datasets share for a bucket join?', 'same column and same number of buckets', 'the same file size', 'the same number of executors', 'You should create bucket on same column and same number of buckets for both the datasets']],
    },
  },
  16: {
    'Hash aggregate': {
      q: [['Which aggregate is the default and fastest in most cases?', 'Hash aggregate', 'Sort aggregate', 'Broadcast aggregate', 'This is the default and fastest approach in most cases.']],
    },
    'Sort aggregate': {
      x: { kind: 'order', prompt: 'Order how a sort aggregate works.', steps: ['Spark sorts data by group by key', 'Aggregates consecutive rows with same key'] },
    },
    'Side by side': {
      c: [['Which aggregate needs sorting, and uses less memory?', 'Sort Aggregate']],
    },
  },
  17: {
    'What Catalyst does': {
      q: [['Which API does Catalyst not work with?', 'low level rdd api', 'the DataFrame API', 'the SQL API', 'It works with SQL and dataframe API and not with low level rdd api.']],
    },
  },
  18: {
    'The problems AQE solves': {
      q: [['What is partition skew?', 'data is unevenly distributed across partitions', 'every partition has the same size', 'partitions are stored on one disk', 'Partition skew happens when data is unevenly distributed across partitions']],
    },
    Salting: {
      q: [['What does salting do?', 'artificially spreading a hot key across multiple partitions', 'encrypting the join key', 'broadcasting the large table', 'Salting is a technique to fix data skew by artificially spreading a hot key across multiple partitions.']],
    },
  },
  19: {
    'Too thin is also bad': {
      c: [['What is wasted with very thin executors?', 'You waste memory and CPU on managing executors, not on processing data.']],
      q: [['What goes wrong with too many tiny executors?', 'High JVM startup overhead', 'Tasks can no longer run in parallel', 'The data is duplicated on disk']],
      x: { kind: 'sort', prompt: 'A cost of very thin executors, or not a cost?', buckets: ['Cost of thin executors', 'Where the effort should go'], items: [
        { text: 'Too many JVMs', bucket: 0 },
        { text: 'High JVM startup overhead', bucket: 0 },
        { text: 'Driver becomes busy managing executors', bucket: 0 },
        { text: 'processing data', bucket: 1 },
      ] },
    },
    'Shuffle safety and limits': {
      c: [['Why does dynamic allocation need shuffle safety?', 'Without this, Spark cannot safely remove executors.']],
      q: [['Which of these gives dynamic allocation shuffle safety?', 'External Shuffle Service', 'Broadcast Hash Join', 'Salting']],
    },
    'When not to use it': {
      c: [['What is dynamic allocation optimizing?', 'Dynamic allocation optimizes cluster utilization, not individual job speed.']],
      q: [['When is dynamic allocation a poor fit?', 'You rely heavily on cached DataFrames', 'Your cluster is shared by many teams', 'Your workload changes size during the day']],
    },
  },
}
