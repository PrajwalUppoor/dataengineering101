import type { Module } from '../types'

const ORDERS_V2 = `CREATE TABLE stg_orders AS SELECT * FROM (VALUES
  (1, 10, 'placed', 20, TIMESTAMP '2025-01-01'), (2, 11, 'returned', 35, TIMESTAMP '2025-01-03'),
  (3, 10, 'returned', 5, TIMESTAMP '2025-01-02'), (4, 12, 'placed', 8, TIMESTAMP '2025-01-03'))
  t(order_id, customer_id, status, amount, updated_at);`

export const dbt: Module = {
  num: 28,
  slug: 'dbt',
  title: 'dbt',
  file: 'research/tools/10-dbt.md',
  books: ["Rui Machado & Helder Russa, Analytics Engineering with SQL and dbt (O'Reilly, 2023)", 'Dustin Dorsey & Cameron Cyr, Unlocking dbt: Design and Deploy Transformations in Your Cloud Data Warehouse (Apress, 2025)'],
  summary: 'dbt turns SELECT statements into a tested, ordered graph of warehouse models: materializations, tests, snapshots, contracts and CI.',
  minutes: 16,
  sections: [
    {
      heading: 'What dbt does',
      cite: 'AESD ch4 §dbt Design Philosophy, §Structure of a dbt Project, §dbt Commands and Selection Syntax',
      viz: 'dbt-select',
      points: [
        'dbt is the T in ELT.',
        'You write SELECT statements as models, and dbt builds the dependency graph from ref() and source(), then creates views and tables in the warehouse.',
        'dbt_project.yml and profiles.yml (connection settings).',
        'YAML files hold descriptions, tests and configs.',
        'Node selection: by name, tag:, + for dependencies, wildcards, and several selectors combined.',
        "A leading + adds a model's ancestors, e.g. +fct_orders selects raw_orders, stg_orders and fct_orders.",
        'A trailing + adds its descendants, e.g. stg_orders+ selects stg_orders, fct_orders and customer_revenue.',
      ],
    },
    {
      heading: 'Materializations',
      cite: 'UDBT ch5 §View (Plus, Model Basics), §Incremental, §Limiting Data Retrieval, §Incremental Strategies, §Ephemeral, §Materialized Views, §Python Models',
      viz: 'dbt-incremental',
      points: [
        'ephemeral: not built at all. Its SQL is injected as a CTE into models that reference it.',
        'incremental: on later runs only new or changed rows are processed.',
        'is_incremental() and {{ this }} let you limit data retrieval.',
        'Without that filter, an incremental model can be slower than a full rebuild, because of the extra scans of source and target.',
      ],
      table: {
        head: ['Strategy', 'Complexity', 'Behaviour'],
        rows: [
          ['merge', 'Low', 'Insert and update, unique key. The default on Snowflake.'],
          ['append', 'Low', "Insert only. Uniqueness doesn't matter."],
          ['delete+insert', 'Medium', 'Insert and update, unique key.'],
          ['insert_overwrite', 'High', 'Replaces whole partitions.'],
        ],
      },
      lab: {
        title: 'An incremental run by hand',
        task: 'fct_orders was built yesterday. stg_orders now has order 2 changed (shipped → returned) and a new order 4. The starting code appends new rows, so order 2 appears twice. Make it a delete+insert on order_id: delete the target rows that are about to be replaced, then insert the new ones. Keep the is_incremental filter.',
        setup: `${ORDERS_V2}
CREATE TABLE fct_orders AS SELECT * FROM (VALUES
  (1, 10, 'placed', 20, TIMESTAMP '2025-01-01'), (2, 11, 'shipped', 35, TIMESTAMP '2025-01-01'),
  (3, 10, 'returned', 5, TIMESTAMP '2025-01-02')) t(order_id, customer_id, status, amount, updated_at);`,
        start: `INSERT INTO fct_orders
SELECT * FROM stg_orders
WHERE updated_at > (SELECT max(updated_at) FROM fct_orders);

SELECT order_id, status FROM fct_orders ORDER BY order_id, status;`,
        solution: `CREATE TEMP TABLE batch AS
SELECT * FROM stg_orders
WHERE updated_at > (SELECT max(updated_at) FROM fct_orders);

DELETE FROM fct_orders WHERE order_id IN (SELECT order_id FROM batch);
INSERT INTO fct_orders SELECT * FROM batch;

SELECT order_id, status FROM fct_orders ORDER BY order_id, status;`,
        expect: [
          [1, 'placed'],
          [2, 'returned'],
          [3, 'returned'],
          [4, 'placed'],
        ],
      },
    },
    {
      heading: 'Tests',
      cite: 'UDBT ch9 §Singular Tests, §Generic Tests, §Out-of-the-Box Tests, §Configuring Test Severity, §Unit Tests, §The AAA (Arrange, Act, Assert) Pattern in dbt Unit Tests',
      points: [
        'Singular tests are SQL files that return failing rows.',
        'Generic tests are reusable: built-in unique, not_null, accepted_values and relationships, plus packages such as dbt-utils and dbt-expectations.',
        'A test fails if it returns any rows.',
        'Tune with severity (error by default, or warn), error_if and warn_if (thresholds that default to "!= 0").',
        'They check model logic on mocked inputs: given rows (Arrange), run the model (Act), compare to expect rows (Assert).',
        'They test SQL logic, not the data.',
        'dbt source freshness checks how recent source data is.',
      ],
      lab: {
        title: 'Write the unique test',
        task: 'A dbt test fails if it returns any rows. Write the query a unique test on stg.id runs: return each duplicated id and how many times it appears.',
        setup: `CREATE TABLE stg AS SELECT * FROM (VALUES (1, 10), (1, 20), (2, 5)) t(id, amount);`,
        start: `SELECT id, amount
FROM stg
ORDER BY id;`,
        solution: `SELECT id, COUNT(*) AS n
FROM stg
GROUP BY id
HAVING COUNT(*) > 1;`,
        expect: [[1, 2]],
      },
    },
    {
      heading: 'Snapshots (SCD Type 2)',
      cite: 'UDBT ch6 §Snapshot Meta Fields, §Timestamp Strategy, §Check Strategy, §Hard Deletes, §Query for the Active Record',
      points: [
        'Snapshots keep row history: Type-2 slowly changing dimensions.',
        'dbt adds dbt_scd_id, dbt_updated_at, dbt_valid_from and dbt_valid_to. The current version has dbt_valid_to null.',
        'timestamp strategy: uses an updated_at column.',
        'check strategy: compares listed columns, all columns, or a hash column.',
        'hard_deletes is one of: ignore; invalidate: close out the row; new_record: add a row flagged deleted.',
        'Soft deletes must be handled in a downstream model.',
        'Snapshots record whatever state they saw when they ran.',
      ],
      lab: {
        title: 'Take the next snapshot',
        task: 'orders_snapshot holds one current row per order (dbt_valid_to is NULL). Apply the timestamp strategy by hand: for each order whose updated_at in stg_orders is newer than its current snapshot row, close that row (set dbt_valid_to) and insert the new version with dbt_valid_to NULL. Then return order 2\'s history: status and whether it is current, oldest first.',
        setup: `${ORDERS_V2}
CREATE TABLE orders_snapshot AS SELECT *, updated_at AS dbt_valid_from, CAST(NULL AS TIMESTAMP) AS dbt_valid_to FROM (VALUES
  (1, 10, 'placed', 20, TIMESTAMP '2025-01-01'), (2, 11, 'shipped', 35, TIMESTAMP '2025-01-01'),
  (3, 10, 'returned', 5, TIMESTAMP '2025-01-02')) t(order_id, customer_id, status, amount, updated_at);`,
        start: `SELECT status, dbt_valid_to IS NULL AS is_current
FROM orders_snapshot
WHERE order_id = 2
ORDER BY dbt_valid_from;`,
        solution: `CREATE TEMP TABLE changed AS
SELECT s.* FROM stg_orders s
JOIN orders_snapshot o ON o.order_id = s.order_id AND o.dbt_valid_to IS NULL
WHERE s.updated_at > o.updated_at;

UPDATE orders_snapshot o SET dbt_valid_to = c.updated_at
FROM changed c
WHERE o.order_id = c.order_id AND o.dbt_valid_to IS NULL;

INSERT INTO orders_snapshot SELECT *, updated_at, NULL FROM changed;

SELECT status, dbt_valid_to IS NULL AS is_current
FROM orders_snapshot
WHERE order_id = 2
ORDER BY dbt_valid_from;`,
        expect: [
          ['shipped', false],
          ['returned', true],
        ],
      },
    },
    {
      heading: 'Contracts, failures and what build skips',
      cite: 'UDBT ch12 §Contracts, §Groups and Access Modifiers, §Model Versions',
      viz: 'dbt-build',
      points: [
        'A contract declares column names, data types, nullability and constraints.',
        "With contract: {enforced: true}, dbt errors if the model's output doesn't match.",
        'Contracts are the safe interface between teams in dbt Mesh.',
        'Groups plus access (private, protected, public) control who may ref a model.',
        "This works at the metadata layer. It doesn't grant access to the data.",
        'Model versions let you change a public model without breaking its consumers.',
      ],
      callout: 'dbt build ran seeds, models, snapshots, data tests and unit tests in DAG order, and skipped models downstream of a failed test',
    },
    {
      heading: 'Jinja, macros and packages',
      cite: 'UDBT ch7 §Jinja Basics, §Building Macros, §dbt-Specific Jinja Functions, §Useful dbt Packages',
      points: [
        'Expressions {{ }}, statements {% %}, loops and filters.',
        'Macros are reusable SQL functions.',
        'target (the environment), this (the current relation), log, adapter, var, env_var.',
        'Packages go in packages.yml and install with dbt deps:',
        'dbt_project_evaluator (best-practice linting)',
      ],
    },
    {
      heading: 'Running dbt in production',
      cite: 'UDBT ch11 §Understanding Environments, §Production Jobs, §Running a CI Job Using State Comparison, §Linting, §Continuous Deployment, §Monitoring and Alerting',
      points: [
        'Use separate targets and schemas for dev, CI and prod, tied to the Git workflow.',
        'Run production jobs on a schedule, through the dbt platform or an orchestrator for open-source dbt',
        "The state selector compares this run's manifest.json with production's, so CI builds only what changed instead of the whole project.",
        'Add linting, e.g. SQLFluff.',
        'Deploy continuously, publish docs, and monitor and alert on failed runs and tests.',
      ],
    },
    {
      heading: 'dbt Mesh and the Semantic Layer',
      cite: 'UDBT ch12 §What Is Data Mesh?, §Cross-Project References, §Reasons for Not Using dbt Mesh, §Guidance for Implementation',
      points: [
        'Split large projects along domain lines.',
        'Expose public, contracted models, declare upstream projects in dependencies.yml, and ref across projects.',
        'Adopt it gradually. It adds overhead for small teams.',
        'Define metrics once, in dbt, and reuse them across BI tools.',
      ],
    },
  ],
  flashcards: [
    { front: 'How does dbt know the build order?', back: 'dbt builds the dependency graph from ref() and source()' },
    { front: 'What happens to an ephemeral model?', back: 'not built at all. Its SQL is injected as a CTE into models that reference it.' },
    { front: 'When does a dbt test fail?', back: 'A test fails if it returns any rows.' },
    { front: 'How do you find the current row of a snapshot?', back: 'The current version has dbt_valid_to null.' },
    { front: 'What do unit tests check?', back: 'They test SQL logic, not the data.' },
    { front: 'Why can an incremental model be slower than a full rebuild?', back: 'Without that filter, an incremental model can be slower than a full rebuild, because of the extra scans of source and target.' },
    { front: 'How does Slim CI build only what changed?', back: "The state selector compares this run's manifest.json with production's" },
  ],
  quiz: [
    {
      q: 'The unique test on stg fails during dbt build. What happens to the mart built on stg?',
      options: ['It builds anyway', 'It is dropped', 'skipped models downstream of a failed test', 'dbt retries the test'],
      answer: 2,
      evidence: 'dbt build ran seeds, models, snapshots, data tests and unit tests in DAG order, and skipped models downstream of a failed test',
    },
    {
      q: 'Which incremental strategy inserts only and ignores uniqueness?',
      options: ['append', 'merge', 'delete+insert', 'insert_overwrite'],
      answer: 0,
      evidence: "Insert only. Uniqueness doesn't matter.",
    },
    {
      q: 'Does a model group with access: private stop people reading the table in the warehouse?',
      options: ['Yes, it revokes grants', 'Yes, in prod only', 'Only for Python models', "This works at the metadata layer. It doesn't grant access to the data."],
      answer: 3,
      evidence: "This works at the metadata layer. It doesn't grant access to the data.",
    },
    {
      q: 'A model has contract: {enforced: true} and declares id as integer, but outputs varchar. What does dbt do?',
      options: ['Casts it silently', "dbt errors if the model's output doesn't match.", 'Warns and continues', 'Drops the column'],
      answer: 1,
      evidence: "With contract: {enforced: true}, dbt errors if the model's output doesn't match.",
    },
  ],
  reels: [
    { hook: 'Tests that return rows', lines: ['Singular tests are SQL files that return failing rows.', 'A test fails if it returns any rows.', 'Tune with severity (error by default, or warn)'] },
    { hook: 'Incremental done right', lines: ['incremental: on later runs only new or changed rows are processed.', 'is_incremental() and {{ this }} let you limit data retrieval.', 'Without that filter, an incremental model can be slower than a full rebuild'] },
  ],
}
