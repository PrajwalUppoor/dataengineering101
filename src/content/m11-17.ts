import type { Module } from './types'

export const m11_17: Module[] = [
  {
    num: 11,
    slug: 'managed-vs-external-tables',
    title: 'Spark SQL: Managed vs External Tables',
    file: '11_Spark_SQL__Managed_vs_External_Tables.pdf',
    summary: 'A managed table is a table where Spark/Hive manages both metadata AND data.',
    minutes: 7,
    sections: [
      {
        heading: 'Managed tables',
        viz: 'tables',
        points: [
          'Spark stores metadata in the metastore',
          'Spark stores data inside the warehouse directory',
          'If you DROP the table data is deleted',
          'Format defaults to Parquet (unless specified)',
          'You want Spark to fully manage data lifecycle',
        ],
        code: 'df.write.saveAsTable("orders")',
      },
      {
        heading: 'External tables',
        points: [
          'Spark stores ONLY metadata in the metastore',
          'Spark does NOT own the data',
          'DROP TABLE deletes only metadata, NOT data files',
          'If LOCATION /path is provided table is always external.',
          "You don't want accidental DROP TABLE to delete data",
        ],
        code: `CREATE TABLE orders_ext (
id INT,
amount DOUBLE
)
USING PARQUET
LOCATION '/data/orders_external';`,
      },
      {
        heading: 'Key differences',
        points: ['Note : you can not delete or update data ..only inserts and overwrite'],
        table: {
          head: ['Feature', 'Managed Table', 'External Table'],
          rows: [
            ['Who owns data?', 'Spark owns data', 'User owns data'],
            ['Where is data stored?', 'Warehouse directory', 'User defined LOCATION'],
            ['DROP TABLE', 'Deletes metadata + data', 'Deletes metadata only'],
            ['Default format', 'Parquet', 'None (depends on files)'],
          ],
        },
      },
    ],
    flashcards: [
      { front: 'Managed table: who manages what?', back: 'A managed table is a table where Spark/Hive manages both metadata AND data.' },
      { front: 'DROP on a managed table?', back: 'Spark removes both: the table entry from the metastore the actual data files from disk' },
      { front: 'DROP on an external table?', back: 'DROP TABLE deletes only metadata, NOT data files' },
      { front: 'When is a table always external?', back: 'If LOCATION /path is provided table is always external.' },
      { front: 'Default format of a managed table?', back: 'Format defaults to Parquet (unless specified)' },
      { front: 'When to use external tables?', back: 'Data is shared across many tools (Spark, Hive, Presto, etc.)' },
    ],
    quiz: [
      {
        q: 'You run DROP TABLE on an external table. What happens to the files?',
        options: ['Deleted', 'Moved to trash', 'Deletes metadata only', 'Converted to Parquet'],
        answer: 2,
        evidence: 'DROP TABLE deletes only metadata, NOT data files',
      },
      {
        q: 'Where does a managed table store its data?',
        options: ['User defined LOCATION', 'Warehouse directory', 'Driver memory', 'Metastore'],
        answer: 1,
        evidence: 'Spark stores data inside the warehouse directory',
      },
    ],
    reels: [
      {
        hook: 'DROP TABLE: who loses data?',
        lines: ['If you DROP the table data is deleted', 'DROP TABLE deletes only metadata, NOT data files', 'If LOCATION /path is provided table is always external.'],
      },
    ],
  },
  {
    num: 12,
    slug: 'dataframe-writer',
    title: 'DataFrame Writer API & Partition Pruning',
    file: '12_DataFrame_Writer_API_and_Partition_Pruning.pdf',
    summary: 'The DataFrame Writer API is used to persist a DataFrame to storage.',
    minutes: 8,
    sections: [
      {
        heading: 'Writing data',
        points: [
          'Files (HDFS, S3, local)',
          'Tables (Hive metastore, Spark catalog)',
          'Different formats (csv, parquet, json, delta, etc.)',
        ],
        code: 'df.write \\\n.format("parquet") \\\n.mode("overwrite") \\\n.save("/data/output")',
      },
      {
        heading: 'File formats',
        points: [
          'Parquet (recommended default)',
          'Columnar Compressed Schema stored with data Fast for analytics',
          'Text based No schema stored Needs options',
          'Common in Hive ecosystems',
        ],
      },
      {
        heading: 'Partitioning on write',
        viz: 'writer',
        points: [
          'Partitioning physically organizes data into folders.',
          'Partition columns are not written inside files',
          'Partitioning should be done on columns which do not have very high distinct values like order_id.',
          'Over partitioning causes small files',
        ],
        code: 'df.write \\\n.partitionBy("order_date") \\\n.parquet("/data/orders")',
      },
      {
        heading: 'Bucketing',
        points: [
          'Bucketing distributes data into fixed number of buckets.',
          'Works only with saveAsTable',
          'Requires Hive support',
          'it helps in optimizing joins',
        ],
      },
      {
        heading: 'Files, noop and tips',
        points: [
          'Number of output files = number of partitions',
          'Use coalesce to reduce files',
          'Triggers full execution',
          'No data written',
          'Partition only on low cardinality columns',
          'Use bucketing for frequent joins',
        ],
        code: 'df.write.format("noop").save()',
      },
    ],
    flashcards: [
      { front: 'What does partitionBy do?', back: 'Partitioning physically organizes data into folders.' },
      { front: 'Are partition columns stored in the files?', back: 'Partition columns are not written inside files' },
      { front: 'What does over-partitioning cause?', back: 'Over partitioning causes small files' },
      { front: 'What does bucketing require?', back: 'Works only with saveAsTable' },
      { front: 'How many output files are written?', back: 'Number of output files = number of partitions' },
      { front: 'What is the noop writer for?', back: 'Used for debugging and explain plans' },
      { front: 'Recommended default format?', back: 'Parquet (recommended default)' },
    ],
    quiz: [
      {
        q: 'Which column is a bad choice for partitionBy?',
        options: ['order_status', 'state', 'order_id', 'order_date'],
        answer: 2,
        evidence: 'Partitioning should be done on columns which do not have very high distinct values like order_id.',
      },
      {
        q: 'What does the noop writer do?',
        options: ['Writes CSV', 'No data written', 'Writes to the metastore', 'Caches data'],
        answer: 1,
        evidence: 'Triggers full execution',
      },
      {
        q: 'Which format stores no schema?',
        options: ['Parquet', 'ORC', 'CSV', 'Delta'],
        answer: 2,
        evidence: 'CSV does not store schema',
      },
    ],
    reels: [
      {
        hook: 'Folders are filters',
        lines: ['Partitioning physically organizes data into folders.', 'order_date=2025-01-01/', 'Partition only on low cardinality columns'],
      },
    ],
  },
  {
    num: 13,
    slug: 'initial-partitions',
    title: 'Initial Number of Partitions',
    file: '13_Initial_number_of_partitions.pdf',
    summary: 'Number of partitions will be max(number of cores , filesize/128mb)',
    minutes: 4,
    sections: [
      {
        heading: 'The rule',
        viz: 'partitions',
        points: [
          'The maximum file size by configuration will be 128 mb.',
          'spark.sql.files.maxPartitionBytes (default ~128 MB)',
          'spark.sparkContext.defaultParallelism = number of cores',
        ],
        callout: 'Number of partitions will be max(number of cores , filesize/128mb)',
      },
      {
        heading: 'Many small files',
        points: ['Initial number of partitions when we are reading multiple small files .'],
        code: 'spark.conf.get("spark.sql.files.openCostInBytes") # (default ~4 MB)',
      },
    ],
    flashcards: [
      { front: 'Max partition size config?', back: 'spark.sql.files.maxPartitionBytes (default ~128 MB)' },
      { front: 'defaultParallelism equals…', back: 'spark.sparkContext.defaultParallelism = number of cores' },
      { front: 'Initial partitions formula?', back: 'Number of partitions will be max(number of cores , filesize/128mb)' },
      { front: 'Config that matters for many small files?', back: 'spark.conf.get("spark.sql.files.openCostInBytes") # (default ~4 MB)' },
    ],
    quiz: [
      {
        q: 'Reading a 40 MB file on 8 cores gives how many partitions?',
        options: ['1', '8', '40', '200'],
        answer: 1,
        evidence: 'Number of partitions will be max(number of cores , filesize/128mb)',
      },
      {
        q: 'Default of spark.sql.files.openCostInBytes?',
        options: ['128 MB', '(default ~4 MB)', '1 MB', '64 MB'],
        answer: 1,
        evidence: 'spark.conf.get("spark.sql.files.openCostInBytes") # (default ~4 MB)',
      },
    ],
    reels: [
      {
        hook: 'One number to remember: 128',
        lines: ['The maximum file size by configuration will be 128 mb.', 'Number of partitions will be max(number of cores , filesize/128mb)'],
      },
    ],
  },
  {
    num: 14,
    slug: 'cache-persist',
    title: 'Cache and Persist',
    file: '14_Cache_and_Persist.pdf',
    summary: 'Caching avoids this by storing intermediate results in memory or disk.',
    minutes: 7,
    sections: [
      {
        heading: 'Why cache?',
        points: [
          'Spark is lazy.',
          'If the same DataFrame is used multiple times, Spark will: Recompute it again and again Read data again from source Repeat transformations',
          'Caching avoids this by storing intermediate results in memory or disk.',
        ],
      },
      {
        heading: 'cache()',
        viz: 'cache',
        points: [
          'cache() is a shortcut for persist() with default storage level.',
          'Lazy operation (nothing happens immediately)',
          'Data is cached only after an action',
          'Default storage level: MEMORY_AND_DISK',
        ],
        code: 'df.cache()\ndf.count() # triggers caching of all partitions',
      },
      {
        heading: 'persist() and storage levels',
        points: ['persist() gives full control over how data is stored.'],
        table: {
          head: ['Storage Level', 'Meaning'],
          rows: [
            ['MEMORY_ONLY', 'Store only in memory'],
            ['MEMORY_AND_DISK', 'Spill to disk if memory is insufficient'],
            ['DISK_ONLY', 'Store only on disk'],
          ],
        },
      },
      {
        heading: 'MEMORY_ONLY when data does not fit',
        points: [
          'Spark tries to cache each partition in memory',
          'If a partition fits, it is cached',
          'Spark does not: Spill to disk Throw an error Block execution',
          'Recompute the partition from lineage/DAG',
        ],
      },
      {
        heading: 'Best practices',
        points: [
          'Cache only if reused multiple times',
          'Cache after expensive transformations (joins, aggregations)',
          'Trigger full action like count() after cache',
          'Always unpersist() when done',
        ],
        code: 'spark.sql("CACHE TABLE orders")',
      },
    ],
    flashcards: [
      { front: 'What is cache()?', back: 'cache() is a shortcut for persist() with default storage level.' },
      { front: 'Default storage level of cache?', back: 'Default storage level: MEMORY_AND_DISK' },
      { front: 'When is data actually cached?', back: 'Data is cached only after an action' },
      { front: 'MEMORY_ONLY partition that does not fit?', back: 'Not cached Dropped immediately' },
      { front: 'Why unpersist?', back: 'Occupies executor memory Can cause memory pressure' },
      { front: 'How to check if a table is cached?', back: 'spark.catalog.isCached("orders")' },
    ],
    quiz: [
      {
        q: 'cache() is equivalent to…',
        options: ['persist(StorageLevel.MEMORY_ONLY)', 'df.persist(StorageLevel.MEMORY_AND_DISK)', 'persist(DISK_ONLY)', 'checkpoint()'],
        answer: 1,
        evidence: 'df.persist(StorageLevel.MEMORY_AND_DISK)',
      },
      {
        q: 'With MEMORY_ONLY, a partition that does not fit is…',
        options: ['Spilled to disk', 'Not cached', 'Compressed', 'An error'],
        answer: 1,
        evidence: 'If a partition does not fit, it is: Not cached Dropped immediately',
      },
      {
        q: 'You call df.cache(). When is the data actually cached?',
        options: ['Immediately', 'Data is cached only after an action', 'When the session ends', 'Never'],
        answer: 1,
        evidence: 'Lazy operation (nothing happens immediately)',
      },
    ],
    reels: [
      {
        hook: 'cache() does nothing… yet',
        lines: ['Lazy operation (nothing happens immediately)', 'Data is cached only after an action', 'Trigger full action like count() after cache'],
      },
    ],
  },
  {
    num: 15,
    slug: 'join-strategies',
    title: 'Join Strategies',
    file: '15_Join_Strategies_.pdf',
    summary: 'When you write a join in Spark, Spark decides how to execute it.',
    minutes: 8,
    sections: [
      {
        heading: 'What "hash" means',
        points: [
          'Hash = building an in memory hash table on the join key.',
          'Join key is passed through a hash function',
          'Hash value decides bucket location',
          'Spark uses hashing only when it is safe and efficient.',
        ],
      },
      {
        heading: 'Pick the strategy',
        viz: 'joins',
        points: [
          'One side is small enough to fit in executor as well as driver memory',
          'Hash table broadcasted to all executors',
          'Fastest join strategy',
          'If hash table is too big OOM',
        ],
      },
      {
        heading: 'Shuffle sort merge join',
        points: [
          'Both tables are large',
          'Shuffle both tables',
          'Sort by join key',
          'Merge matching rows sequentially',
          'Sorting allows streaming',
          'Default strategy for big data joins.',
        ],
      },
      {
        heading: 'Shuffle hash join',
        points: [
          'One side is smaller but cannot be broadcasted',
          'Smaller side builds hash table per partition',
          'Larger side probes that hash table',
          'Less common in modern Spark, often replaced by Sort Merge Join.',
        ],
        code: 'df_orders.join(broadcast(df_products), "product_id", "inner")',
      },
      {
        heading: 'Bucket join',
        points: [
          'Bucketing is used primarily to improve the performance of join operations.',
          'You should create bucket on same column and same number of buckets for both the datasets',
        ],
      },
    ],
    flashcards: [
      { front: 'What does "hash" mean in joins?', back: 'Hash = building an in memory hash table on the join key.' },
      { front: 'When is a broadcast hash join used?', back: 'One side is small enough to fit in executor as well as driver memory' },
      { front: 'Risk of a broadcast join?', back: 'If hash table is too big OOM' },
      { front: 'Default join for big data?', back: 'Default strategy for big data joins.' },
      { front: 'Why no hash in sort merge join?', back: 'Hash tables need memory' },
      { front: 'Rule for bucket joins?', back: 'You should create bucket on same column and same number of buckets for both the datasets' },
    ],
    quiz: [
      {
        q: 'Orders (1 GB) join products (12 MB). Fastest strategy?',
        options: ['Shuffle sort merge', 'Broadcast Hash Join', 'Cross join', 'Shuffle hash'],
        answer: 1,
        evidence: 'Fastest join strategy',
      },
      {
        q: 'Which strategy shuffles both tables and sorts them?',
        options: ['Broadcast Hash Join', 'Shuffle Sort Merge Join', 'Bucket join', 'Left semi join'],
        answer: 1,
        evidence: 'Shuffle both tables',
      },
      {
        q: 'How do you force a shuffle hash join in the demo?',
        options: ['broadcast()', 'df_products.hint("shuffle_hash")', 'repartition()', 'cache()'],
        answer: 1,
        evidence: 'df_orders.join(df_products.hint("shuffle_hash"), "product_id", "inner")',
      },
    ],
    reels: [
      {
        hook: 'Three joins, one decision',
        lines: ['One side is small enough to fit in executor as well as driver memory', 'Both tables are large', 'One side is smaller but cannot be broadcasted'],
      },
    ],
  },
  {
    num: 16,
    slug: 'sort-vs-hash-aggregate',
    title: 'Sort Aggregate vs Hash Aggregate',
    file: '16_Sort_Aggregate_vs_Hash_Aggregate.pdf',
    summary: 'Spark has two main physical strategies to do this:',
    minutes: 5,
    sections: [
      {
        heading: 'Hash aggregate',
        viz: 'aggregate',
        points: [
          'Spark creates an in memory hash table',
          'Group by keys fit in memory',
          'This is the default and fastest approach in most cases.',
          'Partial Hash Aggregate (before shuffle )',
          'Final Hash Aggregate (after shuffle)',
        ],
      },
      {
        heading: 'Sort aggregate',
        points: [
          'Spark sorts data by group by key',
          'Aggregates consecutive rows with same key',
          'Very high cardinality keys',
          'Works even when hash tables cannot fit in memory',
          'You will always see a Sort operator before it.',
        ],
      },
      {
        heading: 'Side by side',
        points: [],
        table: {
          head: ['Aspect', 'Hash Aggregate', 'Sort Aggregate'],
          rows: [
            ['Technique', 'Hash table', 'Sorting + scan'],
            ['Memory usage', 'High', 'Lower'],
            ['Speed', 'Faster', 'Slower'],
            ['Needs sorting', 'No', 'Yes'],
            ['Default choice', 'Yes', 'No'],
          ],
        },
      },
    ],
    flashcards: [
      { front: 'What is the default aggregation strategy?', back: 'This is the default and fastest approach in most cases.' },
      { front: 'Why two HashAggregates in a plan?', back: 'Partial Hash Aggregate (before shuffle )' },
      { front: 'When does Spark use Sort Aggregate?', back: 'Data is already sorted by grouping key' },
      { front: 'Sort aggregate advantage?', back: 'Works even when hash tables cannot fit in memory' },
      { front: 'What appears before SortAggregate in a plan?', back: 'You will always see a Sort operator before it.' },
    ],
    quiz: [
      {
        q: 'Which aggregate uses lower memory?',
        options: ['Hash Aggregate', 'Sort Aggregate', 'Both equal', 'Neither uses memory'],
        answer: 1,
        evidence: 'Lower memory usage',
      },
      {
        q: 'A common trigger for Sort Aggregate is…',
        options: ['Low cardinality keys', 'Very high cardinality keys', 'Broadcast joins', 'Using Parquet'],
        answer: 1,
        evidence: 'Very high cardinality keys',
      },
    ],
    reels: [
      {
        hook: 'Hash or sort?',
        lines: ['Spark creates an in memory hash table', 'Spark sorts data by group by key', 'This is the default and fastest approach in most cases.'],
      },
    ],
  },
  {
    num: 17,
    slug: 'catalyst-optimizer',
    title: 'Catalyst Optimizer (SQL Engine)',
    file: '17_Catalyst_Optimizer_in_Apache_Spark_(SQL_Engine).pdf',
    summary: "Apache Spark's Catalyst Optimizer is a powerful component that enhances the performance of Spark applications by optimizing the execution of data queries.",
    minutes: 7,
    sections: [
      {
        heading: 'What Catalyst does',
        points: [
          "The Catalyst Optimizer takes a query, expressed in Spark's DataFrame or SQL API, and transforms it into an optimized physical plan for execution.",
          'The goal of these optimizations is to reduce the amount of data that needs to be processed and to simplify the operations themselves.',
          'It works with SQL and dataframe API and not with low level rdd api.',
        ],
      },
      {
        heading: 'The four stages',
        viz: 'catalyst',
        points: [
          'Analysis: In this stage, the Catalyst Optimizer analyzes the logical plan to resolve references to named expressions, like resolving column names or table names.',
          'Logical Optimization : The optimizer applies rule-based optimizations to the logical plan, such as predicate pushdown or constant folding.',
          'Physical Planning : The optimizer generates several physical plans from the logical plan and chooses the most efficient one based on cost estimation.',
          'Code Generation : Finally, the optimizer generates executable bytecode to run the query.',
        ],
        code: 'df_orders.select("oort").show()',
      },
      {
        heading: 'Tungsten',
        points: [
          'Tungsten is a performance optimization engine in Spark SQL that focuses on CPU and memory efficiency',
          'Catalyst decides what to do',
          'Tungsten decides how fast it runs',
          'Uses binary format instead of JVM objects',
          'Fuses multiple operators (filter, project, join) into one loop',
          'Processes data in batches instead of row by row',
        ],
      },
    ],
    flashcards: [
      { front: 'What does Catalyst produce?', back: 'an optimized physical plan for execution' },
      { front: 'Name the 4 Catalyst stages.', back: 'Analysis' },
      { front: 'Example logical optimizations?', back: 'such as predicate pushdown or constant folding' },
      { front: 'Does Catalyst work with RDDs?', back: 'It works with SQL and dataframe API and not with low level rdd api.' },
      { front: 'Catalyst vs Tungsten?', back: 'Catalyst decides what to do Tungsten decides how fast it runs' },
      { front: 'What is whole-stage code generation?', back: 'Generates Java bytecode for entire query stages' },
    ],
    quiz: [
      {
        q: 'Selecting a column that does not exist fails in which Catalyst stage?',
        options: ['Analysis', 'Logical Optimization', 'Physical Planning', 'Code Generation'],
        answer: 0,
        evidence: 'like resolving column names or table names.',
      },
      {
        q: 'Which stage picks between several physical plans by cost?',
        options: ['Analysis', 'Physical Planning', 'Code Generation', 'Tungsten'],
        answer: 1,
        evidence: 'The optimizer generates several physical plans from the logical plan and chooses the most efficient one based on cost estimation.',
      },
      {
        q: 'What does Tungsten focus on?',
        options: ['Query logic', 'CPU and memory efficiency', 'Network security', 'File formats'],
        answer: 1,
        evidence: 'focuses on CPU and memory efficiency, not query logic',
      },
    ],
    reels: [
      {
        hook: 'Your query, rewritten',
        lines: ['Analysis', 'Logical Optimization', 'Physical Planning', 'Code Generation', 'Catalyst decides what to do Tungsten decides how fast it runs'],
      },
    ],
  },
]
