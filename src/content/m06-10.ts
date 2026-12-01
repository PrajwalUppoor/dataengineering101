import type { Module } from './types'

export const m06_10: Module[] = [
  {
    num: 6,
    slug: 'lambda-map-reduce',
    title: 'lambda, map and reduce (Python)',
    file: '06_lambda__map_and_reduce_functions_(python).pdf',
    summary: 'A lambda function is a small, anonymous function created without using def .',
    minutes: 5,
    sections: [
      {
        heading: 'lambda',
        points: [
          "It's used for short, one-line operations.",
          'For quick one-line operations',
          'Used heavily in Spark RDDs and DataFrames',
        ],
        code: 'lambda arguments: expression',
      },
      {
        heading: 'Normal function vs lambda',
        points: ['When defining a full function using def is unnecessary'],
        code: 'add_nums = lambda x, y: x + y',
      },
      {
        heading: 'map() and reduce()',
        viz: 'lambda',
        points: [
          'These are higher-order functions that come from functional programming.',
          'Applies a function to every element in an iterable.',
          'map does element-wise transformation. No aggregation.',
          'For N input elements it will give N output elements',
          'Combines elements one-by-one into a single value.',
          'reduce is used for aggregation, like sum, max, product, etc. it produces single value output.',
        ],
        code: 'from functools import reduce\nnums = [1, 2, 3, 4]\nresult = reduce(lambda x, y: x + y, nums) # 10',
        callout: 'reduce is used for aggregation, like sum, max, product, etc. it produces single value output.',
      },
    ],
    flashcards: [
      { front: 'What is a lambda?', back: 'A lambda function is a small, anonymous function created without using def .' },
      { front: 'lambda syntax?', back: 'lambda arguments: expression' },
      { front: 'What does map() do?', back: 'Applies a function to every element in an iterable.' },
      { front: 'map(): how many outputs for N inputs?', back: 'For N input elements it will give N output elements' },
      { front: 'Where does reduce() come from?', back: 'from functools import reduce' },
      { front: 'How does reduce work internally on [1,2,3,4]?', back: 'result = reduce(lambda x, y: x + y, nums) # 10' },
    ],
    quiz: [
      {
        q: 'list(map(lambda x: x * 2, [1, 2, 3])) returns…',
        options: ['[1, 2, 3]', '[2, 4, 6]', '6', '[1, 4, 9]'],
        answer: 1,
        evidence: 'result = list(map(lambda x: x * 2, nums)) # [2, 4, 6]',
      },
      {
        q: 'reduce(lambda x, y: x + y, [1, 2, 3, 4]) returns…',
        options: ['[1, 3, 6, 10]', '10', '24', '4'],
        answer: 1,
        evidence: 'result = reduce(lambda x, y: x + y, nums) # 10',
      },
      {
        q: 'Which one performs aggregation?',
        options: ['map', 'reduce', 'lambda', 'split'],
        answer: 1,
        evidence: 'reduce is used for aggregation, like sum, max, product, etc.',
      },
    ],
    reels: [
      {
        hook: 'map vs reduce in 10 seconds',
        lines: ['map does element-wise transformation. No aggregation.', 'Combines elements one-by-one into a single value.', '(((1 + 2) + 3) + 4)'],
      },
    ],
  },
  {
    num: 7,
    slug: 'rdd',
    title: 'Introduction to RDD',
    file: '07_Introduction_to_RDD.pdf',
    summary: 'RDD is a fault tolerant distributed collection of data that Spark can process in parallel.',
    minutes: 8,
    sections: [
      {
        heading: 'What is an RDD?',
        points: [
          'The fundamental data abstraction in Spark',
          'An immutable, distributed collection of objects',
          'Spread across multiple nodes in a cluster',
          'RDD is the basic unit which holds the data in Apache Spark.',
        ],
      },
      {
        heading: 'Why RDD was introduced',
        points: ['Allowing in memory processing', 'Supporting reuse of intermediate data', 'Providing fault tolerance without replication'],
      },
      {
        heading: 'Key properties',
        points: [
          'Data is split into partitions',
          'Parallelism = number of partitions',
          'RDDs cannot be changed',
          'Every operation creates a new RDD',
          'RDD operations are not executed immediately',
          'Spark does not replicate RDD data',
          'Instead, it stores how the RDD was created',
          'Spark recomputes it automatically',
        ],
        callout: 'This is called lineage/DAG.',
      },
      {
        heading: 'Transformations vs actions',
        viz: 'lazy-dag',
        points: [
          'There are 2 kind of operations in Apache Spark:',
          'Transformation are lazy but actions are not .',
          'All transformations becomes part of execution plan and executed only when a action is called',
          'Resilient : Resilient to failures if I lose RDD3 then it can be again recreated from RDD2.',
        ],
      },
      {
        heading: 'Why laziness is good',
        points: [
          'if transformations are not lazy then rdd1 will load 1 gb of data in memory',
          'as they are lazy so when you call the action then it will bring only 10 records from storage to memory',
          'spark with apply the filter first and then apply the map transformation',
        ],
      },
      {
        heading: 'RDD demo: top 5 states by sales',
        points: ['top 5 states with highest total sales for delivered orders'],
        code: `rdd_split = rdd_orders.map(lambda x:x.split(","))
rdd_filtered = rdd_split.filter(lambda x : x[5] == "DELIVERED")
rdd_map = rdd_filtered.map(lambda x : (x[6], float(x[3])*float(x[7])) )
rdd_final = rdd_map.reduceByKey(lambda x,y : x+y)
rdd_final.sortBy(lambda x : x[1] , ascending=False).take(5)`,
      },
    ],
    flashcards: [
      { front: 'RDD stands for…', back: 'RDD : Resilient , Distributed , Dataset' },
      { front: 'RDD in simple words?', back: 'RDD is a fault tolerant distributed collection of data that Spark can process in parallel.' },
      { front: 'What determines parallelism?', back: 'Parallelism = number of partitions' },
      { front: 'Why are RDDs immutable?', back: 'RDDs are immutable ..you always create a new RDD , it helps you to get resiliency.' },
      { front: 'How does Spark recover a lost partition?', back: 'Spark recomputes it automatically' },
      { front: 'Which operations are lazy?', back: 'Transformation are lazy but actions are not .' },
      { front: 'What does defaultParallelism equal?', back: 'spark.sparkContext.defaultParallelism # is same as number of cores' },
    ],
    quiz: [
      {
        q: 'How does an RDD achieve fault tolerance?',
        options: ['3x replication', 'It stores how the RDD was created', 'Checkpointing every row', 'Writing to HDFS after each step'],
        answer: 1,
        evidence: 'Instead, it stores how the RDD was created',
      },
      {
        q: 'When do RDD transformations execute?',
        options: ['Immediately', 'only when a action is called', 'When the driver starts', 'Every 10 seconds'],
        answer: 1,
        evidence: 'All transformations becomes part of execution plan and executed only when a action is called',
      },
      {
        q: 'rdd1.take(10) on a lazy 1 GB file brings how much data into memory?',
        options: ['1 GB', 'only 10 records', 'One partition', '128 MB'],
        answer: 1,
        evidence: 'it will bring only 10 records from storage to memory',
      },
    ],
    reels: [
      {
        hook: 'R. D. D.',
        lines: ['Resilient : Resilient to failures', 'An immutable, distributed collection of objects', 'Parallelism = number of partitions'],
      },
      {
        hook: 'Lazy is a feature',
        lines: ['Transformation are lazy but actions are not .', 'as they are lazy so when you call the action then it will bring only 10 records from storage to memory'],
      },
    ],
  },
  {
    num: 8,
    slug: 'spark-internals',
    title: 'Spark Internals & Higher Level APIs',
    file: '08_Spark_Internals.pdf',
    summary: 'In Spark, a higher-level API lets you describe what you want to do with data, not how to execute it.',
    minutes: 14,
    sections: [
      {
        heading: 'RDD vs DataFrame vs Spark SQL',
        points: [
          'Like an RDD but with structure (column names, data types)',
          'Not persistent -- disappears when Spark session ends',
          'Data stored on disk + metadata in metastore',
          'Strongly typed API available only in Scala and Java',
          'Spark cannot optimize well because it knows nothing about structure',
        ],
        callout: 'RDD = raw data DataFrame = structured data with schema Spark SQL = stored data with schema (persistent tables)',
      },
      {
        heading: 'Reading data and enforcing a schema',
        points: ['note -> if you give wrong datatype it wont fail, just have null values'],
        code: `df_filtered = df.filter("status == 'DELIVERED' ")
df2 = df_filtered.groupBy("state").sum("sales")
df2.show()`,
      },
      {
        heading: 'Lazy evaluation and jobs',
        points: [
          'Spark does not execute transformations immediately.',
          'Transformations are lazy and they build the logical plan. (DAG)',
          'Actions trigger actual execution. Every action creates one job.',
        ],
        callout: 'Transformations are lazy, actions are eager. number of jobs = number of actions',
      },
      {
        heading: 'Initial number of partitions',
        viz: 'partitions',
        points: [
          'This decision happens at read time, before any transformation.',
          'Each partition is roughly 128 MB by default',
          'spark.sparkContext.defaultParallelism = number of cores =number of tasks that can run in parallel',
        ],
        callout: 'Number of partitions will be max(number of cores , filesize/128mb)',
      },
      {
        heading: 'Narrow vs wide transformations',
        viz: 'narrow-wide',
        points: [
          'Each output partition is derived from exactly one input partition.',
          'Multiple narrow transformations can be pipelined into a single stage.',
          'Each output partition depends on data from multiple input partitions.',
          'Wide transformations break stages and are the most expensive operations.',
          'after wide transformation Spark creates 200 partitions by default.',
          'Number of tasks in each stage = number of partitions',
        ],
        callout: 'Every wide transformation creates a new stage . number of stages = 1 + number of wide transformations.',
      },
      {
        heading: 'Inside groupBy and join',
        points: [
          'It always triggers a shuffle because rows with the same key must come to the same executor.',
          'Spark aggregates data locally within each partition to reduce shuffle size.',
          'Shuffled data is merged and final results are computed.',
          'GroupBy shuffle one dataset',
          'Join shuffle two datasets',
          'This makes joins more expensive than groupBy in most cases.',
        ],
      },
      {
        heading: 'repartition vs coalesce',
        viz: 'repartition',
        points: [
          'repartition() is used to increase or decrease partitions with a full shuffle.',
          'coalesce() is used to only reduce partitions without a shuffle.',
          'Note : when you see the UI , the data is filtered first and then repartition is done.',
        ],
        table: {
          head: ['repartition', 'coalesce'],
          rows: [
            ['Shuffle happens', 'No shuffle'],
            ['Can increase partitions', 'Only decreases partitions'],
            ['Even distribution', 'Can be skewed'],
            ['Expensive', 'Cheap'],
          ],
        },
        callout: 'repartition reshuffles data, coalesce just merges partitions.',
      },
    ],
    flashcards: [
      { front: 'What is a higher-level API?', back: 'a higher-level API lets you describe what you want to do with data, not how to execute it.' },
      { front: 'Why are higher-level APIs faster?', back: 'Higher-level APIs perform better because Spark has more information' },
      { front: 'How many jobs does Spark run?', back: 'number of jobs = number of actions' },
      { front: 'Formula for initial partitions?', back: 'Number of partitions will be max(number of cores , filesize/128mb)' },
      { front: 'Narrow transformation examples?', back: 'Examples: select , filter , withColumn , map' },
      { front: 'Wide transformation examples?', back: 'Examples: groupBy , join , orderBy , distinct' },
      { front: 'Number of stages?', back: 'number of stages = 1 + number of wide transformations.' },
      { front: 'Default partitions after a shuffle?', back: 'after wide transformation Spark creates 200 partitions by default.' },
      { front: 'What happens between stages?', back: 'after each stage data is written to the disk (shuffle write) and then next stage read that data(shuffle read)' },
      { front: 'When to use coalesce?', back: 'Reducing partitions before write' },
    ],
    quiz: [
      {
        q: 'A job has filter → groupBy → withColumn → join → show. How many stages?',
        options: ['1', '2', '3', '5'],
        answer: 2,
        evidence: 'number of stages = 1 + number of wide transformations.',
      },
      {
        q: 'Which is a narrow transformation?',
        options: ['groupBy', 'join', 'withColumn', 'distinct'],
        answer: 2,
        evidence: 'Examples: select , filter , withColumn , map',
      },
      {
        q: 'Which setting controls partitions after groupBy?',
        options: ['spark.sql.files.maxPartitionBytes', 'spark.sql.shuffle.partitions', 'spark.executor.cores', 'spark.default.parallelism'],
        answer: 1,
        evidence: 'spark.sql.shuffle.partitions (default = 200)',
      },
      {
        q: 'Which one can increase the number of partitions?',
        options: ['coalesce', 'repartition', 'Both', 'Neither'],
        answer: 1,
        evidence: 'repartition() is used to increase or decrease partitions with a full shuffle.',
      },
      {
        q: 'Why is a join usually more expensive than groupBy?',
        options: ['Join shuffle two datasets', 'Joins never use memory', 'groupBy is narrow', 'Joins skip the shuffle'],
        answer: 0,
        evidence: 'This makes joins more expensive than groupBy in most cases.',
      },
    ],
    reels: [
      {
        hook: 'Count the stages',
        lines: ['Every wide transformation creates a new stage .', 'number of stages = 1 + number of wide transformations.', 'number of jobs = number of actions'],
      },
      {
        hook: 'repartition or coalesce?',
        lines: ['repartition() is used to increase or decrease partitions with a full shuffle.', 'coalesce() is used to only reduce partitions without a shuffle.', 'repartition reshuffles data, coalesce just merges partitions.'],
      },
      {
        hook: 'How many partitions?',
        lines: ['Each partition is roughly 128 MB by default', 'Number of partitions will be max(number of cores , filesize/128mb)'],
      },
    ],
  },
  {
    num: 9,
    slug: 'dataframe-transformations',
    title: 'DataFrame API Transformations',
    file: '09_DataFrame_API_Transformations.pdf',
    summary: 'Spark controls how it behaves when it encounters bad or malformed records using mode .',
    minutes: 20,
    sections: [
      {
        heading: 'Read modes for bad records',
        points: [
          'Default mode is PERMISSIVE.',
          'Loads all records and replaces malformed fields with null values.',
          'Drops rows that do not match the schema.',
          'Useful when bad records can be ignored but causes silent data loss.',
          'Stops the job immediately when a bad record is encountered.',
          'Best for production pipelines with strict data quality rules.',
        ],
        code: 'spark.read.option("mode","FAILFAST").csv(path)',
      },
      {
        heading: 'Selecting and shaping columns',
        points: [
          'Used to add a new column or modify an existing column in a DataFrame.',
          'Used to rename an existing column in a DataFrame.',
          'Used to change the data type of a column.',
          'Used to filter rows based on a condition.',
          'They are narrow transformations (lazy).',
        ],
        code: 'df.withColumn("total sales", col("unit_price") * col("quantity")).show()',
      },
      {
        heading: 'when / otherwise',
        points: ['Used to apply conditional logic on columns', 'Equivalent to CASE WHEN in SQL'],
        code: `df.withColumn(
"order_category",
when(col("amount") >=500,"HIGH")
.when(col("amount") >=200,"MEDIUM")
.otherwise("LOW")
)`,
      },
      {
        heading: 'Sorting, dedup and set operations',
        points: [
          'Used to give uniques values of a DataFrame . It is a wide transformation.',
          'Used to remove duplicate rows from a DataFrame.',
          'Used to order rows of a DataFrame based on one or more columns.',
          'Column names are not used for matching, only position.',
          'In dataframe api : union == unionAll',
          'Returns common rows between two DataFrames.',
          'Returns rows present in df1 but not in df2.',
        ],
        code: 'df1.subtract(df2).show() # removes duplicates\ndf1.exceptAll(df2).show() # keeps duplicates',
      },
      {
        heading: 'Aggregations',
        points: [
          'Aggregation is applied on the entire DataFrame, producing one row.',
          'Rows are grouped by key',
          'One output row per group',
          'Equivalent to SQL GROUP BY',
          'Triggers execution immediately',
          'Needs .show() / .collect() to execute',
        ],
      },
      {
        heading: 'Joins',
        points: [
          'Used to combine rows from two DataFrames based on a condition.',
          'Spark removes duplicate join column automatically.',
          'Returns only columns from left',
          'Used for existence check',
          'Returns rows from left with no match',
          'NULL never equals NULL',
        ],
        table: {
          head: ['Join type', 'Description'],
          rows: [
            ['inner', 'Matching rows only'],
            ['left / left_outer', 'All left + matches'],
            ['full / full_outer', 'All rows'],
            ['left_semi', 'Rows from left that have a match'],
            ['left_anti', 'Rows from left with NO match'],
            ['cross', 'Cartesian product'],
          ],
        },
      },
      {
        heading: 'Window functions',
        viz: 'window',
        points: [
          'Window functions perform calculations across a set of related rows without collapsing rows.',
          'groupBy reduces rows',
          'window keeps rows',
          'Window functions are wide transformations',
        ],
        table: {
          head: ['Function', 'Behavior'],
          rows: [
            ['row_number', 'Unique sequential number'],
            ['rank', 'Gaps in ranking'],
            ['dense_rank', 'No gaps'],
          ],
        },
        code: `w = Window.partitionBy("dept_id").orderBy(col("salary").desc())
df.withColumn("rn", row_number().over(w)) \\
.filter(col("rn") <= 3)`,
      },
      {
        heading: 'UDFs',
        points: [
          'UDF (User Defined Function) allows you to define your own custom function and use it in Spark just like a built in function.',
          'UDF behaves like a normal Spark function.',
        ],
        code: 'order_priority_udf = udf(order_priority, StringType())',
      },
    ],
    flashcards: [
      { front: 'Default read mode?', back: 'Default mode is PERMISSIVE.' },
      { front: 'What does DROPMALFORMED do?', back: 'Drops rows that do not match the schema.' },
      { front: 'Which read mode for strict production pipelines?', back: 'Best for production pipelines with strict data quality rules.' },
      { front: 'Default corrupt record column name?', back: '(default value : _corrupt_record)' },
      { front: 'union: matched by name or position?', back: 'Column names are not used for matching, only position.' },
      { front: 'subtract vs exceptAll?', back: 'df1.subtract(df2).show() # removes duplicates' },
      { front: 'df.count() — action or transformation?', back: 'This is an ACTION' },
      { front: 'count() inside select — action or transformation?', back: 'This is a TRANSFORMATION' },
      { front: 'left_anti join returns…', back: 'Rows from left with NO match' },
      { front: 'Window vs groupBy?', back: 'groupBy reduces rows window keeps rows' },
      { front: 'rank vs dense_rank?', back: 'dense_rank No gaps' },
      { front: 'Default window frame with orderBy?', back: 'ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW' },
    ],
    quiz: [
      {
        q: 'Which read mode causes silent data loss?',
        options: ['PERMISSIVE', 'DROPMALFORMED', 'FAILFAST', 'STRICT'],
        answer: 1,
        evidence: 'Useful when bad records can be ignored but causes silent data loss.',
      },
      {
        q: 'Two DataFrames have the same columns in a different order. What should you use?',
        options: ['union', 'unionAll', 'unionByName', 'intersect'],
        answer: 2,
        evidence: 'df1.unionByName(df2).show()',
      },
      {
        q: 'Salaries 10000, 10000, 5000 ranked descending with rank() give…',
        options: ['1, 2, 3', '1, 1, 3', '1, 1, 2', '1, 2, 2'],
        answer: 1,
        evidence: 'rank Gaps in ranking',
      },
      {
        q: 'Which join type is used for an existence check?',
        options: ['cross', 'left_semi', 'full_outer', 'right'],
        answer: 1,
        evidence: 'Used for existence check',
      },
      {
        q: 'Rows with a NULL join key in an inner join…',
        options: ['Match other NULLs', 'Rows with NULL join key do not match', 'Cause an error', 'Are converted to 0'],
        answer: 1,
        evidence: 'Rows with NULL join key do not match',
      },
    ],
    reels: [
      {
        hook: 'Three ways to read bad data',
        lines: ['Loads all records and replaces malformed fields with null values.', 'Drops rows that do not match the schema.', 'Stops the job immediately when a bad record is encountered.'],
      },
      {
        hook: 'groupBy vs window',
        lines: ['groupBy reduces rows', 'window keeps rows', 'Window functions are wide transformations'],
      },
      {
        hook: 'Is count() an action?',
        lines: ['df.count()', 'This is an ACTION', 'df.select(count("*"))', 'This is a TRANSFORMATION'],
      },
    ],
  },
  {
    num: 10,
    slug: 'spark-terminologies',
    title: 'Important Terminologies in Spark',
    file: '10_Important_terminologies_in_Spark.pdf',
    summary: 'So spark executors and driver are JVM processes.',
    minutes: 10,
    sections: [
      {
        heading: 'JVM and Py4J',
        points: [
          'Spark is written in Scala and scala is primarily a JVM-based programming language.',
          'Java code does not run directly on the OS.',
          'It runs inside the JVM.',
          'Py4J facilitates the communication between the Python driver program and the Java Virtual Machine processes in the Spark cluster',
        ],
      },
      {
        heading: 'Driver and executor JVMs',
        points: [
          'In Spark you always have multiple JVMs.',
          'Creates DAG, stages, tasks',
          'Each executor is one JVM process.',
          'Each thread executes one task',
          'Number of concurrent tasks = executor cores',
        ],
      },
      {
        heading: 'Garbage collection',
        points: [
          'Automatically finding memory that is no longer being used by a program and freeing it, so it can be reused.',
          'Most performance impact is from executor GC, not driver.',
          'GC is not triggered by Spark explicitly',
          'It is triggered by memory pressure.',
          'High JVM GC Time in Spark UI',
        ],
      },
      {
        heading: 'Serialization',
        points: [
          'Converting an in-memory object into a stream of bytes so it can be sent or stored.',
          'Converting that byte stream back into an in-memory object.',
          'This happens before reading even a single row.',
          'That step 5 is Task Deserialization Time.',
        ],
      },
      {
        heading: 'Why Python UDFs are slow',
        viz: 'udf',
        points: [
          'Python UDFs are slow because Spark has to serialize data out of the JVM, execute the logic in Python, then deserialize it back into the JVM.',
          'Spark treats the UDF as a black box.',
          'Python execution is slower than JVM execution.',
          'the recommendation is to implement UDF in Java/Scala',
        ],
      },
    ],
    flashcards: [
      { front: 'Why are driver and executors JVM processes?', back: 'Spark is written in Scala and scala is primarily a JVM-based programming language.' },
      { front: 'What does Py4J do?', back: 'Py4J facilitates the communication between the Python driver program and the Java Virtual Machine processes in the Spark cluster' },
      { front: 'Concurrent tasks per executor?', back: 'Number of concurrent tasks = executor cores' },
      { front: 'What triggers GC?', back: 'It is triggered by memory pressure.' },
      { front: 'Define serialization.', back: 'Converting an in-memory object into a stream of bytes so it can be sent or stored.' },
      { front: 'What is Task Deserialization Time?', back: 'That step 5 is Task Deserialization Time.' },
      { front: 'Why are Python UDFs slow?', back: 'Spark treats the UDF as a black box.' },
    ],
    quiz: [
      {
        q: 'Where does most GC performance impact come from?',
        options: ['Driver GC', 'executor GC', 'Python GC', 'OS'],
        answer: 1,
        evidence: 'Most performance impact is from executor GC, not driver.',
      },
      {
        q: 'Which runs entirely inside the JVM?',
        options: ['Python UDF', 'Spark built-in functions', 'Python lambda', 'pandas'],
        answer: 1,
        evidence: 'All logic runs inside the Spark JVM',
      },
      {
        q: 'Inside one executor JVM, each thread executes…',
        options: ['one stage', 'one task', 'one job', 'one partition of every RDD'],
        answer: 1,
        evidence: 'Each thread executes one task',
      },
    ],
    reels: [
      {
        hook: 'The 7-step tax of a Python UDF',
        lines: ['Serialize data from the JVM', 'Send it to a Python process', 'Run your Python function', 'Send it back to the JVM', 'Deserialize it again'],
      },
    ],
  },
]
