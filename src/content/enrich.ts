import type { Exercise, Module, VizId } from './types'

/**
 * Extra simulators and practice exercises, attached to lesson sections by heading.
 * Exercise items are verbatim text from the lesson's PDF (checked by tests/grounding.test.ts).
 */
type Extra = { viz?: VizId; exercise?: Exercise }
export const EXTRAS: Record<number, Record<string, Extra>> = {
  1: {
    'The 3Vs of Big Data': {
      exercise: {
        kind: 'sort',
        prompt: 'Which V does each example illustrate?',
        buckets: ['Volume', 'Velocity', 'Variety'],
        items: [
          { text: 'YouTube: 500 hours uploaded every minute', bucket: 0 },
          { text: 'Facebook: billions of messages, comments, and images daily', bucket: 0 },
          { text: 'Stock price updates in milliseconds', bucket: 1 },
          { text: 'Payment fraud detection (instant decisions)', bucket: 1 },
          { text: 'Website clickstream logs JSON (Semi structured)', bucket: 2 },
          { text: 'Customer reviews Text (Unstructured)', bucket: 2 },
        ],
      },
    },
    'Hadoop and its three core components': { viz: 'hadoop-stack' },
    'Challenges with Hadoop': { viz: 'disk-vs-memory' },
  },
  2: {
    'What is MapReduce?': {
      exercise: {
        kind: 'order',
        prompt: 'Put the MapReduce data flow in order.',
        steps: [
          'Mapper converts input into key-value pairs.',
          'The system groups values with the same key.',
          'Reducer aggregates grouped data (like sum, count).',
          'Reducers write their final aggregated results back to HDFS.',
        ],
      },
    },
  },
  3: {
    'HDFS architecture': { viz: 'namenode' },
    'Challenges with HDFS': { viz: 'cloud-storage' },
    'Why cloud storage won': {
      exercise: {
        kind: 'sort',
        prompt: 'HDFS challenge or cloud storage advantage?',
        buckets: ['HDFS challenge', 'Cloud advantage'],
        items: [
          { text: 'Scaling requires physical hardware', bucket: 0 },
          { text: 'Single point of failure (NameNode)', bucket: 0 },
          { text: 'Replication (usually x3) means storage cost triples.', bucket: 0 },
          { text: 'Scale storage instantly without buying hardware.', bucket: 1 },
          { text: 'Pay only for storage used; no upfront capital expense.', bucket: 1 },
          { text: 'Cloud providers handle replication across regions and zones.', bucket: 1 },
        ],
      },
    },
    'Data lake vs warehouse vs lakehouse': { viz: 'lakehouse' },
  },
  4: {
    'Spark advantages over MapReduce': { viz: 'disk-vs-memory' },
    'Cluster resource managers': { viz: 'cluster-managers' },
    'Spark ecosystem and APIs': {
      exercise: {
        kind: 'match',
        prompt: 'Match each Spark component to its purpose.',
        pairs: [
          { left: 'Spark Core', right: 'Basic functionality (RDD, scheduling, memory mgmt)' },
          { left: 'Spark SQL', right: 'Work with structured data using SQL syntax' },
          { left: 'Spark Streaming', right: 'Real-time data processing' },
          { left: 'MLlib', right: 'Machine learning algorithms' },
          { left: 'GraphX', right: 'Graph analytics (social networks etc.)' },
        ],
      },
    },
  },
  5: {
    'Image, container, Dockerfile, Docker Hub': {
      exercise: {
        kind: 'match',
        prompt: 'Match each Docker concept to its description.',
        pairs: [
          { left: 'Image', right: 'Think of an image as a recipe or blueprint.' },
          { left: 'Container', right: 'A container is the running version of an image.' },
          { left: 'Dockerfile', right: 'A Dockerfile is a step-by-step instruction file' },
          { left: 'Docker Hub', right: 'Docker Hub is like GitHub for Docker images.' },
        ],
      },
    },
  },
  6: {
    'map() and reduce()': {
      exercise: {
        kind: 'sort',
        prompt: 'Does each statement describe map() or reduce()?',
        buckets: ['map()', 'reduce()'],
        items: [
          { text: 'Applies a function to every element in an iterable.', bucket: 0 },
          { text: 'map does element-wise transformation. No aggregation.', bucket: 0 },
          { text: 'For N input elements it will give N output elements', bucket: 0 },
          { text: 'Combines elements one-by-one into a single value.', bucket: 1 },
          { text: 'from functools import reduce', bucket: 1 },
          { text: 'it produces single value output.', bucket: 1 },
        ],
      },
    },
  },
  7: {
    'Key properties': { viz: 'lineage' },
    'Why laziness is good': { viz: 'lazy-take' },
    'RDD demo: top 5 states by sales': { viz: 'rdd-demo' },
  },
  8: {
    'RDD vs DataFrame vs Spark SQL': { viz: 'api-levels' },
    'Lazy evaluation and jobs': { viz: 'lazy-dag' },
    'Inside groupBy and join': { viz: 'groupby-internals' },
    'Narrow vs wide transformations': {
      exercise: {
        kind: 'sort',
        prompt: 'Narrow or wide?',
        buckets: ['Narrow', 'Wide (shuffle)'],
        items: [
          { text: 'select', bucket: 0 },
          { text: 'filter', bucket: 0 },
          { text: 'withColumn', bucket: 0 },
          { text: 'groupBy', bucket: 1 },
          { text: 'join', bucket: 1 },
          { text: 'orderBy', bucket: 1 },
          { text: 'distinct', bucket: 1 },
        ],
      },
    },
  },
  9: {
    'Read modes for bad records': { viz: 'read-modes' },
    'Selecting and shaping columns': { viz: 'df-playground' },
    'Sorting, dedup and set operations': { viz: 'set-ops' },
    Joins: { viz: 'join-types' },
    Aggregations: {
      exercise: {
        kind: 'sort',
        prompt: 'Transformation (lazy) or action (runs a job)?',
        buckets: ['Transformation', 'Action'],
        items: [
          { text: 'select', bucket: 0 },
          { text: 'withColumn', bucket: 0 },
          { text: 'groupBy', bucket: 0 },
          { text: 'repartition', bucket: 0 },
          { text: 'show', bucket: 1 },
          { text: 'collect', bucket: 1 },
          { text: 'take', bucket: 1 },
          { text: 'saveAsTable', bucket: 1 },
        ],
      },
    },
  },
  10: {
    'JVM and Py4J': { viz: 'jvm' },
    'Garbage collection': { viz: 'gc' },
    Serialization: { viz: 'serde' },
    'Why Python UDFs are slow': {
      exercise: {
        kind: 'order',
        prompt: 'Order what Spark does for every Python UDF call.',
        steps: [
          'Serialize data from the JVM',
          'Send it to a Python process',
          'Deserialize it in Python',
          'Run your Python function',
          'Serialize the result in Python',
          'Send it back to the JVM',
          'Deserialize it again',
        ],
      },
    },
  },
  11: {
    'Key differences': {
      exercise: {
        kind: 'sort',
        prompt: 'Managed table or external table?',
        buckets: ['Managed', 'External'],
        items: [
          { text: 'Spark owns data', bucket: 0 },
          { text: 'Warehouse directory', bucket: 0 },
          { text: 'Deletes metadata + data', bucket: 0 },
          { text: 'User owns data', bucket: 1 },
          { text: 'User defined LOCATION', bucket: 1 },
          { text: 'Deletes metadata only', bucket: 1 },
        ],
      },
    },
  },
  12: {
    'Writing data': { viz: 'write-modes' },
    'File formats': {
      exercise: {
        kind: 'sort',
        prompt: 'Parquet or CSV?',
        buckets: ['Parquet', 'CSV'],
        items: [
          { text: 'Columnar', bucket: 0 },
          { text: 'Schema stored with data', bucket: 0 },
          { text: 'Fast for analytics', bucket: 0 },
          { text: 'Text based', bucket: 1 },
          { text: 'No schema stored', bucket: 1 },
          { text: 'Needs options', bucket: 1 },
        ],
      },
    },
    Bucketing: { viz: 'bucketing' },
  },
  13: {
    'Many small files': { viz: 'small-files' },
  },
  14: {
    'Why cache?': { viz: 'why-cache' },
    'persist() and storage levels': {
      exercise: {
        kind: 'match',
        prompt: 'Match each storage level to its meaning.',
        pairs: [
          { left: 'MEMORY_ONLY', right: 'Store only in memory' },
          { left: 'MEMORY_AND_DISK', right: 'Spill to disk if memory is insufficient' },
          { left: 'DISK_ONLY', right: 'Store only on disk' },
        ],
      },
    },
  },
  15: {
    'What "hash" means': { viz: 'hashing' },
    'Shuffle sort merge join': { viz: 'sort-merge' },
    'Shuffle hash join': {
      exercise: {
        kind: 'match',
        prompt: 'When does Spark use each join strategy?',
        pairs: [
          { left: 'Broadcast Hash Join', right: 'One side is small enough to fit in executor as well as driver memory' },
          { left: 'Shuffle Sort Merge Join', right: 'Both tables are large' },
          { left: 'Shuffle Hash Join', right: 'One side is smaller but cannot be broadcasted' },
        ],
      },
    },
    'Bucket join': { viz: 'bucketing' },
  },
  16: {
    'Side by side': {
      exercise: {
        kind: 'sort',
        prompt: 'Hash aggregate or sort aggregate?',
        buckets: ['Hash Aggregate', 'Sort Aggregate'],
        items: [
          { text: 'Very fast for low to medium cardinality', bucket: 0 },
          { text: 'No sorting overhead', bucket: 0 },
          { text: 'Memory dependent', bucket: 0 },
          { text: 'Lower memory usage', bucket: 1 },
          { text: 'Stable for very large number of groups', bucket: 1 },
          { text: 'Sorting is expensive', bucket: 1 },
        ],
      },
    },
  },
  17: {
    'What Catalyst does': {
      exercise: {
        kind: 'order',
        prompt: 'Put the Catalyst stages in order.',
        steps: ['Analysis', 'Logical Optimization', 'Physical Planning', 'Code Generation'],
      },
    },
    Tungsten: { viz: 'codegen' },
  },
  18: {
    'The problems AQE solves': {
      exercise: {
        kind: 'match',
        prompt: 'Which AQE feature fixes each problem?',
        pairs: [
          { left: '200 shuffle partitions, many nearly empty', right: '1- Dynamically coalesing number of shuffle partitions' },
          { left: 'A few partitions are very large', right: '2- Dynamically handling partition skew' },
          { left: 'Static plan chose Sort Merge Join for a tiny table', right: '3- Dynamically switching join strategies' },
        ],
      },
    },
    'What AQE does at runtime': { viz: 'aqe-switch' },
  },
  19: {
    'Fat vs thin executors': { viz: 'fat-thin' },
    'Dynamic resource allocation': { viz: 'dyn-alloc' },
    'Shuffle safety and limits': { viz: 'shuffle-service' },
    'When not to use it': {
      exercise: {
        kind: 'sort',
        prompt: 'Does dynamic allocation help here, or should you avoid it?',
        buckets: ['Dynamic allocation helps', 'Avoid dynamic allocation'],
        items: [
          { text: 'Idle executors waste memory and CPU', bucket: 0 },
          { text: 'One job can block resources needed by another job', bucket: 0 },
          { text: 'You rely heavily on cached DataFrames', bucket: 1 },
          { text: 'You want stable, predictable executor layout', bucket: 1 },
          { text: 'Low latency interactive workloads (executor churn hurts)', bucket: 1 },
        ],
      },
    },
  },
  20: {
    'Client vs cluster mode': {
      exercise: {
        kind: 'sort',
        prompt: 'Client mode or cluster mode?',
        buckets: ['Client mode', 'Cluster mode'],
        items: [
          { text: 'Driver runs on the machine where spark-submit is executed', bucket: 0 },
          { text: 'Logs are visible in the terminal', bucket: 0 },
          { text: 'Debugging', bucket: 0 },
          { text: 'Driver runs on a worker node', bucket: 1 },
          { text: 'spark-submit exits after submission', bucket: 1 },
          { text: 'Automated pipelines', bucket: 1 },
        ],
      },
    },
    'Config priority (highest to lowest)': { viz: 'config-priority' },
  },
  21: {
    'Nested JSON': { viz: 'explode' },
    'Limits and cost': {
      exercise: {
        kind: 'sort',
        prompt: 'Can mergeSchema handle it?',
        buckets: ['Handles well', 'Does not handle well'],
        items: [
          { text: 'Adding new columns', bucket: 0 },
          { text: 'Missing columns', bucket: 0 },
          { text: 'Column order differences', bucket: 0 },
          { text: 'Column rename (seen as drop + add)', bucket: 1 },
          { text: 'Conflicting data types', bucket: 1 },
          { text: 'Type narrowing', bucket: 1 },
        ],
      },
    },
  },
  22: {
    'Compression and encoding': { viz: 'encoding' },
    'Metadata and predicate pushdown': { viz: 'row-groups' },
    'File structure': {
      exercise: {
        kind: 'order',
        prompt: 'Lay out a Parquet file from start to end.',
        steps: ['Header', 'Row Group 1', 'Row Group 2', 'Row Group 3', 'Footer (metadata)'],
      },
    },
  },
  23: {
    'ACID, one letter at a time': {
      viz: 'acid',
      exercise: {
        kind: 'match',
        prompt: 'Match each ACID property to its definition.',
        pairs: [
          { left: 'Atomicity', right: 'A write operation is all or nothing.' },
          { left: 'Consistency', right: 'After a write completes, the data must always be in a valid and expected state.' },
          { left: 'Isolation', right: "Concurrent operations should not see each other's intermediate states." },
          { left: 'Durability', right: 'Once a write is reported as successful, the data should not be lost' },
        ],
      },
    },
    'What Delta Lake adds': {
      exercise: {
        kind: 'order',
        prompt: "Order Delta's optimistic concurrency flow.",
        steps: ['Read current version', 'Apply changes', 'Commit only if no conflict', 'Retry if conflict occurs'],
      },
    },
    'Time travel': { viz: 'time-travel' },
  },
  24: {
    'Why an ApplicationMaster?': {
      exercise: {
        kind: 'match',
        prompt: 'Match each YARN role to its nickname.',
        pairs: [
          { left: 'Resource Manager', right: 'The "Traffic Cop" that decides who gets resources.' },
          { left: 'Application Master', right: 'The "Project Manager" for a single specific job.' },
          { left: 'Worker Nodes', right: 'The "Laborers" that do the actual work.' },
        ],
      },
    },
    'Inside the ResourceManager': { viz: 'yarn-schedulers' },
    'Cluster vs client mode on YARN': { viz: 'yarn-modes' },
  },
  25: {
    'Reserved, user and unified memory': {
      exercise: {
        kind: 'match',
        prompt: 'Match each memory region to what it holds.',
        pairs: [
          { left: 'Reserved memory', right: "dedicated exclusively to Spark's internal metadata, logging, and background threads" },
          { left: 'User memory', right: 'Objects created within UDFs (User-Defined Functions).' },
          { left: 'Execution memory', right: 'Used for temporary data during active computations like shuffles, joins, sorts, and aggregations.' },
          { left: 'Storage memory', right: 'Used for caching and persisting RDDs, DataFrames, and broadcast variables' },
        ],
      },
    },
    'Off-heap and overhead': { viz: 'offheap' },
    'Disk spill': { viz: 'spill' },
    'Driver memory': { viz: 'driver-oom' },
  },
}

/** Attach extras to sections. Throws if a heading is misspelled or a section already has a simulator. */
export function enrich(mods: Module[]): Module[] {
  return mods.map((m) => {
    const extras = EXTRAS[m.num] ?? {}
    for (const h of Object.keys(extras)) {
      if (!m.sections.some((s) => s.heading === h)) throw new Error(`enrich: lesson ${m.num} has no section "${h}"`)
    }
    return {
      ...m,
      sections: m.sections.map((s) => {
        const x = extras[s.heading]
        if (!x) return s
        if (x.viz && s.viz) throw new Error(`enrich: lesson ${m.num} "${s.heading}" already has ${s.viz}`)
        return { ...s, viz: s.viz ?? x.viz, exercise: x.exercise }
      }),
    }
  })
}
