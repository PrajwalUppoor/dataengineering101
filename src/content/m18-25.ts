import type { Module } from './types'

export const m18_25: Module[] = [
  {
    num: 18,
    slug: 'aqe',
    title: 'AQE (Adaptive Query Execution)',
    file: '18_AQE_(Adaptive_Query_Execution).pdf',
    summary: 'Adaptive Query Execution (AQE) is a dynamic query optimization framework in Apache Spark 3.0+ that re-optimizes and adjusts query plans based on runtime data statistics.',
    minutes: 7,
    sections: [
      {
        heading: 'The problems AQE solves',
        points: [
          'Partition skew happens when data is unevenly distributed across partitions',
          'A few partitions are very large',
          'Overall job waits for the slowest task',
          'by default 200 and some partitions can have empty or very less data.',
          'Once a plan is created, Spark cannot change it even if it is bad.',
          'Sort Merge Join instead of Broadcast Join',
        ],
      },
      {
        heading: 'Salting',
        viz: 'aqe',
        points: ['Salting is a technique to fix data skew by artificially spreading a hot key across multiple partitions.', 'we need to write a logic to combine the result for each key'],
      },
      {
        heading: 'What AQE does at runtime',
        points: [
          '1- Dynamically coalesing number of shuffle partitions',
          'it will remove empty partitions and it can also coalesce partititions which have less data',
          '2- Dynamically handling partition skew',
          '3- Dynamically switching join strategies',
          'during shuffle it calculates runtime stats and get the latest view of data count/size , skewness etc',
        ],
        code: 'spark.conf.set("spark.sql.adaptive.enabled",True)',
      },
    ],
    flashcards: [
      { front: 'What is AQE?', back: 'Adaptive Query Execution (AQE) is a dynamic query optimization framework in Apache Spark 3.0+' },
      { front: 'What is partition skew?', back: 'Partition skew happens when data is unevenly distributed across partitions' },
      { front: 'What is salting?', back: 'Salting is a technique to fix data skew by artificially spreading a hot key across multiple partitions.' },
      { front: 'Problem with a static plan?', back: 'Once a plan is created, Spark cannot change it even if it is bad.' },
      { front: 'Three AQE features?', back: '1- Dynamically coalesing number of shuffle partitions' },
      { front: 'How to enable AQE?', back: 'spark.conf.set("spark.sql.adaptive.enabled",True)' },
    ],
    quiz: [
      {
        q: 'What can skewed partitions lead to?',
        options: ['Faster jobs', 'can lead to out of memory error', 'Fewer stages', 'Smaller files'],
        answer: 1,
        evidence: 'can lead to out of memory error',
      },
      {
        q: 'Which of these is something AQE does?',
        options: ['Rewrites Python UDFs in Scala', '3- Dynamically switching join strategies', 'Adds more DataNodes', 'Encrypts shuffle files'],
        answer: 1,
        evidence: '3- Dynamically switching join strategies',
      },
      {
        q: 'AQE re-optimizes using…',
        options: ['runtime data statistics', 'Only the file names', 'User hints only', 'Random sampling at compile time'],
        answer: 0,
        evidence: 're-optimizes and adjusts query plans based on runtime data statistics.',
      },
    ],
    reels: [
      {
        hook: 'One hot key ruins everything',
        lines: ['A few partitions are very large', 'Overall job waits for the slowest task', 'Salting is a technique to fix data skew by artificially spreading a hot key across multiple partitions.'],
      },
    ],
  },
  {
    num: 19,
    slug: 'executors-dynamic-allocation',
    title: 'Executors & Dynamic Resource Allocation',
    file: '19_Number_of_executors_and_dynamic_resource_allocation.pdf',
    summary: 'An executor is a JVM process that runs tasks in parallel on a worker node.',
    minutes: 14,
    sections: [
      {
        heading: 'Fat vs thin executors',
        points: [
          'Memory assigned to an executor is not shared with other executors.',
          'This is called a fat executor.',
          'This is called thin executors.',
          'Very large heap long GC pauses',
          'One executor failure loses all memory and all running tasks',
          'Smaller JVM heaps faster GC',
          'Better fault isolation',
        ],
        callout: 'Thin executors do not increase total CPU, but they reduce the blast radius of memory pressure and GC pauses.',
      },
      {
        heading: 'Too thin is also bad',
        points: [
          'Too many JVMs',
          'High JVM startup overhead',
          'Driver becomes busy managing executors instead of work',
          'You waste memory and CPU on managing executors, not on processing data.',
        ],
      },
      {
        heading: 'Size your executors',
        viz: 'executors',
        points: [
          '1 core for OS usable cores = 15',
          'Cores per executor = 5',
          'Executors per node = 15 / 5 = 3',
          'Memory per executor = 58 GB / 3 19 GB',
          'Total executors = 6 3 = 18',
        ],
        code: 'spark.executor.memory = 18g\nspark.executor.memoryOverhead = 2g',
        callout: 'CPU decides how many tasks can run in parallel, but memory decides how stable and predictable Spark execution will be.',
      },
      {
        heading: 'Dynamic resource allocation',
        points: [
          'Idle executors waste memory and CPU',
          'One job can block resources needed by another job',
          'Dynamic allocation solves this by adding and removing executors at runtime.',
          'requests more executors when there is pending work',
          'releases executors when they stay idle',
          'For instance, an application will add 1 executor in the first round, and then 2, 4, 8 and so on executors in the subsequent rounds.',
        ],
      },
      {
        heading: 'Shuffle safety and limits',
        points: [
          'Dynamic allocation depends on shuffle safety.',
          'External Shuffle Service',
          'Shuffle tracking (Spark 3+)',
          'Without this, Spark cannot safely remove executors.',
          'Spark starts with 4 executors',
          'Can scale down to 2',
          'Can scale up to 20 if needed',
        ],
        code: 'minExecutors = 2\ninitialExecutors = 4\nmaxExecutors = 20',
      },
      {
        heading: 'When not to use it',
        points: [
          'You rely heavily on cached DataFrames',
          'You want stable, predictable executor layout',
          'Low latency interactive workloads (executor churn hurts)',
        ],
        callout: 'Dynamic allocation optimizes cluster utilization, not individual job speed.',
      },
    ],
    flashcards: [
      { front: 'What is an executor?', back: 'An executor is a JVM process that runs tasks in parallel on a worker node.' },
      { front: 'Fat executor?', back: 'Option 1: One executor per node This is called a fat executor.' },
      { front: 'Ideal cores per executor?', back: 'Cores per executor = 5' },
      { front: 'Executor memory rule of thumb?', back: 'Executor memory = (Node memory reserved memory) / executors per node' },
      { front: 'How much to reserve per node?', back: 'Reserve 5 8 GB per node' },
      { front: 'What does dynamic allocation do?', back: 'Dynamic allocation solves this by adding and removing executors at runtime.' },
      { front: 'How fast does dynamic allocation ramp up?', back: 'the number of executors requested in each round increases exponentially from the previous round.' },
      { front: 'What preserves shuffle files when executors leave?', back: 'The solution for preserving shuffle files is to use an external shuffle service' },
      { front: 'Static vs dynamic allocation mental model?', back: 'Static allocation = reserve seats in advance' },
    ],
    quiz: [
      {
        q: '6 nodes × 16 cores × 64 GB, 5 cores per executor. Executors per node?',
        options: ['2', '3', '5', '16'],
        answer: 1,
        evidence: 'Executors per node = 15 / 5 = 3',
      },
      {
        q: 'Same cluster: total executors?',
        options: ['6', '15', '18', '96'],
        answer: 2,
        evidence: 'Total executors = 6 3 = 18',
      },
      {
        q: 'Why are very large executor heaps (40-60 GB) a problem?',
        options: ['Long stop the world GC pauses', 'They use fewer cores', 'They cannot cache', 'They need Kubernetes'],
        answer: 0,
        evidence: 'Long stop the world GC pauses',
      },
      {
        q: 'Dynamic allocation requests executors when…',
        options: ['the driver starts', 'it has pending tasks waiting to be scheduled', 'a task fails', 'memory is idle'],
        answer: 1,
        evidence: 'A Spark application with dynamic allocation enabled requests additional executors when it has pending tasks waiting to be scheduled.',
      },
    ],
    reels: [
      {
        hook: 'The 64 GB node puzzle',
        lines: ['6 Nodes', '16 Cores per node', '64 GB Memory per node', 'Executors per node = 15 / 5 = 3', 'Total executors = 6 3 = 18'],
      },
      {
        hook: 'Book seats, release seats',
        lines: ['Static allocation = reserve seats in advance', 'Dynamic allocation = book seats when people arrive and release them when they leave'],
      },
    ],
  },
  {
    num: 20,
    slug: 'spark-submit',
    title: 'spark-submit',
    file: '20_spark-submit_.pdf',
    summary: 'spark-submit is the official entry point to run a Spark application on a cluster.',
    minutes: 7,
    sections: [
      {
        heading: 'What spark-submit does',
        viz: 'submit',
        points: [
          'Starts a new Spark driver',
          'Requests resources from the cluster manager',
          'Launches executors on worker nodes',
          'Runs your Spark job end to end',
          'Each spark-submit = one Spark application',
        ],
        code: 'spark-submit \\\n--master spark://spark-master:7077 \\\n--deploy-mode client \\\njob.py',
      },
      {
        heading: 'Client vs cluster mode',
        points: [
          'Driver runs on the machine where spark-submit is executed',
          'Logs are visible in the terminal',
          'Driver runs on a worker node',
          'spark-submit exits after submission',
          'Note: Cluster mode is not supported in spark standalone cluster.',
        ],
      },
      {
        heading: 'Resources and configs',
        points: ['4 executors', 'Each executor has 2 cores', 'Each executor has 4 GB memory', 'Anything passed here overrides everything else.'],
        code: 'spark-submit \\\n--executor-memory 4g \\\n--executor-cores 2 \\\n--num-executors 4 \\\njob.py',
      },
      {
        heading: 'Config priority (highest to lowest)',
        points: [
          'spark-submit command line options (highest priority)',
          'SparkSession.builder.config() in code',
          '$SPARK_HOME/conf/spark-defaults.conf',
          'Spark internal defaults (lowest priority)',
        ],
      },
    ],
    flashcards: [
      { front: 'What is spark-submit?', back: 'spark-submit is the official entry point to run a Spark application on a cluster.' },
      { front: 'Client mode: where is the driver?', back: 'Driver runs on the machine where spark-submit is executed' },
      { front: 'Cluster mode: where is the driver?', back: 'Driver runs on a worker node' },
      { front: 'Highest-priority config source?', back: 'spark-submit command line options (highest priority)' },
      { front: 'Ship Python dependencies?', back: '--py-files utils.zip' },
      { front: 'Is Jupyter the driver when it runs !spark-submit?', back: 'Jupyter is not the driver' },
      { front: 'spark-submit in one line?', back: 'If Spark is a car, spark-submit is the ignition key.' },
    ],
    quiz: [
      {
        q: 'shuffle.partitions is 5 in code and 10 on the spark-submit command line. Which wins?',
        options: ['5', '10', '200', 'Error'],
        answer: 1,
        evidence: 'Anything passed here overrides everything else.',
      },
      {
        q: 'Which deploy mode is used for production pipelines?',
        options: ['Client Mode', 'Cluster Mode', 'Local mode', 'Notebook mode'],
        answer: 1,
        evidence: 'Cluster Mode',
      },
      {
        q: 'Which mode is not supported on a Spark standalone cluster in these notes?',
        options: ['Client mode', 'Cluster mode', 'Both', 'Neither'],
        answer: 1,
        evidence: 'Note: Cluster mode is not supported in spark standalone cluster.',
      },
    ],
    reels: [
      {
        hook: 'Turn the key',
        lines: ['A new Driver JVM is created', 'Driver connects to Cluster Manager', 'Cluster manager allocates executors', 'Executors register back with the driver', 'If Spark is a car, spark-submit is the ignition key.'],
      },
    ],
  },
  {
    num: 21,
    slug: 'json-schema-evolution',
    title: 'Working with JSON & Schema Evolution',
    file: '21_Working_with_json_and_schema_evolution.pdf',
    summary: 'Schema evolution means data schema changes over time while old data still exists',
    minutes: 6,
    sections: [
      {
        heading: 'Nested JSON',
        points: ['# use exploded to convert list into rows', '# pass schema of your json (best practice)'],
        code: 'df_exploded = df.withColumn("item", explode("items"))',
      },
      {
        heading: 'Schema evolution and mergeSchema',
        viz: 'schema',
        points: [
          'Common changes: Add column Drop column Rename column Change data type',
          'Spark computes union of columns across files',
          'Only Parquet , ORC store schema in file metadata.',
          'Spark reads schema from one file only',
          'Which file is chosen is not guaranteed',
        ],
        code: 'spark.read.option("mergeSchema", "true").parquet("/data")',
      },
      {
        heading: 'Limits and cost',
        points: [
          'Column rename (seen as drop + add)',
          'Conflicting data types',
          'Spark must read metadata from every file',
          "That's why it is disabled by default.",
        ],
        callout: 'mergeSchema forces Spark to union schemas across Parquet files, trading startup performance for correctness.',
      },
    ],
    flashcards: [
      { front: 'How to turn an array into rows?', back: 'df_exploded = df.withColumn("item", explode("items"))' },
      { front: 'What is schema evolution?', back: 'Schema evolution means data schema changes over time while old data still exists' },
      { front: 'What does mergeSchema do?', back: 'Spark computes union of columns across files' },
      { front: 'Default behavior without mergeSchema?', back: 'Spark reads schema from one file only' },
      { front: 'What can mergeSchema not handle well?', back: 'Column rename (seen as drop + add)' },
      { front: 'Why is mergeSchema off by default?', back: 'Spark must read metadata from every file' },
    ],
    quiz: [
      {
        q: 'Without mergeSchema, missing columns become…',
        options: ['Errors', 'null', 'Empty strings', 'Zero'],
        answer: 1,
        evidence: 'Missing columns null',
      },
      {
        q: 'A column rename looks like what to mergeSchema?',
        options: ['A type change', 'Column rename (seen as drop + add)', 'Nothing', 'A new partition'],
        answer: 1,
        evidence: 'Column rename (seen as drop + add)',
      },
    ],
    reels: [
      {
        hook: 'New column, old files',
        lines: ['Spark reads schema from one file only', 'Which file is chosen is not guaranteed', 'mergeSchema forces Spark to union schemas across Parquet files, trading startup performance for correctness.'],
      },
    ],
  },
  {
    num: 22,
    slug: 'parquet',
    title: 'Parquet File Format',
    file: '22_Parquet_File_Format_and_schema_evolution.pdf',
    summary: 'Parquet is a columnar storage file format used in big data systems like Spark, Hive, Presto, Snowflake, Databricks.',
    minutes: 8,
    sections: [
      {
        heading: 'Columnar storage',
        viz: 'parquet',
        points: [
          'Parquet stores data column by column, not row by row.',
          'Benefits: less IO faster scans lower memory usage huge speed gain for analytics',
        ],
      },
      {
        heading: 'Compression and encoding',
        points: [
          'Each column is compressed separately.',
          'same type values together',
          'Dictionary encoding repeated values stored once',
          'Run Length Encoding repeating values compressed',
          'Encoding + compression together very high efficiency.',
        ],
        table: {
          head: ['Codec', 'Trade-off'],
          rows: [
            ['snappy', 'default in Spark, fast'],
            ['gzip', 'higher compression, slower'],
            ['lz4', 'very fast'],
            ['zstd', 'modern, strong compression'],
          ],
        },
      },
      {
        heading: 'Metadata and predicate pushdown',
        points: [
          'Parquet stores metadata inside the file footer.',
          'min max values per column chunk',
          'If file chunk max = 500 skip file completely',
        ],
      },
      {
        heading: 'File structure',
        points: [
          'horizontal chunk of rows',
          'Inside each row group columns stored separately.',
          'parallel reading',
          'predicate pruning',
          'Called column chunk.',
        ],
        code: 'Header\nRow Group 1\nRow Group 2\nRow Group 3\nFooter (metadata)',
      },
      {
        heading: 'Best practices',
        points: ['Ideal parquet file size: 128 MB to 1 GB', 'many small parquet files', 'OPTIMIZE in Delta', 'repartition before write'],
      },
    ],
    flashcards: [
      { front: 'How does Parquet store data?', back: 'Parquet stores data column by column, not row by row.' },
      { front: 'Default Parquet codec in Spark?', back: 'snappy default in Spark, fast' },
      { front: 'Where is Parquet metadata stored?', back: 'Parquet stores metadata inside the file footer.' },
      { front: 'What is a row group?', back: 'horizontal chunk of rows' },
      { front: 'What enables file skipping?', back: 'min max values per column chunk' },
      { front: 'Ideal Parquet file size?', back: 'Ideal parquet file size: 128 MB to 1 GB' },
    ],
    quiz: [
      {
        q: 'select id from table on Parquet reads…',
        options: ['All columns', 'only id column', 'The footer only', 'Every row group twice'],
        answer: 1,
        evidence: 'only id column',
      },
      {
        q: 'Query: where id > 1000. A chunk has max = 500. What happens?',
        options: ['Read fully', 'skip file completely', 'Error', 'Read half'],
        answer: 1,
        evidence: 'If file chunk max = 500 skip file completely',
      },
      {
        q: 'Which encoding stores repeated values once?',
        options: ['Delta encoding', 'Bit packing', 'Dictionary encoding', 'Run Length Encoding'],
        answer: 2,
        evidence: 'Dictionary encoding repeated values stored once',
      },
    ],
    reels: [
      {
        hook: 'Why analysts love Parquet',
        lines: ['Parquet stores data column by column, not row by row.', 'only id column', 'NOT name, city', 'huge speed gain for analytics'],
      },
      {
        hook: 'Skip the whole file',
        lines: ['Parquet stores metadata inside the file footer.', 'where id > 1000', 'If file chunk max = 500 skip file completely'],
      },
    ],
  },
  {
    num: 23,
    slug: 'delta-lake',
    title: 'Delta Lake (vs Data Lake)',
    file: '23_Delta_lake_(vs_data_lake).pdf',
    summary: 'Delta Lake turns unreliable data lakes into trustworthy analytical databases.',
    minutes: 14,
    sections: [
      {
        heading: 'Data lakes and their problems',
        points: [
          'A data lake is a centralized storage system that stores data in raw format.',
          'Cheap storage',
          'No ACID guarantees',
          'Update/delete means rewrite entire files',
          'Two jobs writing at same time can corrupt data',
          'This is when people started calling data lakes data swamps.',
        ],
      },
      {
        heading: 'ACID, one letter at a time',
        points: [
          'A write operation is all or nothing.',
          'After a write completes, the data must always be in a valid and expected state.',
          "Concurrent operations should not see each other's intermediate states.",
          'Once a write is reported as successful, the data should not be lost',
          'Durability exists only at file level, not at table level',
        ],
      },
      {
        heading: 'What Delta Lake adds',
        points: [
          'Delta Lake is a storage layer built on top of data lakes that brings database like reliability to data lakes.',
          'Built on open formats (Parquet)',
          'Backed by a transaction log',
          'This log is the heart of Delta Lake.',
          'Readers either see old version or new version',
          'Roll back mistakes easily',
        ],
        callout: 'Data Lake + ACID + Versioning = Delta Lake',
      },
      {
        heading: 'Working with Delta tables',
        points: ['Delta supports row level updates.', 'No in place file modification.', 'Old versions remain for time travel', 'This removes files older than retention period.'],
        code: `MERGE INTO orders t
USING updates u
ON t.order_id = u.order_id
WHEN MATCHED THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *`,
      },
      {
        heading: 'Time travel',
        points: ['SELECT * FROM orders VERSION AS OF 5', "SELECT * FROM orders TIMESTAMP AS OF '2024-01-01'"],
      },
      {
        heading: 'Optimistic concurrency control',
        viz: 'delta',
        points: [
          'Pessimistic: lock the table before writing',
          'Optimistic: assume conflicts are rare, detect them at commit time',
          'Locking tables would kill parallelism',
          'Both jobs see a consistent snapshot',
          'Delta rejects Job B\'s commit',
          'Job B fails with a concurrency exception',
        ],
        callout: 'Delta lets everyone work freely, but only allows commits that keep the table correct.',
      },
    ],
    flashcards: [
      { front: 'Delta Lake formula?', back: 'Data Lake + ACID + Versioning = Delta Lake' },
      { front: 'Atomicity?', back: 'A write operation is all or nothing.' },
      { front: 'Isolation?', back: "Concurrent operations should not see each other's intermediate states." },
      { front: 'What is _delta_log?', back: 'This log is the heart of Delta Lake.' },
      { front: 'MERGE is used for…', back: 'CDC pipelines' },
      { front: 'Query an older version?', back: 'SELECT * FROM orders VERSION AS OF 5' },
      { front: 'What does VACUUM do?', back: 'This removes files older than retention period.' },
      { front: 'Why optimistic concurrency?', back: 'Locking tables would kill parallelism' },
      { front: 'Delta OCC in one line?', back: 'Delta Lake uses optimistic concurrency control where writers operate on snapshots and conflicts are detected at commit time' },
    ],
    quiz: [
      {
        q: 'Task 3 of 5 fails while writing to a plain data lake. Which ACID property is violated?',
        options: ['Atomicity', 'Isolation', 'Durability', 'None'],
        answer: 0,
        evidence: 'Atomicity is violated in Data Lakes',
      },
      {
        q: 'Delta is built on which open format?',
        options: ['CSV', 'Built on open formats (Parquet)', 'Avro', 'JSON'],
        answer: 1,
        evidence: 'Built on open formats (Parquet)',
      },
      {
        q: 'Job A updates order_id 101 while Job B deletes order_id 101, both from version 10. Result?',
        options: ['Both succeed', "Delta rejects Job B's commit", 'Table is locked', 'Data is corrupted'],
        answer: 1,
        evidence: 'Job B fails with a concurrency exception',
      },
      {
        q: 'How does Delta implement an UPDATE internally?',
        options: ['Edits files in place', 'Old files are marked as removed', 'Locks the table', 'Writes a CSV'],
        answer: 1,
        evidence: 'No in place file modification.',
      },
    ],
    reels: [
      {
        hook: 'Why lakes became swamps',
        lines: ['No ACID guarantees', 'Two jobs writing at same time can corrupt data', 'This is when people started calling data lakes data swamps.'],
      },
      {
        hook: 'Two writers, one table',
        lines: ['Both jobs see a consistent snapshot', 'No locks are taken', "Delta rejects Job B's commit", 'Delta lets everyone work freely, but only allows commits that keep the table correct.'],
      },
    ],
  },
  {
    num: 24,
    slug: 'spark-on-yarn',
    title: 'Spark Architecture on YARN',
    file: '24_Spark_Architecture_on_YARN_.pdf',
    summary: 'On YARN, the ResourceManager manages resources, the Application Master manages the Spark application, and workers run the actual tasks inside containers.',
    minutes: 8,
    sections: [
      {
        heading: 'Why an ApplicationMaster?',
        points: [
          'ApplicationMaster exists only for YARN.',
          'YARN is a generic resource manager.',
          'It does not know what Spark, Hive, or Tez are.',
          'For every application, bring your own manager who will talk to me.',
        ],
      },
      {
        heading: 'Inside the ResourceManager',
        points: [
          'The Scheduler is responsible for allocating resources (like memory and CPU) to the various running applications',
          'If a task fails, the Scheduler does not restart it',
          'Capacity Scheduler: Guarantees a certain amount of capacity to different organizations/queues.',
          'Fair Scheduler: Tries to give every running application a fair share of resources over time.',
          'The Applications Manager is responsible for accepting job submissions and managing the lifecycle of the Application Masters.',
        ],
      },
      {
        heading: 'The 7-step flow',
        viz: 'yarn',
        points: [
          'The Client submits an application (job) to the cluster through Driver.',
          'The Applications Manager registers the job and asks the Scheduler for a single resource container to run the Application Master.',
          'These tokens authorize the use of resources on specific nodes',
          'Note: During execution, these tasks send status updates (heartbeats) directly to the Application Master, not the Resource Manager.',
          'The Application Master then shuts down, and the Scheduler reclaims the resources for other jobs.',
        ],
      },
      {
        heading: 'Cluster vs client mode on YARN',
        points: [
          'In Spark cluster mode on YARN, the driver runs inside the ApplicationMaster.',
          'Driver = ApplicationMaster process',
          'Driver runs on the client machine',
          'ApplicationMaster runs on a YARN worker',
        ],
      },
    ],
    flashcards: [
      { front: 'Why does YARN need an ApplicationMaster?', back: 'YARN is a generic resource manager.' },
      { front: 'Does the YARN Scheduler restart failed tasks?', back: 'If a task fails, the Scheduler does not restart it' },
      { front: 'Who restarts a crashed Application Master?', back: 'If the Application Master itself crashes or fails, the Applications Manager is responsible for detecting this failure and restarting the Application Master instance on a new container.' },
      { front: 'What are Container Tokens?', back: 'it sends "Container Tokens" (permission slips) back to the Application Master.' },
      { front: 'Where do task heartbeats go?', back: 'directly to the Application Master, not the Resource Manager.' },
      { front: 'Cluster mode: where is the driver?', back: 'In Spark cluster mode on YARN, the driver runs inside the ApplicationMaster.' },
      { front: 'Roles in one line?', back: 'Resource Manager: The "Traffic Cop" that decides who gets resources.' },
    ],
    quiz: [
      {
        q: 'Which component accepts the job submission from the client?',
        options: ['Scheduler', 'Applications Manager', 'Application Master', 'NodeManager'],
        answer: 1,
        evidence: 'This request is received specifically by the Applications Manager inside the Resource Manager.',
      },
      {
        q: 'Which scheduler guarantees capacity to queues?',
        options: ['FIFO Scheduler', 'Capacity Scheduler', 'Fair Scheduler', 'DAG Scheduler'],
        answer: 1,
        evidence: 'Capacity Scheduler: Guarantees a certain amount of capacity to different organizations/queues.',
      },
      {
        q: 'In YARN client mode the driver and ApplicationMaster are…',
        options: ['The same process', 'They are separate processes', 'Both on the client', 'Both inside the ResourceManager'],
        answer: 1,
        evidence: 'They are separate processes',
      },
    ],
    reels: [
      {
        hook: 'Traffic cop, project manager, laborers',
        lines: [
          'Resource Manager: The "Traffic Cop" that decides who gets resources.',
          'Application Master: The "Project Manager" for a single specific job.',
          'Worker Nodes: The "Laborers" that do the actual work.',
        ],
      },
    ],
  },
  {
    num: 25,
    slug: 'memory-management',
    title: 'Memory Management in Spark',
    file: '25_Memory_Management_in_Spark.pdf',
    summary: 'Spark is an in-memory processing engine where all of the computation that a task does happens in memory.',
    minutes: 14,
    sections: [
      {
        heading: 'On-heap memory',
        viz: 'memory',
        points: [
          'on-heap memory is the JVM-managed memory assigned to each Spark executor.',
          'It is fully controlled by the JVM Garbage Collector, which means GC behavior directly impacts Spark performance.',
          'Inside the heap, Spark logically divides memory into 3 parts:',
        ],
        code: 'spark.executor.memory',
      },
      {
        heading: 'Reserved, user and unified memory',
        points: [
          "Reserved memory in Apache Spark is a fixed, hardcoded region of JVM heap memory (default 300MB ) dedicated exclusively to Spark's internal metadata, logging, and background threads.",
          "Think of it as Spark's emergency buffer to keep the executor alive.",
          'Objects created within UDFs (User-Defined Functions).',
          '(spark.executor.memory-300mb) * (1- spark.memory.fraction (0.6 by default))',
          '(spark.executor.memory-300mb) * ( spark.memory.fraction )',
        ],
      },
      {
        heading: 'Execution vs storage',
        points: [
          'Used for temporary data during active computations like shuffles, joins, sorts, and aggregations.',
          'Used for caching and persisting RDDs, DataFrames, and broadcast variables',
          'Execution memory can evict cached data if needed, but storage memory cannot take memory back from execution if execution memory is full.',
        ],
      },
      {
        heading: 'Off-heap and overhead',
        points: [
          'Off heap memory (by default disabled)',
          "Outside JVM: Off-heap memory is not part of the standard JVM heap space, meaning it is not subject to the JVM's garbage collection pauses",
          'it is much faster than spilling to disk.',
          'Overhead memory in Spark is typically calculated as the larger of either 10% of the container memory or 384 MB.',
        ],
      },
      {
        heading: 'Disk spill',
        points: [
          'when data is too large to fit in memory, it gets written to disk. This is known as disk spill.',
          'Disk spill is very inefficient.',
          'Inappropriate Partitioning: When you have too few partitions, and the partition sizes are larger than the available memory',
          'The easiest way to identify disk spill is through the Spark UI.',
        ],
      },
      {
        heading: 'Driver memory',
        points: [
          'The default driver memory is 1 GB, but it often needs to be increased for production workloads.',
          'The Python driver runs as a separate process',
          'If overhead is small, the driver is killed even when JVM heap looks healthy.',
        ],
        callout: 'Driver memory is mainly consumed by query planning and collected results, and most driver crashes are caused by pulling too much data to the driver.',
      },
    ],
    flashcards: [
      { front: 'Default reserved memory?', back: 'memory (default 300MB )' },
      { front: 'User memory formula?', back: '(spark.executor.memory-300mb) * (1- spark.memory.fraction (0.6 by default))' },
      { front: 'Unified (Spark) memory formula?', back: '(spark.executor.memory-300mb) * ( spark.memory.fraction )' },
      { front: 'Execution memory is used for…', back: 'Used for temporary data during active computations like shuffles, joins, sorts, and aggregations.' },
      { front: 'Can storage memory take memory back from execution?', back: 'storage memory cannot take memory back from execution if execution memory is full.' },
      { front: 'Overhead memory formula?', back: 'Formula: max(10% of Container Memory, 384 MB)' },
      { front: 'Is off-heap memory enabled by default?', back: 'Off heap memory (by default disabled)' },
      { front: 'What is disk spill?', back: 'when data is too large to fit in memory, it gets written to disk. This is known as disk spill.' },
      { front: 'Most common cause of driver crashes?', back: 'most driver crashes are caused by pulling too much data to the driver.' },
    ],
    quiz: [
      {
        q: 'Which formula gives the unified (Spark) memory of an executor?',
        options: ['spark.executor.memory * 0.6', '(spark.executor.memory-300mb) * ( spark.memory.fraction )', 'spark.executor.memory - 384 MB', 'spark.executor.memory / 2'],
        answer: 1,
        evidence: '(spark.executor.memory-300mb) * ( spark.memory.fraction )',
      },
      {
        q: 'Who wins when execution and storage both need memory?',
        options: ['Storage', 'Execution memory can evict cached data if needed', 'Neither', 'The driver decides'],
        answer: 1,
        evidence: 'Execution memory can evict cached data if needed, but storage memory cannot take memory back from execution if execution memory is full.',
      },
      {
        q: 'df_orders.collect() on a 1 GB file with 500 MB driver memory most likely…',
        options: ['Runs fine', 'OOM for driver', 'Spills on executors', 'Is lazy'],
        answer: 1,
        evidence: 'most driver crashes are caused by pulling too much data to the driver.',
      },
    ],
    reels: [
      {
        hook: 'Where did my 4 GB go?',
        lines: ['memory (default 300MB )', '(spark.executor.memory-300mb) * ( spark.memory.fraction )', 'Execution memory can evict cached data if needed'],
      },
      {
        hook: 'The disk-spill tax',
        lines: ['Disk spill is very inefficient.', 'Disk I/O (read/write) is significantly slower than memory access', 'The easiest way to identify disk spill is through the Spark UI.'],
      },
    ],
  },
]
