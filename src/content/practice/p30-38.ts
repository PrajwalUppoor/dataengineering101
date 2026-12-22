import type { More } from '../more'

export const p30_38: Record<number, More> = {
  30: {
    'What Cortex is': {
      q: [['Does data leave Snowflake when you use Cortex?', "data doesn't leave Snowflake", 'data is sent to your own API keys', 'data is copied to the model vendor', "Snowflake hosts the models, so there are no external API keys and data doesn't leave Snowflake."]],
    },
    'LLM functions': {
      x: { kind: 'sort', prompt: 'SQL functions or the REST API?', buckets: ['SQL functions', 'REST API'], items: [
        { text: 'batch-processing text in big tables', bucket: 0 },
        { text: 'apply row-wise', bucket: 0 },
        { text: 'interactive, latency-sensitive apps', bucket: 1 },
      ] },
    },
    'Cortex Analyst': {
      x: { kind: 'match', prompt: 'Match the Cortex Analyst idea.', pairs: [
        { left: 'What it is', right: 'Text-to-SQL grounded in a semantic model' },
        { left: 'Semantic model format', right: 'the semantic model as YAML' },
        { left: 'Example rule', right: 'revenue excludes refunds' },
        { left: 'What quality depends on', right: 'well-defined metrics and joins' },
      ] },
    },
    'Fine-tuning, Document AI and assistants': {
      q: [['What does PEFT adjust?', 'only a small subset of parameters', 'every parameter of the large model', 'only the prompt', 'Uses PEFT, which adjusts only a small subset of parameters, to teach a smaller model a task a large model does well.']],
      x: { kind: 'sort', prompt: 'Fine-tuning or Document AI?', buckets: ['Fine-tuning', 'Document AI'], items: [
        { text: 'near large-model quality at small-model cost', bucket: 0 },
        { text: 'adds knowledge or behaviour', bucket: 0 },
        { text: 'Extracts fields from messy documents', bucket: 1 },
        { text: 'zero-shot extraction', bucket: 1 },
      ] },
    },
  },
  31: {
    'Sizing partitions': {
      q: [['100 ms per message and a 100 msg/s peak need how many partitions at least?', 'at least 10 partitions', 'at least 2 partitions', 'at least 100 partitions', "The book's example: 100 ms per message is 10 msg/s per consumer, so a 100 msg/s peak needs at least 10 consumers, and therefore at least 10 partitions."]],
      x: { kind: 'order', prompt: 'Order the sizing calculation.', steps: ['100 ms per message is 10 msg/s per consumer', 'a 100 msg/s peak needs at least 10 consumers', 'therefore at least 10 partitions'] },
    },
    'Producers: acks, retries and idempotence': {
      q: [['What is the default acks since Kafka 3.0?', 'acks=all', 'acks=1', 'acks=0', 'Since Kafka 3.0 the default is acks=all; before that it was acks=1.']],
      x: { kind: 'match', prompt: 'Match each acks setting.', pairs: [
        { left: 'acks=0', right: "don't wait for any reply" },
        { left: 'acks=1', right: 'the leader has written it' },
        { left: 'acks=all', right: 'every in-sync replica has it' },
      ] },
    },
    'Consumer groups and rebalances': {
      c: [['What do consumers in one group do with partitions?', 'Consumers sharing a group.id split the partitions between them.']],
    },
    'Transactions (cited, not tested)': {
      c: [['What does a transaction commit together?', 'Output records and consumer offsets commit together, or not at all.']],
      q: [['Which consumer setting shows only committed transactional data?', 'isolation.level=read_committed', 'acks=all', 'enable.idempotence=true', 'Consumers see only committed transactional data with isolation.level=read_committed.']],
    },
    'Reliability and retention': {
      q: [['RF=3 and min.insync.replicas=2: when are writes refused?', 'when fewer than 2 replicas are in sync', 'when any replica is out of sync', 'only when the leader dies', 'Writes are refused when fewer than 2 replicas are in sync.']],
      x: { kind: 'match', prompt: 'Match the setting with its default.', pairs: [
        { left: 'Committed', right: 'A record is "committed" once every ISR has it.' },
        { left: 'Log compaction keeps', right: 'at least the latest value per key' },
        { left: 'A null value', right: 'deletes its key during compaction' },
      ] },
    },
    'Cluster metadata: ZooKeeper to KRaft': {
      c: [['What replaced ZooKeeper in Kafka?', 'KRaft, a Raft-based controller quorum']],
      q: [['In which version is ZooKeeper support removed?', 'Kafka 4', 'Kafka 2', 'Kafka 1', 'ZooKeeper support is removed in Kafka 4.']],
      x: { kind: 'order', prompt: 'Order the migration to KRaft.', steps: ['Upgrade to the last ZooKeeper-capable version.', 'Migrate to a dedicated KRaft controller cluster.'] },
    },
    'Pipelines and governance': {
      c: [['What does a schema registry do?', 'stores the versions and enforces the chosen level']],
      q: [['Under backward compatibility, what do you upgrade first?', 'consumers', 'producers', 'brokers', 'Backward: new consumers can read old data. Upgrade consumers first.']],
      x: { kind: 'match', prompt: 'Match the piece of the platform.', pairs: [
        { left: 'Kafka Connect', right: 'source and sink connectors with workers' },
        { left: 'CDC', right: 'from database transaction logs' },
        { left: 'Bad sink records', right: 'a dead letter queue topic' },
        { left: 'Quotas', right: 'protect the cluster from overload' },
      ] },
    },
  },
  32: {
    'What Airflow is, and when not to use it': {
      c: [['Does Airflow process heavy data itself?', "Airflow orchestrates. It doesn't process heavy data itself"]],
      q: [['What does Airflow orchestrate?', 'batch pipelines defined as DAGs in Python code', 'per-event stream processing', 'interactive SQL sessions', 'Airflow orchestrates batch pipelines defined as DAGs in Python code.']],
      x: { kind: 'sort', prompt: 'A good fit for Airflow, or a poor one?', buckets: ['Fit', 'Poor fit'], items: [
        { text: 'recurring batch runs', bucket: 0 },
        { text: 'incremental loads and backfills', bucket: 0 },
        { text: 'per-event processing', bucket: 1 },
        { text: 'Teams with little programming experience', bucket: 1 },
      ] },
    },
    'Architecture and executors': {
      c: [['How many slots does default_pool have?', 'All tasks share default_pool, which has 128 slots.']],
      q: [['Which executor runs a pod per task?', 'Kubernetes', 'Local', 'Celery', 'Containerized; a pod per task.']],
    },
    'Asset-aware scheduling': {
      c: [['What is an Asset?', 'a logical reference identified by a URI-like string']],
      q: [['When does a task emit an asset event?', 'When it succeeds', 'When it is scheduled', 'When the file at the URI changes', 'A task lists the asset in outlets. When it succeeds, it emits an asset event.']],
      x: { kind: 'order', prompt: 'Order asset-aware scheduling.', steps: ['A task lists the asset in outlets.', 'it emits an asset event', 'A consumer DAG with schedule=[asset] runs'] },
    },
    'XCom, dynamic task mapping and pools': {
      x: { kind: 'match', prompt: 'Match the feature.', pairs: [
        { left: 'XCom risk', right: "a hidden dependency that the scheduler doesn't see" },
        { left: 'Larger data', right: 'write to storage and pass the path' },
        { left: '.expand()', right: 'one task instance per input item at run time' },
        { left: 'Pool', right: 'a fixed number of slots' },
      ] },
    },
    'Sensors and deferrable operators': {
      q: [['How does a deferrable operator wait?', 'hand the waiting to the triggerer and free the worker slot', 'holds its worker slot the whole time', 'restarts the DAG on a timer', 'Deferrable operators hand the waiting to the triggerer and free the worker slot.']],
    },
    'Production DAGs, testing and deployment': {
      q: [['Why avoid heavy computation at the top level of a DAG file?', 'It runs on every parse and blocks the DAG processor.', 'It only runs once a day.', 'It is not allowed by Python.']],
    },
  },
  33: {
    'What Iceberg is and why it exists': {
      c: [["What was Hive's one flaw, according to Netflix?", 'Hive tracks a table as directories.']],
      q: [['What is Iceberg?', 'an open table format', 'a file format like Parquet', 'a query engine', 'Iceberg is an open table format, created at Netflix in 2017 and donated to Apache in 2018.']],
      x: { kind: 'sort', prompt: 'What Iceberg is, or is not?', buckets: ['Iceberg is', 'Iceberg is not'], items: [
        { text: 'an open table format', bucket: 0 },
        { text: 'a file format', bucket: 1 },
        { text: 'an engine', bucket: 1 },
      ] },
    },
    'Architecture: from catalog to data files': {
      q: [['What must a catalog do atomically?', 'swapping that pointer', 'rewriting every data file', 'compacting the manifests', 'Its one hard requirement is atomically swapping that pointer.']],
    },
    'Write and read lifecycle': {
      c: [['What happens when another writer committed first?', 'the swap fails and the writer retries on the new state']],
    },
    'Copy-on-write vs merge-on-read': {
      c: [['What does merge-on-read write instead of rewriting files?', 'Writes delete files (and, for updates, new data files holding only the new rows). Readers reconcile them.']],
      q: [['Which strategy rewrites every affected file?', 'Copy-on-write', 'Merge-on-read', 'Deletion vectors', 'Rewrites every affected file with the change applied.']],
    },
    'Compaction and snapshot expiry': {
      q: [['What is the default target file size?', '512 MB files', '64 MB files', '5 GB files', 'The default target is 512 MB files with 128 MB Parquet row groups.']],
    },
    Catalogs: {
      c: [['What can a REST catalog server enforce?', 'the server can enforce access control']],
      q: [['Which catalog is not recommended for production on object stores?', 'Hadoop', 'REST', 'Nessie', 'Hadoop: filesystem-based. Not recommended for production on object stores.']],
      x: { kind: 'match', prompt: 'Match the catalog.', pairs: [
        { left: 'Hadoop', right: 'filesystem-based' },
        { left: 'Nessie', right: 'git-like, with catalog-level branches and tags' },
        { left: 'JDBC', right: 'any relational database' },
        { left: 'REST', right: 'an HTTP interface that any service can implement' },
      ] },
    },
    'Branches, tags and write-audit-publish': {
      q: [['What is the difference of a tag from a branch?', 'A tag pins a snapshot', 'A tag has its own line of commits', 'A tag is a copy of the data files', 'A branch has its own line of commits. A tag pins a snapshot, e.g. a quarter-end audit state, with its own retention.']],
    },
    'Migrating to Iceberg': {
      c: [['What does a shadow migration cost and allow?', 'It costs more, but lets you repartition and validate side by side before cutting over.']],
      q: [['Which procedure converts a Hive table in place?', 'migrate', 'snapshot', 'add_files', 'migrate converts the table in place.']],
      x: { kind: 'match', prompt: 'Match the migration procedure.', pairs: [
        { left: 'snapshot', right: 'creates a test Iceberg table' },
        { left: 'migrate', right: 'converts the table in place' },
        { left: 'add_files', right: 'registers existing Parquet files' },
      ] },
    },
  },
  34: {
    "Spark's execution model": {
      q: [['Which call lowers the partition count without a shuffle?', 'coalesce', 'repartition', 'groupBy', 'coalesce lowers the partition count without a shuffle. repartition always shuffles.']],
    },
    'Optimizer and join strategies': {
      c: [['What can AQE do at runtime?', 'coalescing partitions and splitting skewed joins']],
      q: [['What does dynamic partition pruning skip?', 'partitions even inside joins', 'shuffle stages', 'the driver', 'Dynamic partition pruning skips partitions even inside joins.']],
    },
    'New data types and SQL features': {
      c: [['What is VARIANT for?', 'VARIANT stores semi-structured data cheaply.']],
      q: [['Can you define a data source in Python?', 'without JVM libraries', 'only with a JVM library', 'only for streaming sinks', 'You can now define a data source in Python, without JVM libraries.']],
      x: { kind: 'sort', prompt: 'Python data source or JVM source?', buckets: ['Python source', 'JVM source'], items: [
        { text: 'without JVM libraries', bucket: 0 },
        { text: 'perform better', bucket: 1 },
        { text: 'allow more pushdown', bucket: 1 },
      ] },
    },
    'Testing and upgrading': {
      c: [['Which helper compares DataFrames in tests?', 'pyspark.testing.assertDataFrameEqual']],
    },
    'New ways to run Spark': {
      q: [['What does a Spark Connect style thin client send?', 'logical plans to a remote Spark server', 'compiled JVM bytecode', 'the data itself', 'A thin client sends logical plans to a remote Spark server.']],
      x: { kind: 'sort', prompt: 'Thin client, or declarative pipelines?', buckets: ['Thin client', 'Declarative pipelines'], items: [
        { text: 'sends logical plans', bucket: 0 },
        { text: "can't crash the shared driver", bucket: 0 },
        { text: 'functions returning DataFrames', bucket: 1 },
        { text: 'Spark works out the dependencies.', bucket: 1 },
      ] },
    },
  },
  35: {
    'Platform basics': {
      c: [['What are the two planes of Databricks?', 'the control plane, managed by Databricks and hosting platform services, and the data plane']],
      q: [['Where does the data plane run?', 'inside your cloud provider environment', 'inside the Databricks control plane', 'on the user\'s laptop', 'Two parts: the control plane, managed by Databricks and hosting platform services, and the data plane, inside your cloud provider environment.']],
    },
    'Delta Lake: the transaction log is the table': {
      q: [['How does a reader find the current file set?', 'Readers consult the log', 'By listing the whole folder', 'By reading the newest file', 'Readers consult the log to find the current file set.']],
    },
    'DML, schema enforcement and evolution': {
      c: [['What does RESTORE do?', 'returns the table to an earlier version, as a new commit']],
      q: [['How is schema evolution turned on?', 'must be requested explicitly', 'happens automatically on every write', 'is not possible', 'Schema evolution (merge schema) must be requested explicitly.']],
    },
    'OPTIMIZE, liquid clustering and VACUUM': {
      x: { kind: 'match', prompt: 'Match the maintenance feature.', pairs: [
        { left: 'OPTIMIZE', right: 'Frequent small appends create many files.' },
        { left: 'Z-order', right: 'co-locates related values to help data skipping' },
        { left: 'VACUUM', right: 'Deletes files no longer referenced' },
        { left: 'Deletion vectors', right: 'rows are marked deleted rather than rewritten' },
      ] },
    },
    'COPY INTO vs Auto Loader': {
      c: [['How does Auto Loader get exactly-once processing and resume?', 'Uses checkpoints for exactly-once file processing and resume after failure.']],
    },
    'Delta Live Tables': {
      q: [['Which clause handles out-of-order CDC events?', 'SEQUENCE BY', 'KEYS', 'APPLY AS DELETE WHEN', 'handles out-of-order events']],
    },
    'Unity Catalog': {
      q: [['What is the Unity Catalog namespace?', 'catalog.schema.object', 'workspace.table', 'database.table only', 'Securables use a three-level namespace: catalog.schema.object, for tables, views, volumes, functions and models.']],
      x: { kind: 'match', prompt: 'Match the Unity Catalog piece.', pairs: [
        { left: 'Metastore', right: 'One metastore per region' },
        { left: 'Storage credential', right: 'wrap the cloud identity' },
        { left: 'External location', right: 'map a credential to a storage URI' },
        { left: 'Fine-grained control', right: 'Row filters, column masks' },
      ] },
    },
  },
  36: {
    'What Glue is made of': {
      c: [['What are zero-ETL integrations?', 'managed replication that removes the need for hand-built ingestion pipelines']],
      q: [['What do zero-ETL integrations remove the need for?', 'hand-built ingestion pipelines', 'a data catalog', 'IAM roles', 'Zero-ETL integrations: managed replication that removes the need for hand-built ingestion pipelines.']],
    },
    'GlueContext and DynamicFrame': {
      q: [['What does a schema conflict become in a DynamicFrame?', 'choice types', 'a job failure', 'a null column', 'Schema conflicts (the same field as int in one file and string in another) become choice types.']],
      x: { kind: 'sort', prompt: 'DynamicFrame or Spark DataFrame?', buckets: ['DynamicFrame', 'Spark DataFrame'], items: [
        { text: 'self-describing DynamicRecords', bucket: 0 },
        { text: 'ResolveChoice', bucket: 0 },
        { text: 'a separate pass over the data first', bucket: 1 },
        { text: 'the full Spark API', bucket: 1 },
      ] },
    },
    'Crawlers and metadata hygiene': {
      c: [['Which recrawl policy gives incremental crawls?', 'CRAWL_NEW_FOLDERS_ONLY']],
      q: [['Can a job update the catalog without a crawler?', 'ETL jobs can update the catalog directly', 'Only a crawler may write the catalog', 'Only by hand in the console', 'ETL jobs can update the catalog directly, for schema and new partitions, without a crawler.']],
      x: { kind: 'match', prompt: 'Match the crawling idea.', pairs: [
        { left: 'Grouping', right: 'by schema and file similarity' },
        { left: 'Incremental', right: 'CRAWL_NEW_FOLDERS_ONLY' },
        { left: 'Event-based', right: 'acts on S3 event notifications' },
        { left: 'Compaction side effect', right: 'rewrites files with new modification times' },
      ] },
    },
    'Orchestration and compute choices': {
      c: [['What orchestrates across AWS services?', 'Step Functions orchestrate across AWS services.']],
      q: [['What do Glue workflows chain?', 'crawlers, jobs and triggers inside Glue', 'services across all of AWS', 'only Lambda functions', 'Glue workflows chain crawlers, jobs and triggers inside Glue.']],
    },
    'Tuning and troubleshooting': {
      q: [['What helps when there are huge numbers of input files?', 'Grouping helps.', 'Adding more crawlers.', 'Disabling job bookmarks.']],
      x: { kind: 'match', prompt: 'Match the symptom or limit with the remedy.', pairs: [
        { left: 'Skewed task', right: 'Glue Observability metrics and the Spark UI' },
        { left: 'Many input files', right: 'metadata is tracked on the driver' },
        { left: 'S3 request limits', right: 'Spread keys over more prefixes' },
        { left: 'Reading too much', right: 'Push filters into the source query' },
      ] },
    },
    Cost: {
      q: [['What should replace the default 48-hour timeout?', 'about 2–3× your p95 runtime', 'no timeout at all', 'exactly the average runtime', 'Replace the default 48-hour timeout with about 2–3× your p95 runtime.']],
    },
    'Development lifecycle': {
      c: [['Which risk do the testing layers target?', 'A job that succeeds but writes wrong data']],
      q: [['When should you refresh snapshot tests?', 'only when the diff shows just the intended change', 'on every commit', 'whenever a test fails', 'Refresh snapshots with pytest --snapshot-update only when the diff shows just the intended change.']],
      x: { kind: 'sort', prompt: 'Treating jobs as code: structure or testing?', buckets: ['Structure', 'Testing'], items: [
        { text: 'infrastructure as code', bucket: 0 },
        { text: 'separate dev/prod accounts', bucket: 0 },
        { text: 'unit tests for the Spark logic', bucket: 1 },
        { text: 'snapshot tests', bucket: 1 },
      ] },
    },
  },
  37: {
    'Building blocks': {
      c: [['What provides the compute in ADF?', 'Integration runtimes (IRs) provide the compute.']],
      q: [['What do datasets point at to reach connections?', 'linked services', 'triggers', 'pipelines', 'Datasets describe data, and they point at linked services, which hold connections.']],
      x: { kind: 'match', prompt: 'Match the ADF building block.', pairs: [
        { left: 'Pipeline', right: 'Pipelines contain activities.' },
        { left: 'Linked service', right: 'which hold connections' },
        { left: 'Integration runtime', right: 'provide the compute' },
        { left: 'Trigger', right: 'start pipeline runs' },
      ] },
    },
    'Expressions, variables and parameters': {
      x: { kind: 'match', prompt: 'Match the parameter scope with its syntax.', pairs: [
        { left: 'Pipeline', right: 'pipeline().parameters.X' },
        { left: 'Dataset', right: 'dataset().X' },
        { left: 'Linked service', right: 'linkedService().X' },
        { left: 'Global', right: 'pipeline().globalParameters.X' },
      ] },
    },
    "Control flow and a pipeline's outcome": {
      q: [['Which activities decide the outcome of a pipeline?', 'the leaf activities', 'the first activity', 'every activity equally', 'Look at the leaf activities, those with no successors.']],
    },
    'ForEach and parallel safety': {
      q: [['How does ForEach run in debug mode?', 'sequentially in debug mode', 'in parallel only in debug mode', 'it is skipped in debug mode', 'ForEach runs iterations in parallel by default, but sequentially in debug mode, so race conditions can stay hidden during development.']],
    },
    'Integration runtimes': {
      c: [['Which IR reaches private or on-prem sources?', 'Self-hosted IR: installed on your own servers to reach private or on-prem sources.']],
      x: { kind: 'match', prompt: 'Match the integration runtime.', pairs: [
        { left: 'Azure IR', right: 'serverless. Runs Copy and Data flow' },
        { left: 'Self-hosted IR', right: 'installed on your own servers' },
        { left: 'Azure-SSIS IR', right: 'runs SSIS packages' },
        { left: 'Managed private endpoint', right: 'reach storage that has public access turned off' },
      ] },
    },
    'Git, publishing and CI/CD': {
      q: [['What does publishing produce?', 'an ARM template', 'a Docker image', 'a Python package', 'Publishing produces an ARM template.']],
    },
    'Monitoring and best practices': {
      c: [['What does the CDC resource sync?', 'The CDC resource continuously syncs only changed data.']],
      q: [['Where are logs queried with KQL?', 'a Log Analytics workspace', 'Event Hubs', 'a storage account', 'Diagnostic settings send logs and metrics to a Log Analytics workspace (queried with KQL), to storage, or to Event Hubs.']],
      x: { kind: 'sort', prompt: 'Monitoring, or pipeline design?', buckets: ['Monitoring', 'Design'], items: [
        { text: 'Pipeline annotations', bucket: 0 },
        { text: 'Diagnostic settings', bucket: 0 },
        { text: 'a control table lists sources and targets', bucket: 1 },
        { text: 'one parameterized pipeline loops over it', bucket: 1 },
      ] },
    },
  },
  38: {
    'Variables, secrets and service connections': {
      q: [['How do pipelines authenticate to Azure?', 'through a service connection', 'with a password in the YAML', 'with the developer\'s own login', 'Pipelines authenticate to Azure through a service connection, backed by an app registration / service principal.']],
      x: { kind: 'match', prompt: 'Match the item with its rule.', pairs: [
        { left: 'Shared values', right: 'change them in one place' },
        { left: 'Secrets', right: 'Mark secrets as secret.' },
        { left: 'Certificates and keys', right: 'Store secure files' },
        { left: 'Access', right: 'Grant access to selected pipelines only' },
      ] },
    },
    'IaC and quality gates': {
      c: [['Where does static analysis such as SonarQube come in?', 'Add static analysis, e.g. SonarQube via an extension and service connection.']],
      q: [['Which IaC tool comes as a Marketplace extension?', 'Terraform', 'ARM templates', 'CloudFormation', 'Validate and deploy ARM templates (Azure), CloudFormation (AWS) or Terraform (Marketplace extension).']],
      x: { kind: 'sort', prompt: 'Infrastructure deployment, or quality gate?', buckets: ['IaC', 'Quality gate'], items: [
        { text: 'ARM templates', bucket: 0 },
        { text: 'CloudFormation', bucket: 0 },
        { text: 'Run automated tests in the build.', bucket: 1 },
        { text: 'static analysis', bucket: 1 },
      ] },
    },
    'Azure Data Factory CI/CD': {
      c: [['What can updating an active trigger do?', 'Updating an active trigger can fail the deployment.']],
      q: [['What can break an ADF deployment?', 'Updating an active trigger', 'Publishing to a collaboration branch', 'Using parameters', 'Updating an active trigger can fail the deployment.']],
    },
  },
}
