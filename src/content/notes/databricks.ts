import type { Module } from '../types'

export const databricks: Module = {
  num: 35,
  slug: 'databricks',
  title: 'Databricks',
  file: 'research/tools/09-databricks.md',
  books: ["Derar Alhussein, Databricks Certified Data Engineer Associate Study Guide (O'Reilly, 2025)", "Denny Lee, Tristen Wentling et al., Delta Lake: The Definitive Guide (O'Reilly, 2024)", "Kiran Sreekumar & Karthik Subbarao, Data Governance with Unity Catalog on Databricks (O'Reilly, 2025)"],
  summary: "Databricks is a lakehouse platform: Delta Lake's transaction log, incremental ingestion, Delta Live Tables pipelines and Unity Catalog governance.",
  minutes: 15,
  sections: [
    {
      heading: 'Platform basics',
      cite: 'DBXSG ch1 §High-Level Architecture of the Databricks Lakehouse, §All-Purpose Clusters, §Job Clusters, §Databricks Pools',
      points: ['Two parts: the control plane, managed by Databricks and hosting platform services, and the data plane, inside your cloud provider environment.'],
      exercise: {
        kind: 'match',
        prompt: 'Match each cluster option to its use.',
        pairs: [
          { left: 'All-purpose cluster', right: 'interactive notebooks and exploration, created by hand, shareable.' },
          { left: 'Job cluster', right: 'Created for a job run and terminated when it ends. The right choice for scheduled production pipelines.' },
          { left: 'Pool', right: 'keep idle instances ready, so clusters start faster.' },
        ],
      },
    },
    {
      heading: 'Delta Lake: the transaction log is the table',
      cite: 'DBXSG ch2 §Delta Lake Transaction Log, §Concurrent writes and reads scenario, §Failed writes scenario; DELTA ch1',
      viz: 'dbx-delta-log',
      points: [
        'A Delta table = Parquet data files + _delta_log/, an ordered JSON log with one commit per transaction.',
        'The log records the operation and which files were added or removed. Readers consult the log to find the current file set.',
        "A reader never sees a half-written file: the file isn't in the log until the commit lands.",
        'A failed write leaves files that no committed version references.',
      ],
    },
    {
      heading: 'DML, schema enforcement and evolution',
      cite: 'DELTA ch3, ch5 §Schema Enforcement and Evolution; DBXSG ch2 §Rolling Back to Previous Versions',
      points: [
        'MERGE upserts in one transaction. DELETE and UPDATE are logged operations.',
        "Schema enforcement rejects writes whose columns don't match the table.",
        'Schema evolution (merge schema) must be requested explicitly.',
        'RESTORE returns the table to an earlier version, as a new commit.',
      ],
      lab: {
        title: 'Upsert with MERGE',
        task: 'DuckDB stands in for Delta here. The starting code inserts every source row, so id 3 ends up twice. Write one MERGE that updates matching ids and inserts the new ones.',
        setup: `CREATE TABLE target AS SELECT * FROM (VALUES (1, 'a'), (3, 'c')) t(id, name);
CREATE TABLE source AS SELECT * FROM (VALUES (3, 'C'), (5, 'e')) t(id, name);`,
        start: `INSERT INTO target SELECT * FROM source;

SELECT id, name FROM target ORDER BY id, name;`,
        solution: `MERGE INTO target t USING source s ON t.id = s.id
WHEN MATCHED THEN UPDATE SET name = s.name
WHEN NOT MATCHED THEN INSERT VALUES (s.id, s.name);

SELECT id, name FROM target ORDER BY id, name;`,
        expect: [
          [1, 'a'],
          [3, 'C'],
          [5, 'e'],
        ],
      },
    },
    {
      heading: 'OPTIMIZE, liquid clustering and VACUUM',
      cite: 'DELTA ch5 §Using OPTIMIZE to Fix the Small File Problem, §Z-Order Optimize, §Vacuum',
      points: [
        'Frequent small appends create many files. OPTIMIZE compacts them.',
        'Z-order co-locates related values to help data skipping.',
        'Replaces Hive-style partitioning with better space-filling curves.',
        "Must be declared at table creation and can't be combined with partitioning.",
        'Deletes files no longer referenced and older than the retention threshold: 7 days by default. Files you vacuum can no longer be used for time travel.',
        'Deletion vectors give merge-on-read deletes and updates: rows are marked deleted rather than rewritten.',
      ],
      table: {
        head: ['Table property', 'Default'],
        rows: [
          ['delta.logRetentionDuration', '30 days of history.'],
          ['delta.deletedFileRetentionDuration', '1 week.'],
        ],
      },
    },
    {
      heading: 'COPY INTO vs Auto Loader',
      cite: 'DBXSG ch5 §COPY INTO Command, §Auto Loader, §Schema management, Table 5-3',
      points: [
        'A SQL command. Idempotent and incremental: files already loaded are skipped.',
        'Uses checkpoints for exactly-once file processing and resume after failure.',
        'Databricks recommends Auto Loader for cloud object storage.',
        'JSON and CSV columns are inferred as strings unless type inference is enabled.',
        'Checkpoints plus replayable sources plus idempotent sinks give exactly-once.',
        'Streaming sources must be append-only.',
      ],
      code: `spark.readStream.format("cloudFiles")
     .option("cloudFiles.format", "json")
     .option("cloudFiles.schemaLocation", "/chk/orders/schema")
     .load("/landing/orders/")
     .writeStream.option("checkpointLocation", "/chk/orders")
     .table("bronze.orders")`,
      exercise: {
        kind: 'sort',
        prompt: 'COPY INTO or Auto Loader?',
        buckets: ['COPY INTO', 'Auto Loader'],
        items: [
          { text: 'A SQL command.', bucket: 0 },
          { text: 'Suits thousands of files.', bucket: 0 },
          { text: 'Built on Structured Streaming.', bucket: 1 },
          { text: 'Scales to millions of files', bucket: 1 },
        ],
      },
    },
    {
      heading: 'Delta Live Tables',
      cite: 'DBXSG ch6 §DLT object types, §DLT Expectations, §Production mode, §Development mode, §APPLY CHANGES INTO command, §Disadvantages of APPLY CHANGES INTO',
      viz: 'dbx-expectations',
      points: [
        'Streaming tables process only new data from an append-only or streaming source.',
        'Development reuses the job cluster (it runs for 2 h by default; set pipelines.clusterShutdown.delay) and disables retries.',
        'Production creates a new cluster per run, restarts it on recoverable errors, and retries.',
        'Applies a CDC feed with KEYS, SEQUENCE BY (handles out-of-order events) and APPLY AS DELETE WHEN.',
        "Downside: the target is no longer append-only, so it can't be a streaming source further downstream.",
      ],
    },
    {
      heading: 'Unity Catalog',
      cite: 'UC ch2 §Unity Catalog Architecture, §The metastore regional construct, §Decoupled Storage Credentials, §External Location for Cloud Object Storage',
      points: [
        'One metastore per region, attached to workspaces. Governance is centralized across workspaces, not per cluster as with the Hive metastore.',
        'Securables use a three-level namespace: catalog.schema.object, for tables, views, volumes, functions and models.',
        'Storage credentials wrap the cloud identity: an IAM role, an Azure managed identity / service principal, or a GCP service account.',
        'External locations map a credential to a storage URI.',
        "Both sit under the metastore and are granted like other securables. Users don't handle cloud keys.",
        'Row filters, column masks, and ABAC with governed tags and policies.',
      ],
    },
  ],
  flashcards: [
    { front: 'What is a Delta table, physically?', back: 'A Delta table = Parquet data files + _delta_log/, an ordered JSON log with one commit per transaction.' },
    { front: 'Why can a reader never see a half-written file?', back: "the file isn't in the log until the commit lands." },
    { front: 'What does VACUUM cost you?', back: 'Files you vacuum can no longer be used for time travel.' },
    { front: 'Which cluster type for scheduled production jobs?', back: 'Job clusters: ephemeral.' },
    { front: 'What does a DLT expectation with DROP ROW do?', back: 'DROP ROW: discard bad rows.' },
    { front: 'Why avoid APPLY CHANGES INTO before a streaming step?', back: "the target is no longer append-only, so it can't be a streaming source further downstream." },
    { front: 'What is the Unity Catalog namespace?', back: 'Securables use a three-level namespace: catalog.schema.object' },
  ],
  quiz: [
    {
      q: 'How long does VACUUM keep unreferenced files by default?',
      options: ['1 day', '30 days', 'older than the retention threshold: 7 days by default', 'Forever'],
      answer: 2,
      evidence: 'Deletes files no longer referenced and older than the retention threshold: 7 days by default.',
    },
    {
      q: 'A new column appears in a batch you append to a Delta table. What happens without any option?',
      options: ["Schema enforcement rejects writes whose columns don't match the table.", 'The column is added', 'The column is dropped silently', 'The table is recreated'],
      answer: 0,
      evidence: "Schema enforcement rejects writes whose columns don't match the table.",
    },
    {
      q: 'Which DLT expectation clause stops the pipeline?',
      options: ['No clause', 'DROP ROW', 'APPLY AS DELETE WHEN', 'FAIL UPDATE: stop the pipeline.'],
      answer: 3,
      evidence: 'FAIL UPDATE: stop the pipeline.',
    },
    {
      q: 'What does Databricks recommend for ingesting from cloud object storage?',
      options: ['COPY INTO', 'Databricks recommends Auto Loader for cloud object storage.', 'A JDBC read', 'Manual uploads'],
      answer: 1,
      evidence: 'Databricks recommends Auto Loader for cloud object storage.',
    },
  ],
  reels: [
    { hook: 'The log is the table', lines: ['A Delta table = Parquet data files + _delta_log/', 'The log records the operation and which files were added or removed.', "A reader never sees a half-written file: the file isn't in the log until the commit lands."] },
    { hook: 'Bad rows, three ways', lines: ['No clause (the default): keep the row and record the violation in metrics.', 'DROP ROW: discard bad rows.', 'FAIL UPDATE: stop the pipeline.'] },
  ],
}
