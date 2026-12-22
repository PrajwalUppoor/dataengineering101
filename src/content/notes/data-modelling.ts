import type { Module } from '../types'

export const dataModelling: Module = {
  num: 27,
  slug: 'data-modelling',
  title: 'Data Modelling',
  file: 'research/tools/11-data-modelling.md',
  books: ['Ralph Kimball & Margy Ross, The Data Warehouse Toolkit, 3rd ed. (Wiley, 2013)', 'Serge Gershkovich, Data Modeling with Snowflake, 2nd ed. (Packt, 2025)'],
  summary: 'How to shape warehouse data: normal forms, dimensional design, fact and dimension patterns, slowly changing dimensions and Data Vault.',
  minutes: 18,
  sections: [
    {
      heading: 'Four kinds of model',
      cite: 'DMS ch2 §Conceptual, §Logical, §Physical modeling, §Transformational',
      points: [
        'Logical: adds attributes, keys and relationship cardinality. Many textbooks merge it with conceptual; DMS separates them by the flow of design work.',
      ],
      table: {
        head: ['Model', 'What it holds'],
        rows: [
          ['Conceptual', 'business entities and their relationships. It should describe the business as well as the database.'],
          ['Logical', 'adds attributes, keys and relationship cardinality.'],
          ['Physical', 'actual tables, types and constraints on a specific platform.'],
          ['Transformational', 'models built with SELECT over data that already exists. Normal in warehouses, rare in transactional systems.'],
        ],
      },
    },
    {
      heading: 'Normalization and its trade-offs',
      cite: 'DMS ch10 §Data anomalies, §1NF, §2NF, §3NF, §Data models on a spectrum of normalization',
      points: [
        'Normalization fights redundancy and dependency, which cause update, insertion, deletion and domain anomalies.',
        'Higher normal forms mean less redundancy, but more tables and complexity.',
        'Data Vault, 3NF, snowflake and star schemas sit at different points on that spectrum.',
      ],
      table: {
        head: ['Normal form', 'Rule'],
        rows: [
          ['1NF', 'unique records, one value per cell.'],
          ['2NF', 'no attribute depends on only part of a candidate key.'],
          ['3NF', 'no transitive dependencies, where a non-key column depends on another non-key column (e.g. label → label country).'],
        ],
      },
      lab: {
        title: 'Spot the update anomaly',
        task: 'label_country depends on label, not on the album (a transitive dependency). Someone updated Album A\'s country and forgot Album B. Write a query that lists every label whose albums disagree on label_country, with how many different countries it has.',
        setup: `CREATE TABLE albums AS SELECT * FROM (VALUES
  ('Album A', 'Label X', 'UK'), ('Album B', 'Label X', 'UK'), ('Album C', 'Label Y', 'US')) t(album, label, label_country);
UPDATE albums SET label_country = 'IE' WHERE album = 'Album A';`,
        start: `SELECT label, label_country
FROM albums
ORDER BY label;`,
        solution: `SELECT label, COUNT(DISTINCT label_country) AS countries
FROM albums
GROUP BY label
HAVING COUNT(DISTINCT label_country) > 1
ORDER BY label;`,
        expect: [['Label X', 2]],
      },
    },
    {
      heading: 'Dimensional design in four steps',
      cite: 'DWT ch2 §Four-Step Dimensional Design Process, §Grain, §Dimensions for Descriptive Context, §Facts for Measurements; DWT ch18',
      points: [
        'The grain is "a binding contract", declared before choosing dimensions or facts.',
        'Prefer atomic grain, the lowest level captured, because it survives unpredictable questions.',
        'Run collaborative workshops with business representatives, profile the data, and keep the bus matrix up to date.',
      ],
      exercise: {
        kind: 'order',
        prompt: 'Put the four design steps in order.',
        steps: ['Pick the business process.', 'Declare the grain: exactly what one fact row means.', 'Identify the dimensions: descriptive context.', 'Identify the facts: numeric measurements consistent with the grain.'],
      },
    },
    {
      heading: 'Additive, semi-additive and non-additive facts',
      cite: 'DWT ch2 §Additive, Semi-Additive, Non-Additive Facts',
      viz: 'dm-additivity',
      points: [
        'Additive facts sum across every dimension.',
        'Semi-additive facts, such as balances, sum across everything except time.',
        'Non-additive facts, such as ratios: store the additive parts and compute the ratio at query time.',
      ],
      lab: {
        title: 'The true cost ratio',
        task: 'Averaging per-row ratios weighs a 100 sale the same as a 1000 sale. Return the overall cost ratio (total cost over total revenue), rounded to 4 places.',
        setup: `CREATE TABLE fct_sales AS SELECT * FROM (VALUES (90.0, 100.0), (1.0, 1000.0)) t(cost, revenue);`,
        start: `SELECT ROUND(AVG(cost / revenue), 4) AS cost_ratio
FROM fct_sales;`,
        solution: `SELECT ROUND(SUM(cost) / SUM(revenue), 4) AS cost_ratio
FROM fct_sales;`,
        expect: [[0.0827]],
      },
    },
    {
      heading: 'Keys, degenerate and role-playing dimensions',
      cite: 'DWT ch2 §Dimension Surrogate Keys, §Degenerate Dimensions, §Role-Playing Dimensions, §Junk Dimensions',
      points: [
        'Use meaningless integer keys assigned in sequence, not source natural keys.',
        'A tracked dimension has several rows per natural key, and different sources may disagree.',
        'Degenerate dimension: a key with no dimension table, kept in the fact table (e.g. invoice number on line-item facts).',
        'One dimension used in several roles, e.g. order date and ship date, through separate views with distinct column names.',
        'Bundles low-cardinality flags, holding only the combinations that actually occur.',
      ],
      lab: {
        title: 'One date dimension, two roles',
        task: 'The fact has an order date key and a ship date key, and there is one dim_date. Create the two role-playing views (dim_order_date, dim_ship_date) with distinct column names, then return invoice_no, line_no and the days between order and ship for each line.',
        setup: `CREATE TABLE dim_date AS SELECT * FROM (VALUES (20250101, DATE '2025-01-01'), (20250102, DATE '2025-01-02'), (20250105, DATE '2025-01-05')) t(date_key, full_date);
CREATE TABLE fct_order_line AS SELECT * FROM (VALUES
  ('INV-1', 1, 20250101, 20250102, 2, 10.0),
  ('INV-1', 2, 20250101, 20250105, 1, 5.0)) t(invoice_no, line_no, order_date_key, ship_date_key, qty, amount);`,
        start: `SELECT f.invoice_no, f.line_no, d.full_date
FROM fct_order_line f
JOIN dim_date d ON d.date_key = f.order_date_key
ORDER BY f.line_no;`,
        solution: `CREATE VIEW dim_order_date AS SELECT date_key AS order_date_key, full_date AS order_date FROM dim_date;
CREATE VIEW dim_ship_date AS SELECT date_key AS ship_date_key, full_date AS ship_date FROM dim_date;
SELECT f.invoice_no, f.line_no, s.ship_date - o.order_date AS days
FROM fct_order_line f
JOIN dim_order_date o USING (order_date_key)
JOIN dim_ship_date s USING (ship_date_key)
ORDER BY f.line_no;`,
        expect: [
          ['INV-1', 1, 1],
          ['INV-1', 2, 4],
        ],
      },
    },
    {
      heading: 'Fact table types',
      cite: 'DWT ch2 §Transaction Fact Tables, §Periodic Snapshot Fact Tables, §Accumulating Snapshot Fact Tables, §Factless Fact Tables',
      points: [
        "Transaction: one row per measurement event. Rows exist only when something happens, and it's the most expressive type.",
        'Uniformly dense: a row is written even with no activity, with zero or null facts.',
        'It has a date key for each milestone, and the row is updated as the process moves along.',
        'Record events with no measures, e.g. attendance.',
        "Answer \"what didn't happen\" with a coverage table of all possibilities minus an activity table.",
      ],
      exercise: {
        kind: 'sort',
        prompt: 'Which fact table type is it?',
        buckets: ['Transaction', 'Periodic snapshot', 'Accumulating snapshot'],
        items: [
          { text: 'one row per measurement event.', bucket: 0 },
          { text: 'Rows exist only when something happens', bucket: 0 },
          { text: 'one row per period (day, month).', bucket: 1 },
          { text: 'a row is written even with no activity, with zero or null facts.', bucket: 1 },
          { text: 'one row per pipeline instance, e.g. an order line.', bucket: 2 },
          { text: 'the row is updated as the process moves along.', bucket: 2 },
        ],
      },
      lab: {
        title: 'What did not happen?',
        task: 'fct_promo_coverage lists the products on promotion; fct_sales_activity lists the products that sold. Return the products that were promoted but did not sell.',
        setup: `CREATE TABLE fct_promo_coverage AS SELECT * FROM (VALUES (1, 'P1'), (1, 'P2'), (1, 'P3')) t(day, product);
CREATE TABLE fct_sales_activity AS SELECT * FROM (VALUES (1, 'P1'), (1, 'P3')) t(day, product);`,
        start: `SELECT product FROM fct_sales_activity
ORDER BY product;`,
        solution: `SELECT product FROM fct_promo_coverage
EXCEPT
SELECT product FROM fct_sales_activity
ORDER BY product;`,
        expect: [['P2']],
      },
    },
    {
      heading: 'Slowly changing dimensions',
      cite: 'DWT ch2 §Type 0 … §Type 7; DMS ch14 §SCD types, §Recipes for maintaining SCDs in Snowflake, §Creating a dynamic Type 2 dimension',
      viz: 'dm-scd',
      points: [
        'Type 2: add a new row with a new surrogate key.',
        'Add at least effective date, expiration date and a current-row indicator.',
        'Facts point to the version that was valid when they happened.',
        'A "dynamic" Type 2 written as one SELECT with window functions over the change history (ROW_NUMBER/LEAD partitioned by the business key, ordered by load time), maintained as a dynamic table.',
      ],
      table: {
        head: ['Type', 'What it does'],
        rows: [
          ['Type 0', 'keep the original value.'],
          ['Type 1', 'overwrite, so no history.'],
          ['Type 2', 'add a new row with a new surrogate key.'],
          ['Type 3', 'add a "prior value" column.'],
          ['Type 4', 'split rapidly changing attributes into a mini-dimension, with both keys on the fact.'],
          ['Type 5', 'mini-dimension plus a Type 1 outrigger.'],
          ['Type 6', 'Type 2 rows plus Type 1 "current" copies of the attributes, overwritten on every row of the member.'],
          ['Type 7', 'put both the durable key and the surrogate key on the fact'],
        ],
      },
      lab: {
        title: 'Type 2 from the change history',
        task: 'Turn the change history into a Type 2 dimension: for each row return customer_id, tier, valid_from, valid_to (the next change, or 9999-12-31) and is_current. Use LEAD over a window partitioned by customer_id and ordered by ldts.',
        setup: `CREATE TABLE src_customer_history AS SELECT * FROM (VALUES
  (100, 'Basic', TIMESTAMP '2025-01-01'), (100, 'Premium', TIMESTAMP '2025-03-01'),
  (200, 'Basic', TIMESTAMP '2025-02-01')) t(customer_id, tier, ldts);`,
        start: `SELECT customer_id, tier, ldts AS valid_from
FROM src_customer_history
ORDER BY customer_id, valid_from;`,
        solution: `SELECT customer_id, tier,
  ldts AS valid_from,
  COALESCE(LEAD(ldts) OVER w, TIMESTAMP '9999-12-31') AS valid_to,
  LEAD(ldts) OVER w IS NULL AS is_current
FROM src_customer_history
WINDOW w AS (PARTITION BY customer_id ORDER BY ldts)
ORDER BY customer_id, valid_from;`,
        expect: [
          [100, 'Basic', '2025-01-01 00:00:00', '2025-03-01 00:00:00', false],
          [100, 'Premium', '2025-03-01 00:00:00', '9999-12-31 00:00:00', true],
          [200, 'Basic', '2025-02-01 00:00:00', '9999-12-31 00:00:00', true],
        ],
      },
    },
    {
      heading: 'Conformed dimensions and the bus matrix',
      cite: 'DWT ch2 §Conformed Dimensions, §Shrunken Dimensions, §Drilling Across, §Enterprise Data Warehouse Bus Matrix; DWT ch1',
      points: [
        'Dimensions conform when they share column names and domain values.',
        'Reports can then drill across several fact tables, aligning on the conformed attribute.',
        'Shrunken dimensions are conformed subsets, e.g. month instead of day.',
        'Rows are business processes, columns are dimensions.',
        'Use it to design, communicate, and prioritize delivery one row (process) at a time.',
        "Kimball's bus architecture, versus Inmon's hub-and-spoke Corporate Information Factory (a normalized EDW feeding marts), versus hybrids.",
      ],
      callout: "Dimensional models aren't only for summaries, aren't departmental, do scale, aren't only for predictable questions, and can be integrated.",
    },
    {
      heading: 'Late-arriving rows, bridges and hierarchies',
      cite: 'DWT ch2 §Late Arriving Dimensions, §Multivalued Dimensions and Bridge Tables, §Audit Dimensions',
      points: [
        'When a fact arrives before its dimension row, create a placeholder row holding the unresolved natural key and "unknown" attributes.',
        'Fill it in when the context arrives.',
        'Model multivalued dimensions, e.g. several diagnoses per treatment, with one bridge row per member of a group.',
        'Fixed-depth hierarchies flatten into columns.',
        'Ragged (variable-depth) hierarchies need recursion. Snowflake uses CONNECT BY (DMS); standard SQL uses WITH RECURSIVE.',
        'Kimball also suggests pathstring attributes or bridge tables.',
      ],
      lab: {
        title: 'A pathstring for a ragged hierarchy',
        task: 'Extend the recursive query so each row also carries a path such as "Captain > First Mate > Bosun". Return role, depth and path, ordered by path.',
        setup: `CREATE TABLE crew AS SELECT * FROM (VALUES
  (1, 'Captain', NULL), (2, 'First Mate', 1), (3, 'Bosun', 2), (4, 'Gunner', 2), (5, 'Cook', 1)) t(id, role, reports_to);`,
        start: `WITH RECURSIVE chain AS (
  SELECT id, role, 1 AS depth FROM crew WHERE reports_to IS NULL
  UNION ALL
  SELECT c.id, c.role, chain.depth + 1
  FROM crew c JOIN chain ON c.reports_to = chain.id
)
SELECT role, depth FROM chain ORDER BY role;`,
        solution: `WITH RECURSIVE chain AS (
  SELECT id, role, 1 AS depth, role AS path FROM crew WHERE reports_to IS NULL
  UNION ALL
  SELECT c.id, c.role, chain.depth + 1, chain.path || ' > ' || c.role
  FROM crew c JOIN chain ON c.reports_to = chain.id
)
SELECT role, depth, path FROM chain ORDER BY path;`,
        expect: [
          ['Captain', 1, 'Captain'],
          ['Cook', 2, 'Captain > Cook'],
          ['First Mate', 2, 'Captain > First Mate'],
          ['Bosun', 3, 'Captain > First Mate > Bosun'],
          ['Gunner', 3, 'Captain > First Mate > Gunner'],
        ],
      },
    },
    {
      heading: 'Data Vault 2.0',
      cite: 'DMS ch18 §Demystifying Data Vault 2.0, §Hubs, §Links, §Satellites, §Loading with multi-table inserts, §Modeling the data marts',
      viz: 'dm-vault',
      points: [
        'Hub: one per business entity. Holds the business key (a meaningful natural key, not a source surrogate), a hash key PK, load date and record source.',
        'Link: the relationship between two or more hubs.',
        "It's like a fact table without facts.",
        'Satellite: descriptive attributes and their history, keyed by the hub or link hash key plus load date.',
        'Includes a hash diff of all attributes, so a change is found by comparing one column.',
        'All tables are insert-only.',
        'Star or snowflake data marts are built on top of the raw vault for querying.',
      ],
    },
    {
      heading: 'Modern context',
      cite: 'DMS ch18 §Diving into data lakes, §Discovering Data Mesh, §Data modeling in the dawn of AI; DWT ch21',
      points: [
        "Data lakes and data mesh don't remove the need for modelling.",
        'Mesh needs business-led domains, governance guidelines, data quality and a culture of sharing.',
        'DMS argues that well-modelled, well-described data matters more once AI tools consume it.',
      ],
    },
  ],
  flashcards: [
    { front: 'What is the grain of a fact table?', back: 'Declare the grain: exactly what one fact row means.' },
    { front: 'Why prefer atomic grain?', back: 'Prefer atomic grain, the lowest level captured, because it survives unpredictable questions.' },
    { front: 'Can you sum a balance over time?', back: 'Semi-additive facts, such as balances, sum across everything except time.' },
    { front: 'How do you handle a ratio fact?', back: 'store the additive parts and compute the ratio at query time.' },
    { front: 'What does an SCD Type 2 row need?', back: 'Add at least effective date, expiration date and a current-row indicator.' },
    { front: 'What is a degenerate dimension?', back: 'a key with no dimension table, kept in the fact table (e.g. invoice number on line-item facts).' },
    { front: 'How do you find what did not happen?', back: 'with a coverage table of all possibilities minus an activity table.' },
    { front: 'How does a satellite detect a change?', back: 'Includes a hash diff of all attributes, so a change is found by comparing one column.' },
  ],
  quiz: [
    {
      q: 'A customer moves from Basic to Premium. Which SCD type keeps both versions as separate rows?',
      options: ['Type 1', 'Type 0', 'add a new row with a new surrogate key.', 'Type 3'],
      answer: 2,
      evidence: 'Type 2: add a new row with a new surrogate key.',
    },
    {
      q: 'Account A has a balance of 100 on each of two days. What goes wrong with SUM(balance) for that account?',
      options: ['It skips nulls', 'summing over time double counts', 'It needs a HAVING clause', 'Nothing, balances are additive'],
      answer: 1,
      evidence: 'Semi-additive facts, such as balances, sum across everything except time.',
    },
    {
      q: 'How should role-playing dimensions such as order date and ship date be exposed?',
      options: ['through separate views with distinct column names.', 'as two copies of the date table', 'as one join with OR', 'as a degenerate dimension'],
      answer: 0,
      evidence: 'One dimension used in several roles, e.g. order date and ship date, through separate views with distinct column names.',
    },
    {
      q: 'Which Data Vault table holds descriptive attributes and their history?',
      options: ['Hub', 'Link', 'Bridge', 'Satellite'],
      answer: 3,
      evidence: 'Satellite: descriptive attributes and their history, keyed by the hub or link hash key plus load date.',
    },
  ],
  reels: [
    { hook: 'Grain first', lines: ['Declare the grain: exactly what one fact row means.', 'The grain is "a binding contract", declared before choosing dimensions or facts.', 'Prefer atomic grain, the lowest level captured, because it survives unpredictable questions.'] },
    { hook: 'History without pain', lines: ['Type 1: overwrite, so no history.', 'Type 2: add a new row with a new surrogate key.', 'Facts point to the version that was valid when they happened.'] },
  ],
}
