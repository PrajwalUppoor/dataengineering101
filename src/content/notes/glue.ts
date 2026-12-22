import type { Module } from '../types'

export const glue: Module = {
  num: 36,
  slug: 'aws-glue',
  title: 'AWS Glue',
  file: 'research/tools/05-aws-glue.md',
  books: ['Noritaka Sekiyama & Albert Quiroga, Serverless ETL and Analytics with AWS Glue, 2nd ed. (Packt, 2026)'],
  summary: 'AWS Glue is serverless ETL on AWS: a Hive-compatible Data Catalog, crawlers, Spark jobs with bookmarks, partition pruning, tuning and cost control.',
  minutes: 14,
  sections: [
    {
      heading: 'What Glue is made of',
      cite: 'GLUE ch2 §Features of AWS Glue, §AWS Glue Data Catalog, §AWS Glue crawlers, §AWS Glue Schema Registry, §AWS Glue ETL jobs, §Triggers, §Zero-ETL Integrations',
      points: ['Zero-ETL integrations: managed replication that removes the need for hand-built ingestion pipelines.'],
      exercise: {
        kind: 'match',
        prompt: 'Match each Glue component to what it does.',
        pairs: [
          { left: 'Data Catalog', right: 'Hive-compatible metadata (databases, tables, partitions, connections).' },
          { left: 'Crawlers', right: 'infer schemas and partitions from S3, JDBC, DynamoDB and DocumentDB, and write them to the catalog.' },
          { left: 'ETL jobs', right: 'Spark, Spark Streaming or Python shell, plus interactive sessions for development.' },
          { left: 'Schema Registry', right: 'for streaming schemas.' },
        ],
      },
    },
    {
      heading: 'GlueContext and DynamicFrame',
      cite: 'GLUE ch2 §DynamicFrame, §GlueParquet',
      points: [
        "A distributed collection of self-describing DynamicRecords. Unlike a Spark DataFrame, it doesn't need a fixed schema up front.",
        'Schema conflicts (the same field as int in one file and string in another) become choice types. You resolve them later with the ResolveChoice transform.',
        "Spark's own schema inference instead makes a separate pass over the data first.",
        'This writer computes the schema while writing, so no separate schema pass is needed.',
        'Convert to and from Spark DataFrames (toDF() / DynamicFrame.fromDF(df, glueContext, "ctx")) to use the full Spark API.',
      ],
    },
    {
      heading: 'Job bookmarks, grouping and bounded execution',
      cite: 'GLUE ch2 §Job bookmarks; ch3 §Job bookmarks',
      viz: 'glue-bookmarks',
      points: [
        'Remember what a job has processed, so the next run reads only new data.',
        "State is keyed by each source's transformation_ctx. Without it, that source isn't bookmarked.",
        'A new version of an already processed object counts as new.',
        'DynamicFrame writes support only append mode, so reprocessing a rewritten object can duplicate data.',
        'Tracks the jobBookmarkKeys columns, combined into a composite key if there are several.',
        'groupFiles/groupSize packs many small files into one task. Glue turns it on automatically above 50,000 input files.',
        'Supported for CSV, JSON, XML, Ion and grokLog. Not for Parquet, ORC or Avro.',
        'Use it with bookmarks, or every run reprocesses the same slice.',
      ],
      pylab: {
        title: 'Deduplicate a reprocessed object',
        task: 'A rewritten S3 object was picked up again by the bookmark, and append-only writes left duplicates. Keep only the latest version of each order (highest version number) and print the orders sorted by id.',
        setup: `rows = [
    {"id": 1, "version": 1, "amount": 10},
    {"id": 2, "version": 1, "amount": 20},
    {"id": 1, "version": 2, "amount": 12},   # the object was rewritten
    {"id": 3, "version": 1, "amount": 7},
]`,
        start: `for r in sorted(rows, key=lambda r: r["id"]):
    print(r["id"], r["amount"])`,
        solution: `latest = {}
for r in rows:
    if r["id"] not in latest or r["version"] > latest[r["id"]]["version"]:
        latest[r["id"]] = r
for r in sorted(latest.values(), key=lambda r: r["id"]):
    print(r["id"], r["amount"])`,
        expect: `1 12
2 20
3 7`,
      },
    },
    {
      heading: 'Data layout and partition pruning',
      cite: 'GLUE ch5 §Selecting the right file format, §Partitioning, §Partition pruning with AWS Glue, §Running queries faster with partition indexes, §What is compaction?',
      viz: 'glue-pruning',
      points: [
        'Use columnar formats (Parquet, ORC).',
        'Partition by the columns you filter on, and compact small files.',
        'push_down_predicate filters on the job side. The job first fetches all partitions from the catalog.',
        'catalogPartitionPredicate filters on the catalog side. It requires partition indexes: the catalog returns only matching partitions, which cuts time and catalog requests on tables with many partitions.',
        'excludeStorageClasses skips Glacier-class objects.',
      ],
    },
    {
      heading: 'Crawlers and metadata hygiene',
      cite: 'GLUE ch7 §Crawler behavior, §Catalog update behavior, §Incremental crawling, §S3 event-based crawling',
      points: [
        'Crawlers group files into tables by schema and file similarity.',
        'Recrawl policy CRAWL_NEW_FOLDERS_ONLY gives incremental crawls.',
        'S3 event-based crawling acts on S3 event notifications (delivered through SNS, SQS or Lambda) instead of listing everything.',
        'Compaction rewrites files with new modification times, so it can make "incremental" crawls revisit data.',
        'Set the schema-change policy to log/ignore instead of updating the table, or rely on catalog table versions to roll back.',
        'ETL jobs can update the catalog directly, for schema and new partitions, without a crawler.',
      ],
    },
    {
      heading: 'Orchestration and compute choices',
      cite: 'GLUE ch10 §Using AWS Glue workflows, §Using AWS Step Functions, §Selecting the right data processing services',
      points: ['Glue workflows chain crawlers, jobs and triggers inside Glue.', 'Step Functions orchestrate across AWS services.'],
      exercise: {
        kind: 'match',
        prompt: 'Pick compute by workload.',
        pairs: [
          { left: 'Lambda', right: 'small, short tasks.' },
          { left: 'Python shell', right: 'light single-node work.' },
          { left: 'Glue Spark', right: 'serverless, distributed.' },
          { left: 'EMR', right: 'control and long-running clusters.' },
        ],
      },
    },
    {
      heading: 'Tuning and troubleshooting',
      cite: 'GLUE ch12 §Optimizing ETL jobs with a straggler task, §Optimizing ETL jobs with too many tasks, §Driver OOM, §Executor OOM, §Amazon S3 503 Slow Down errors',
      points: [
        'One task doing most of the work is slow, and can OOM or run out of disk.',
        'Find it with Glue Observability metrics and the Spark UI.',
        'Huge numbers of input files: metadata is tracked on the driver. Grouping helps.',
        'S3 allows 3,500 PUT/COPY/POST/DELETE and 5,500 GET/HEAD requests per second per prefix.',
        'Spread keys over more prefixes or make fewer, larger requests.',
        'Push filters into the source query rather than reading whole tables.',
      ],
    },
    {
      heading: 'Cost',
      cite: 'GLUE ch18 §Introduction to AWS Glue pricing model, §Tuning compute resources, §Optimizing development and testing workflows',
      viz: 'glue-cost',
      points: [
        'Crawlers, ETL jobs and interactive sessions bill per second, by DPU-hour.',
        'Book example: 10 DPU × 0.5 h × $0.44 = $2.20. Rates change; check the pricing page.',
        'Use Flex for non-urgent jobs. It runs on spare capacity, so start times vary and runs can be interrupted.',
        "Replace the default 48-hour timeout with about 2–3× your p95 runtime. The book's example is a 15-minute job that sometimes takes 30, so set 45–60 minutes.",
        'Set idle timeouts on interactive sessions (%idle_timeout).',
      ],
    },
    {
      heading: 'Development lifecycle',
      cite: 'GLUE ch16 §Introduction to DataOps…, §Defining the data contract, §Implementing infrastructure and logic as code, §Developing locally with Docker, §Validating with unit and snapshot tests, §Deploying with CI/CD automation, §Building a multi-account pipeline',
      points: [
        'Treat jobs as code: a data contract, infrastructure as code (the book uses AWS CDK), and separate dev/prod accounts with cross-account trust.',
        'Run pytest inside it: unit tests for the Spark logic and snapshot tests for the synthesized infrastructure.',
        'Refresh snapshots with pytest --snapshot-update only when the diff shows just the intended change.',
        'A job that succeeds but writes wrong data is the risk the testing layers target.',
      ],
    },
  ],
  flashcards: [
    { front: 'What happens to schema conflicts in a DynamicFrame?', back: 'Schema conflicts (the same field as int in one file and string in another) become choice types.' },
    { front: 'What keys a job bookmark?', back: "State is keyed by each source's transformation_ctx." },
    { front: 'Why can bookmarks produce duplicates?', back: 'DynamicFrame writes support only append mode, so reprocessing a rewritten object can duplicate data.' },
    { front: 'When does Glue turn on file grouping by itself?', back: 'Glue turns it on automatically above 50,000 input files.' },
    { front: 'What does catalogPartitionPredicate need?', back: 'It requires partition indexes' },
    { front: 'What timeout should a Glue job have?', back: 'Replace the default 48-hour timeout with about 2–3× your p95 runtime.' },
    { front: 'What are the S3 request limits per prefix?', back: 'S3 allows 3,500 PUT/COPY/POST/DELETE and 5,500 GET/HEAD requests per second per prefix.' },
  ],
  quiz: [
    {
      q: 'A source in a Glue job has no transformation_ctx. What happens on the next run?',
      options: ['Only new data is read', 'The job fails', "that source isn't bookmarked", 'The catalog is rewritten'],
      answer: 2,
      evidence: "State is keyed by each source's transformation_ctx. Without it, that source isn't bookmarked.",
    },
    {
      q: 'You use bounded execution without bookmarks. What happens?',
      options: ['every run reprocesses the same slice', 'Each run picks a random slice', 'Glue enables bookmarks for you', 'Nothing is processed'],
      answer: 0,
      evidence: 'Use it with bookmarks, or every run reprocesses the same slice.',
    },
    {
      q: 'Which partition filter stops the job fetching every partition from the catalog?',
      options: ['push_down_predicate', 'excludeStorageClasses', 'groupFiles', 'catalogPartitionPredicate filters on the catalog side.'],
      answer: 3,
      evidence: 'catalogPartitionPredicate filters on the catalog side. It requires partition indexes: the catalog returns only matching partitions, which cuts time and catalog requests on tables with many partitions.',
    },
    {
      q: 'Which formats does file grouping NOT support?',
      options: ['CSV and JSON', 'Not for Parquet, ORC or Avro.', 'XML and Ion', 'grokLog'],
      answer: 1,
      evidence: 'Supported for CSV, JSON, XML, Ion and grokLog. Not for Parquet, ORC or Avro.',
    },
  ],
  reels: [
    { hook: 'Bookmarks, carefully', lines: ['Remember what a job has processed, so the next run reads only new data.', 'A new version of an already processed object counts as new.', 'DynamicFrame writes support only append mode, so reprocessing a rewritten object can duplicate data.'] },
    { hook: 'Cheaper Glue', lines: ['Use Flex for non-urgent jobs.', 'Replace the default 48-hour timeout with about 2–3× your p95 runtime.', 'Set idle timeouts on interactive sessions (%idle_timeout).'] },
  ],
}
