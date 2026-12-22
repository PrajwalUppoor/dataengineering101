import type { Module } from '../types'

export const snowflake: Module = {
  num: 29,
  slug: 'snowflake',
  title: 'Snowflake',
  file: 'research/tools/13-snowflake.md',
  books: ["Muhammad Fasih Ullah, Advanced Snowflake (O'Reilly, 2025)", 'Keith Belanger & Hamid Mahmood Qureshi, Snowflake Cookbook, 2nd ed. (Packt, 2026)', 'Maja Ferle, Snowflake Data Engineering (Manning, 2024)'],
  summary: 'Snowflake separates storage from compute. Covered here: objects, streams and tasks, Time Travel, performance tuning and security.',
  minutes: 15,
  sections: [
    {
      heading: 'Architecture',
      cite: 'ADVSF ch2 §Storage Layer, §Compute Layer, §Cloud Services Layer, §Cloud-Agnostic Layer, §Compression and Micro-Partitions',
      viz: 'sf-pruning',
      points: [
        'Cloud services keep per-micro-partition metadata (min, max, count, distinct values) and use it to skip partitions at planning time.',
        'Standard, and Snowpark-optimized for memory-heavy Snowpark and ML work.',
      ],
      table: {
        head: ['Layer', 'What it does'],
        rows: [
          ['Storage', 'hybrid columnar storage in micro-partitions, each 50–500 MB of uncompressed data, managed automatically.'],
          ['Compute', 'virtual warehouses, separate from storage so workloads are isolated. Each scales independently.'],
          ['Cloud services', 'metadata, security and access checks, optimization, and query parsing and planning before the warehouse runs anything.'],
          ['Cloud-agnostic', 'runs on AWS, GCP or Azure.'],
        ],
      },
    },
    {
      heading: 'Objects a data engineer uses',
      cite: 'ADVSF ch2 §Snowflake Objects … §Application',
      points: [
        'permanent, transient and temporary',
        'Views, secure views and materialized views.',
        'UDFs (scalar, aggregate, external) and stored procedures.',
        'Shares for secure data sharing.',
        'Streams, tasks, stages (internal user, table and named stages; external stages) and pipes (Snowpipe).',
        'Defined by a query. Snowflake refreshes them on a schedule or when downstream needs require it, incrementally or fully, using change data from the sources.',
        'Pipelines become declarative SQL.',
      ],
    },
    {
      heading: 'Streams and tasks',
      cite: 'SFCB ch4 §Exploring the concept of streams…, §Combining the concepts of streams and tasks…, §Creating and scheduling a task, §Connecting pipelines through a task tree, §Querying and viewing task history; ADVSF ch2 §Streams, §Tasks',
      viz: 'sf-stream',
      points: [
        'A stream records changes to a table, not a copy of the data.',
        'DEFAULT mode tracks inserts, updates and deletes. APPEND_ONLY = TRUE tracks inserts only.',
        'An update shows up as a DELETE plus an INSERT, so consumers that handle deletes need extra logic.',
        'Once a DML statement consumes the stream, those changes are gone from it. The next read sees only newer changes.',
        'Chain them into a task tree: a root task has the schedule, and child tasks run AFTER their parent.',
        'Tasks are created suspended. You must ALTER TASK … RESUME, children included.',
        'Stream + task = scheduled processing of only changed data.',
      ],
      code: `CREATE STREAM customer_changes ON TABLE customer_staging APPEND_ONLY = TRUE;
CREATE TASK process_new_customers WAREHOUSE = COMPUTE_WH SCHEDULE = '10 MINUTE'
AS INSERT INTO customer SELECT id, name, state, country FROM customer_changes
   WHERE metadata$action = 'INSERT';
ALTER TASK process_new_customers RESUME;          -- tasks start suspended`,
      lab: {
        title: 'Apply a stream that contains an update',
        task: 'DuckDB stands in for Snowflake here: the table changes holds what a DEFAULT stream returned, with an action column like METADATA$ACTION. Customer 1 was renamed, which arrives as a DELETE plus an INSERT. The starting code only inserts, so customer 1 ends up twice. Apply the deletes too, then return the customer table.',
        setup: `CREATE TABLE customer AS SELECT * FROM (VALUES (1, 'Jane Doe'), (2, 'Alpha')) t(id, name);
CREATE TABLE changes AS SELECT * FROM (VALUES
  ('DELETE', 1, 'Jane Doe'), ('INSERT', 1, 'John Smith'), ('INSERT', 3, 'Beta')) t(action, id, name);`,
        start: `INSERT INTO customer SELECT id, name FROM changes WHERE action = 'INSERT';

SELECT id, name FROM customer ORDER BY id, name;`,
        solution: `DELETE FROM customer
WHERE (id, name) IN (SELECT id, name FROM changes WHERE action = 'DELETE');
INSERT INTO customer SELECT id, name FROM changes WHERE action = 'INSERT';

SELECT id, name FROM customer ORDER BY id, name;`,
        expect: [
          [1, 'John Smith'],
          [2, 'Alpha'],
          [3, 'Beta'],
        ],
      },
    },
    {
      heading: 'Time Travel, Fail-safe and cloning',
      cite: 'ADVSF ch2 §Time Travel, §Zero-Copy Clone; SFCB ch8; SFCB ch6 §Identifying and reducing unnecessary Fail-safe and Time Travel storage usage',
      viz: 'sf-timetravel',
      points: [
        'Query or restore data as it was: AT (TIMESTAMP => …) and related syntax.',
        'Restore dropped tables, schemas and databases with UNDROP.',
        'Default retention is 1 day, up to 90 days on Enterprise Edition, set per database, schema or table. Longer retention costs storage.',
        "After Time Travel expires, data enters Fail-safe for 7 days: Snowflake-managed disaster recovery that you can't query yourself.",
        'This applies even when Time Travel retention is 0.',
        'For staging or scratch data, use transient or temporary tables to avoid Fail-safe storage.',
        'The clone points at the same storage. You pay only for data that later changes.',
      ],
      callout: 'The Cookbook is inconsistent on transient tables: one passage says Time Travel and Fail-safe are both disabled, another says transient tables support Time Travel but have no Fail-safe. Both agree there\'s no Fail-safe.',
    },
    {
      heading: 'Performance and cost',
      cite: 'SFCB ch6 §Identifying query plans and bottlenecks, §Reviewing query plans to modify table clustering, §Optimizing virtual warehouse scale',
      viz: 'sf-warehouse',
      points: [
        'Use the query profile. "Partitions scanned ≈ partitions total" means no pruning.',
        'Consider a clustering key on the filter column, e.g. TXN_DATE.',
        "Queued queries mean you've hit concurrency limits. Scale out with a multi-cluster warehouse (MIN_CLUSTER_COUNT/MAX_CLUSTER_COUNT, SCALING_POLICY = STANDARD).",
        'Bytes spilled to local, or worse remote, storage means not enough memory. Scale up to a larger size.',
        'Per-second, with a 60 s minimum; credits double per size step.',
      ],
      code: 'ALTER WAREHOUSE wh_scale_test SET MIN_CLUSTER_COUNT = 1 MAX_CLUSTER_COUNT = 3 SCALING_POLICY = STANDARD;',
      exercise: {
        kind: 'sort',
        prompt: 'Scale up or scale out?',
        buckets: ['Scale out (multi-cluster)', 'Scale up (bigger size)'],
        items: [
          { text: "Queued queries mean you've hit concurrency limits.", bucket: 0 },
          { text: 'Bytes spilled to local, or worse remote, storage means not enough memory.', bucket: 1 },
        ],
      },
    },
    {
      heading: 'Security and governance',
      cite: 'SFCB ch5 §Setting up custom roles…, §Safeguarding the ACCOUNTADMIN role…, §Implementing column-level security with masking policies, §Implementing row-level security with row access policies',
      points: [
        'Build a custom role hierarchy under the system roles.',
        'Give users sensible default roles.',
        'Separate user management from security administration.',
        'Keep ACCOUNTADMIN to a few protected users.',
        'Masking policies for column-level security.',
        'Row access policies for row-level security.',
        'Separate dev, test, pre-prod and prod databases, each with its own roles.',
      ],
    },
  ],
  flashcards: [
    { front: 'How does Snowflake skip micro-partitions?', back: 'Cloud services keep per-micro-partition metadata (min, max, count, distinct values) and use it to skip partitions at planning time.' },
    { front: 'How does an update appear in a stream?', back: 'An update shows up as a DELETE plus an INSERT' },
    { front: 'What happens to a stream after a DML statement reads it?', back: 'Once a DML statement consumes the stream, those changes are gone from it.' },
    { front: 'Why does a new task not run?', back: 'Tasks are created suspended. You must ALTER TASK … RESUME, children included.' },
    { front: 'How long is Fail-safe?', back: 'After Time Travel expires, data enters Fail-safe for 7 days' },
    { front: 'What does a zero-copy clone cost?', back: 'The clone points at the same storage. You pay only for data that later changes.' },
    { front: 'Queries queue on a warehouse. What do you do?', back: 'Scale out with a multi-cluster warehouse' },
  ],
  quiz: [
    {
      q: 'The query profile shows partitions scanned is almost partitions total. What does that mean?',
      options: ['The warehouse is too small', 'no pruning', 'The result cache was used', 'Too many clusters'],
      answer: 1,
      evidence: 'Use the query profile. "Partitions scanned ≈ partitions total" means no pruning.',
    },
    {
      q: 'Bytes spilled to remote storage is high. What does the note recommend?',
      options: ['Add clusters', 'Lower the retention', 'Use an append-only stream', 'Scale up to a larger size.'],
      answer: 3,
      evidence: 'Bytes spilled to local, or worse remote, storage means not enough memory. Scale up to a larger size.',
    },
    {
      q: 'Time Travel retention is set to 0 on a permanent table. Is there still Fail-safe?',
      options: ['This applies even when Time Travel retention is 0.', 'No, Fail-safe needs Time Travel', 'Only on Enterprise Edition', 'Only for transient tables'],
      answer: 0,
      evidence: 'This applies even when Time Travel retention is 0.',
    },
    {
      q: 'You want a stream that records new rows but not updates. Which mode?',
      options: ['A DELETE and an INSERT', 'An UPDATE row', 'APPEND_ONLY = TRUE tracks inserts only.', 'The whole table'],
      answer: 2,
      evidence: 'DEFAULT mode tracks inserts, updates and deletes. APPEND_ONLY = TRUE tracks inserts only.',
    },
  ],
  reels: [
    { hook: 'Streams in one breath', lines: ['A stream records changes to a table, not a copy of the data.', 'An update shows up as a DELETE plus an INSERT', 'Stream + task = scheduled processing of only changed data.'] },
    { hook: 'Up or out?', lines: ["Queued queries mean you've hit concurrency limits.", 'Scale out with a multi-cluster warehouse', 'Bytes spilled to local, or worse remote, storage means not enough memory. Scale up to a larger size.'] },
  ],
}
