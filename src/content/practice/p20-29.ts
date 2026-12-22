import type { More } from '../more'

export const p20_29: Record<number, More> = {
  20: {
    'What spark-submit does': {
      q: [['How many Spark applications does one spark-submit start?', 'Each spark-submit = one Spark application', 'One per stage', 'One per executor']],
    },
    'Resources and configs': {
      c: [['Where do settings passed on spark-submit rank?', 'Anything passed here overrides everything else.']],
      x: { kind: 'match', prompt: 'Read the example resource request.', pairs: [
        { left: 'Number of executors', right: '4 executors' },
        { left: 'Cores', right: 'Each executor has 2 cores' },
        { left: 'Memory', right: 'Each executor has 4 GB memory' },
      ] },
    },
    'Config priority (highest to lowest)': {
      q: [['Which config setting has the lowest priority?', 'Spark internal defaults', '$SPARK_HOME/conf/spark-defaults.conf', 'SparkSession.builder.config() in code', 'Spark internal defaults (lowest priority)']],
    },
  },
  21: {
    'Nested JSON': {
      q: [['What turns a nested list into rows?', 'use exploded to convert list into rows', 'use coalesce to merge the list', 'use repartition on the list']],
    },
    'Schema evolution and mergeSchema': {
      q: [['Which formats store schema in file metadata?', 'Only Parquet , ORC', 'CSV and JSON', 'Plain text only', 'Only Parquet , ORC store schema in file metadata.']],
    },
  },
  22: {
    'Columnar storage': {
      q: [['How does Parquet store data?', 'column by column, not row by row', 'row by row, not column by column', 'as one JSON document per row', 'Parquet stores data column by column, not row by row.']],
    },
    'Metadata and predicate pushdown': {
      q: [['Where does Parquet keep its metadata?', 'inside the file footer', 'in a separate database', 'in the driver memory', 'Parquet stores metadata inside the file footer.']],
    },
    'File structure': {
      q: [['What is a row group?', 'horizontal chunk of rows', 'one column of the file', 'the file footer']],
    },
    'Best practices': {
      q: [['What is the ideal Parquet file size?', '128 MB to 1 GB', '1 MB to 10 MB', '10 GB to 20 GB', 'Ideal parquet file size: 128 MB to 1 GB']],
      x: { kind: 'sort', prompt: 'A problem to avoid, or a remedy?', buckets: ['Avoid', 'Remedy'], items: [
        { text: 'many small parquet files', bucket: 0 },
        { text: 'OPTIMIZE in Delta', bucket: 1 },
        { text: 'repartition before write', bucket: 1 },
      ] },
    },
  },
  23: {
    'Data lakes and their problems': {
      c: [['Why did people call data lakes "data swamps"?', 'Two jobs writing at same time can corrupt data']],
      q: [['Which is a weakness of a plain data lake?', 'No ACID guarantees', 'Storage is expensive', 'It cannot hold raw data']],
      x: { kind: 'sort', prompt: 'A data lake strength or a weakness?', buckets: ['Strength', 'Weakness'], items: [
        { text: 'Cheap storage', bucket: 0 },
        { text: 'stores data in raw format', bucket: 0 },
        { text: 'No ACID guarantees', bucket: 1 },
        { text: 'Update/delete means rewrite entire files', bucket: 1 },
        { text: 'Two jobs writing at same time can corrupt data', bucket: 1 },
      ] },
    },
    'ACID, one letter at a time': {
      q: [['Atomicity means a write operation is…', 'all or nothing', 'split into partial commits', 'visible before it finishes', 'A write operation is all or nothing.']],
    },
    'Working with Delta tables': {
      x: { kind: 'sort', prompt: 'What Delta does, or does not do?', buckets: ['Delta does', 'Delta does not'], items: [
        { text: 'Delta supports row level updates.', bucket: 0 },
        { text: 'Old versions remain for time travel', bucket: 0 },
        { text: 'in place file modification', bucket: 1 },
      ] },
    },
    'Time travel': {
      q: [['Which query reads version 5 of a table?', 'SELECT * FROM orders VERSION AS OF 5', 'SELECT * FROM orders AT VERSION 5', 'SELECT * FROM orders ROLLBACK 5']],
    },
  },
  24: {
    'Why an ApplicationMaster?': {
      q: [['Why does YARN need a per-application manager?', 'YARN is a generic resource manager.', 'YARN only runs Spark.', 'YARN cannot allocate containers.']],
    },
    'The 7-step flow': {
      q: [['Where do tasks send heartbeats during execution?', 'directly to the Application Master', 'to the Resource Manager', 'to the client machine', 'Note: During execution, these tasks send status updates (heartbeats) directly to the Application Master, not the Resource Manager.']],
    },
  },
  25: {
    'On-heap memory': {
      c: [['Who controls on-heap memory?', 'It is fully controlled by the JVM Garbage Collector, which means GC behavior directly impacts Spark performance.']],
      q: [['What is on-heap memory?', 'JVM-managed memory assigned to each Spark executor', 'memory outside the JVM', 'disk space used for spill', 'on-heap memory is the JVM-managed memory assigned to each Spark executor.']],
    },
    'Execution vs storage': {
      x: { kind: 'sort', prompt: 'Execution memory or storage memory?', buckets: ['Execution', 'Storage'], items: [
        { text: 'shuffles, joins, sorts, and aggregations', bucket: 0 },
        { text: 'can evict cached data if needed', bucket: 0 },
        { text: 'caching and persisting RDDs, DataFrames', bucket: 1 },
        { text: 'broadcast variables', bucket: 1 },
      ] },
    },
    'Off-heap and overhead': {
      q: [['How is overhead memory typically calculated?', 'the larger of either 10% of the container memory or 384 MB', 'the smaller of 10% or 384 MB', 'always exactly 384 MB', 'Overhead memory in Spark is typically calculated as the larger of either 10% of the container memory or 384 MB.']],
    },
    'Disk spill': {
      q: [['Where is the easiest place to identify disk spill?', 'through the Spark UI', 'in the source files', 'in spark-defaults.conf', 'The easiest way to identify disk spill is through the Spark UI.']],
    },
  },
  26: {
    'Recursive CTEs': {
      q: [['When does a recursive CTE stop?', 'until an iteration adds no new rows', 'after exactly 100 iterations', 'when the anchor query is empty', 'It repeats until an iteration adds no new rows.']],
    },
    'Pivots and grouping sets': {
      c: [['How do you pivot portably?', 'Pivot portably with SUM(CASE WHEN … THEN … END).']],
      q: [['What computes several subtotal levels in one pass?', 'GROUPING SETS / CUBE / ROLLUP', 'UNION of GROUP BYs', 'A recursive CTE', 'GROUPING SETS / CUBE / ROLLUP compute several subtotal levels in one pass instead of a UNION of GROUP BYs.']],
    },
    'Performance anti-patterns': {
      q: [['Which is listed as a performance anti-pattern?', 'looping single-row statements from application code', 'filtering early', 'using LIMIT and sampling']],
    },
  },
  27: {
    'Four kinds of model': {
      c: [['What is a transformational model?', 'models built with SELECT over data that already exists.']],
      q: [['Which model holds actual tables, types and constraints on a platform?', 'Physical', 'Conceptual', 'Logical', 'actual tables, types and constraints on a specific platform.']],
      x: { kind: 'match', prompt: 'Match each model with what it holds.', pairs: [
        { left: 'Conceptual', right: 'business entities and their relationships' },
        { left: 'Logical', right: 'adds attributes, keys and relationship cardinality.' },
        { left: 'Physical', right: 'actual tables, types and constraints' },
        { left: 'Transformational', right: 'models built with SELECT over data that already exists.' },
      ] },
    },
    'Normalization and its trade-offs': {
      c: [['What is the cost of higher normal forms?', 'Higher normal forms mean less redundancy, but more tables and complexity.']],
      q: [['Which normal form removes transitive dependencies?', '3NF', '1NF', '2NF', 'no transitive dependencies, where a non-key column depends on another non-key column']],
    },
    'Dimensional design in four steps': {
      q: [['Which grain should you prefer?', 'atomic grain', 'the monthly summary grain', 'whatever grain the first report needs', 'Prefer atomic grain, the lowest level captured, because it survives unpredictable questions.']],
    },
    'Additive, semi-additive and non-additive facts': {
      q: [['Account balances are which kind of fact?', 'Semi-additive', 'Additive', 'Non-additive', 'Semi-additive facts, such as balances, sum across everything except time.']],
    },
    'Fact table types': {
      q: [['Which fact table has one row per measurement event?', 'Transaction', 'Periodic snapshot', 'Accumulating snapshot', 'Transaction: one row per measurement event.']],
    },
    'Slowly changing dimensions': {
      q: [['What does a Type 2 change do?', 'add a new row with a new surrogate key', 'overwrite, so no history', 'keep the original value', 'Type 2: add a new row with a new surrogate key.']],
    },
    'Conformed dimensions and the bus matrix': {
      c: [['When do dimensions conform?', 'Dimensions conform when they share column names and domain values.']],
      q: [['In a bus matrix, what are the rows and columns?', 'Rows are business processes, columns are dimensions.', 'Rows are dimensions, columns are facts.', 'Rows are tables, columns are data types.']],
      x: { kind: 'match', prompt: 'Match the term.', pairs: [
        { left: 'Conformed dimensions', right: 'share column names and domain values' },
        { left: 'Shrunken dimension', right: 'conformed subsets, e.g. month instead of day' },
        { left: 'Bus matrix', right: 'Rows are business processes, columns are dimensions.' },
        { left: "Inmon's approach", right: 'a normalized EDW feeding marts' },
      ] },
    },
    'Late-arriving rows, bridges and hierarchies': {
      c: [['A fact arrives before its dimension row. What do you do?', 'create a placeholder row holding the unresolved natural key and "unknown" attributes']],
      q: [['What handles a multivalued dimension?', 'one bridge row per member of a group', 'a Type 1 overwrite', 'a junk dimension', 'Model multivalued dimensions, e.g. several diagnoses per treatment, with one bridge row per member of a group.']],
    },
    'Modern context': {
      c: [['Why does modelling matter more with AI tools?', 'well-modelled, well-described data matters more once AI tools consume it']],
      q: [['Do data lakes and data mesh remove the need for modelling?', "don't remove the need for modelling", 'replace modelling with governance', 'make modelling optional for analytics', "Data lakes and data mesh don't remove the need for modelling."]],
      x: { kind: 'sort', prompt: 'What does a data mesh need?', buckets: ['A mesh needs', 'Also true today'], items: [
        { text: 'business-led domains', bucket: 0 },
        { text: 'governance guidelines', bucket: 0 },
        { text: 'a culture of sharing', bucket: 0 },
        { text: 'well-described data matters more', bucket: 1 },
      ] },
    },
  },
  28: {
    'What dbt does': {
      q: [['Which part of ELT is dbt?', 'the T in ELT', 'the E in ELT', 'the L in ELT', 'dbt is the T in ELT.']],
    },
    Tests: {
      q: [['When does a dbt data test fail?', 'if it returns any rows', 'if it returns no rows', 'if it runs longer than a minute', 'A test fails if it returns any rows.']],
    },
    'Snapshots (SCD Type 2)': {
      q: [['In a snapshot, how is the current version marked?', 'dbt_valid_to null', 'dbt_valid_from null', 'dbt_scd_id zero', 'The current version has dbt_valid_to null.']],
    },
    'Contracts, failures and what build skips': {
      c: [['What happens when an enforced contract does not match?', "dbt errors if the model's output doesn't match."]],
    },
    'Jinja, macros and packages': {
      c: [['What are macros?', 'Macros are reusable SQL functions.']],
      q: [['Which command installs packages?', 'dbt deps', 'dbt seed', 'dbt compile', 'Packages go in packages.yml and install with dbt deps:']],
      x: { kind: 'match', prompt: 'Match the Jinja syntax or object.', pairs: [
        { left: '{{ }}', right: 'Expressions' },
        { left: '{% %}', right: 'statements' },
        { left: 'target', right: 'the environment' },
        { left: 'this', right: 'the current relation' },
      ] },
    },
    'Running dbt in production': {
      q: [['What does the state selector let CI do?', 'CI builds only what changed instead of the whole project', 'CI skips all tests', 'CI runs against production tables only']],
      x: { kind: 'order', prompt: 'Order a path to production.', steps: [
        'Use separate targets and schemas for dev, CI and prod',
        'CI builds only what changed',
        'Deploy continuously, publish docs, and monitor and alert',
      ] },
    },
    'dbt Mesh and the Semantic Layer': {
      c: [['What does the Semantic Layer let you do with metrics?', 'Define metrics once, in dbt, and reuse them across BI tools.']],
      q: [['What is the caution about adopting dbt Mesh?', 'It adds overhead for small teams.', 'It removes the need for contracts.', 'It only works with one project.']],
      x: { kind: 'sort', prompt: 'A dbt Mesh practice, or the Semantic Layer?', buckets: ['dbt Mesh', 'Semantic Layer'], items: [
        { text: 'Split large projects along domain lines.', bucket: 0 },
        { text: 'Expose public, contracted models', bucket: 0 },
        { text: 'ref across projects', bucket: 0 },
        { text: 'Define metrics once', bucket: 1 },
      ] },
    },
  },
  29: {
    Architecture: {
      q: [['Which layer does query parsing and planning?', 'Cloud services', 'Compute', 'Storage', 'metadata, security and access checks, optimization, and query parsing and planning before the warehouse runs anything.']],
    },
    'Objects a data engineer uses': {
      c: [['What are pipes in Snowflake?', 'pipes (Snowpipe)']],
      q: [['Which object is for secure data sharing?', 'Shares', 'Streams', 'Tasks', 'Shares for secure data sharing.']],
      x: { kind: 'sort', prompt: 'A table type, or a pipeline object?', buckets: ['Table type', 'Pipeline object'], items: [
        { text: 'permanent', bucket: 0 }, { text: 'transient', bucket: 0 }, { text: 'temporary', bucket: 0 },
        { text: 'Streams', bucket: 1 }, { text: 'tasks', bucket: 1 }, { text: 'Snowpipe', bucket: 1 },
      ] },
    },
    'Security and governance': {
      c: [['What provides row-level security?', 'Row access policies for row-level security.']],
      q: [['Who should hold ACCOUNTADMIN?', 'a few protected users', 'every data engineer', 'service accounts only', 'Keep ACCOUNTADMIN to a few protected users.']],
      x: { kind: 'match', prompt: 'Match the control.', pairs: [
        { left: 'Column-level security', right: 'Masking policies' },
        { left: 'Row-level security', right: 'Row access policies' },
        { left: 'Roles', right: 'a custom role hierarchy under the system roles' },
        { left: 'Environments', right: 'Separate dev, test, pre-prod and prod databases' },
      ] },
    },
  },
}
