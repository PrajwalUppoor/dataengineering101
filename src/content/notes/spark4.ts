import type { Module } from '../types'
import { SPARK_STAGES, SPARK_PIPELINE } from './engine-labs'

export const spark4: Module = {
  num: 34,
  slug: 'spark-4',
  title: 'Spark 4.0 Features',
  file: 'research/tools/04-spark-4.md',
  books: ["Holden Karau, Adi Polak & Rachel Warren, High Performance Spark, 2nd ed. (O'Reilly, early release covering Spark 4.x)"],
  summary: 'Spark 4 keeps the lazy, staged execution model, turns ANSI SQL on by default, and adds VARIANT, SQL UDFs, Python data sources, Spark Connect and declarative pipelines.',
  minutes: 15,
  sections: [
    {
      heading: "Spark's execution model",
      pylab: SPARK_STAGES,
      cite: 'HPS2 ch2 §Lazy Evaluation, §Wide Versus Narrow Dependencies, §Stages; ch7 §The Special Case of coalesce',
      points: [
        'Transformations build a plan. Nothing runs until an action (count, collect, a write).',
        'Wide: groupBy, joins, repartition need a shuffle. Each shuffle boundary starts a new stage.',
        'coalesce lowers the partition count without a shuffle. repartition always shuffles.',
      ],
      exercise: {
        kind: 'sort',
        prompt: 'Narrow or wide?',
        buckets: ['Narrow (no shuffle)', 'Wide (shuffle)'],
        items: [
          { text: 'filter', bucket: 0 },
          { text: 'select', bucket: 0 },
          { text: 'reducing coalesce', bucket: 0 },
          { text: 'groupBy', bucket: 1 },
          { text: 'joins', bucket: 1 },
          { text: 'repartition', bucket: 1 },
        ],
      },
    },
    {
      heading: 'Defaults that change behaviour',
      cite: 'HPS2 ch4 §General (Warning)',
      viz: 'sp4-ansi',
      points: [
        'ANSI SQL is on by default. Pay attention to inline SQL when upgrading.',
        'Invalid casts and division by zero now raise errors instead of quietly returning NULL.',
        'Use try_cast and try_divide where NULL is the behaviour you want. The error messages themselves suggest this.',
        'INSERT [OVERWRITE] ... BY NAME (since 3.4) avoids positional column mix-ups.',
        'Parameterized SQL. Guards against SQL injection.',
      ],
      table: {
        head: ['Setting', 'Verified default (4.3.0)'],
        rows: [
          ['spark.sql.ansi.enabled', 'true'],
          ['spark.sql.adaptive.enabled', 'true'],
          ['spark.sql.adaptive.skewJoin.enabled', 'true'],
          ['spark.sql.optimizer.dynamicPartitionPruning.enabled', 'true'],
          ['spark.sql.shuffle.partitions', '200'],
          ['spark.sql.autoBroadcastJoinThreshold', '10485760b (10 MB)'],
        ],
      },
    },
    {
      heading: 'Optimizer and join strategies',
      cite: 'HPS2 ch4 §Partition Pruning and Predicate Pushdown, §Joins',
      viz: 'sp4-joins',
      points: [
        'Benchmarks show Spark SQL running more than 2× faster than in Spark 2.4.',
        'Adaptive query execution (AQE) re-plans at runtime: coalescing partitions and splitting skewed joins.',
        'Dynamic partition pruning skips partitions even inside joins.',
        'Bloom-filter joins for "medium" tables (too big to broadcast), and shuffle hash join, which avoids sorting.',
        'It avoids a shuffle entirely by copying the small side to every executor.',
        "The newer S3A committers are the default since Spark 4.1. They don't affect Iceberg, which has its own commit path.",
      ],
      exercise: {
        kind: 'match',
        prompt: 'Match each join hint to when it fits.',
        pairs: [
          { left: 'BROADCAST', right: 'small table, ideally < 1 GB. Good for skewed, repeated keys.' },
          { left: 'MERGE', right: 'both tables large.' },
          { left: 'SHUFFLE_HASH', right: 'large tables with an even key distribution.' },
          { left: 'SHUFFLE_REPLICATE_NL', right: 'tiny inputs, cartesian-style joins.' },
        ],
      },
    },
    {
      heading: 'New data types and SQL features',
      cite: 'HPS2 ch4 §General, §SQL UDFs/UDTFs, §Python Specific',
      points: [
        'VARIANT stores semi-structured data cheaply. Iceberg and other table formats support it too.',
        'Many more built-in functions: check whether old UDFs can be deleted.',
        'Per-column default values.',
        'Written in SQL, and Catalyst can optimize them.',
        'You can now define a data source in Python, without JVM libraries.',
        'The authors still prefer JVM sources when available, because they perform better and allow more pushdown.',
      ],
      code: `v = spark.sql("""SELECT parse_json('{"order":7,"customer":{"tier":"gold"}}') AS payload""")
assert v.schema.simpleString() == "struct<payload:variant>"
assert v.select(F.expr("variant_get(payload, '$.customer.tier', 'string')")).first()[0] == "gold"`,
    },
    {
      heading: 'Caching, checkpointing and accumulators',
      cite: 'HPS2 ch7 §Persist and cache, §Checkpointing, §Accumulators',
      viz: 'sp4-accumulator',
      points: [
        'Keeps partitions on the executors and remembers lineage, so lost partitions are recomputed.',
        'Writes to external storage and drops lineage.',
        'It survives the application, but costs a write.',
        'Updated only when an action runs, and again on every recomputation.',
        'Fine for process metrics, "disastrous" for data counts such as invalid records. Caching avoids the recount.',
      ],
    },
    {
      heading: 'Testing and upgrading',
      cite: 'HPS2 ch3 §Finding What You Need to Change, §Python, §SQL, §Places Where Performance Can Get Worse',
      points: [
        'Compare DataFrames to expected rows. PySpark ships pyspark.testing.assertDataFrameEqual.',
        'The warning: once data is visible, someone will depend on it.',
        'Breakage appears at compile time, as runtime exceptions, or, worst of all, as different results.',
        'SQL has the fewest API changes but the least checking before it runs.',
        "The new data-source write path can add a global sort to match the table's distribution, undoing hand-tuned partitioning.",
        'Workarounds: turn off the write distribution mode, or persist just before the write.',
        'GraphX is effectively unmaintained.',
      ],
      exercise: {
        kind: 'order',
        prompt: 'The book\'s order of work after upgrading.',
        steps: ['Upgrade the language and libraries.', 'Revisit join hints in light of the new join types.', 'Use the improved UI to find the expensive parts.'],
      },
    },
    {
      heading: 'New ways to run Spark',
      pylab: SPARK_PIPELINE,
      cite: 'HPS2 ch2 §Spark Connect; ch4 §General',
      points: [
        'A thin client sends logical plans to a remote Spark server.',
        'Clients are no longer upgraded in lockstep with the cluster (except when using UDFs).',
        "One client can't crash the shared driver for everyone.",
        'Steps are functions returning DataFrames, marked with decorators such as @dp.materialized_view and @dp.temporary_view.',
        'Spark works out the dependencies.',
        "For pure PySpark and SQL jobs it can stand in for Airflow or dbt. The authors hold back a full recommendation because it can't mix JVM and Python jobs.",
      ],
    },
  ],
  flashcards: [
    { front: 'What happens to CAST(\'abc\' AS INT) in Spark 4?', back: 'Invalid casts and division by zero now raise errors instead of quietly returning NULL.' },
    { front: 'How do you get NULL instead of an error?', back: 'Use try_cast and try_divide where NULL is the behaviour you want.' },
    { front: 'coalesce vs repartition?', back: 'coalesce lowers the partition count without a shuffle. repartition always shuffles.' },
    { front: 'What is the default broadcast threshold?', back: 'spark.sql.autoBroadcastJoinThreshold=10485760b (10 MB)' },
    { front: 'Why are accumulators risky for data counts?', back: 'Updated only when an action runs, and again on every recomputation.' },
    { front: 'Cache or checkpoint: which drops lineage?', back: 'Writes to external storage and drops lineage.' },
    { front: 'What does Spark Connect send to the server?', back: 'A thin client sends logical plans to a remote Spark server.' },
  ],
  quiz: [
    {
      q: 'After upgrading to Spark 4, SELECT 1/0 fails. Why?',
      options: ['A bug in 4.0', 'ANSI SQL is on by default.', 'Division needs a cast', 'AQE rejects it'],
      answer: 1,
      evidence: 'ANSI SQL is on by default. Pay attention to inline SQL when upgrading.',
    },
    {
      q: 'Which upgrade breakage does the book call the worst?',
      options: ['Compile errors', 'Runtime exceptions', 'Slower jobs', 'different results'],
      answer: 3,
      evidence: 'Breakage appears at compile time, as runtime exceptions, or, worst of all, as different results.',
    },
    {
      q: 'Which join hint suits two large tables with an even key distribution?',
      options: ['SHUFFLE_HASH: large tables with an even key distribution.', 'BROADCAST', 'SHUFFLE_REPLICATE_NL', 'No hint is ever needed'],
      answer: 0,
      evidence: 'SHUFFLE_HASH: large tables with an even key distribution.',
    },
    {
      q: 'An accumulator counts bad records, and the RDD is used by two actions without caching. What do you get?',
      options: ['The right count', 'Zero', 'double counted', 'An error'],
      answer: 2,
      evidence: 'Updated only when an action runs, and again on every recomputation.',
    },
  ],
  reels: [
    { hook: 'ANSI by default', lines: ['ANSI SQL is on by default.', 'Invalid casts and division by zero now raise errors instead of quietly returning NULL.', 'Use try_cast and try_divide where NULL is the behaviour you want.'] },
    { hook: 'Accumulators lie', lines: ['Updated only when an action runs, and again on every recomputation.', 'Fine for process metrics, "disastrous" for data counts such as invalid records.', 'Caching avoids the recount.'] },
  ],
}
