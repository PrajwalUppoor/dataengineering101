import type { Module } from '../types'

const ORDERS = `CREATE TABLE orders AS SELECT * FROM (VALUES
  (1, 'a', DATE '2025-01-01', 10), (2, 'a', DATE '2025-01-05', 30),
  (3, 'b', DATE '2025-01-02', 20), (4, 'b', DATE '2025-01-03', 20)) t(id, cust, dt, amt);`

export const sql: Module = {
    num: 26,
    slug: 'sql-for-data-engineering',
    title: 'SQL for Data Engineering',
    file: 'research/tools/15-sql.md',
    books: ['Cathy Tanimura, SQL for Data Analysis (O\'Reilly, 2021)', 'Rui Machado & Helder Russa, Advanced SQL (O\'Reilly, 2026)'],
    summary: 'The SQL a data engineer relies on: evaluation order, nulls, duplicates, windows, recursion, reshaping and performance.',
    minutes: 14,
    sections: [
      {
        heading: 'Order of evaluation',
        cite: 'SQLDA ch8 §Understanding Order of SQL Clause Evaluation',
        viz: 'sql-order',
        points: [
          "Optimizers may plan things differently, but they don't compute intermediate results in a different order.",
          "You can't filter on a window function in WHERE, because WHERE runs before the window is computed.",
          'Wrap the query in a subquery or CTE, or use QUALIFY where it exists.',
          "ASQL names Snowflake as supporting it; BigQuery and PostgreSQL don't.",
        ],
        exercise: {
          kind: 'order',
          prompt: 'Put the clauses in the order the database evaluates them.',
          steps: ['FROM (with JOIN/ON)', 'WHERE', 'GROUP BY (with aggregations)', 'HAVING', 'window functions', 'ORDER BY'],
        },
        lab: {
          title: 'Latest order per customer',
          task: 'This query tries to keep only each customer\'s latest order, but it puts a window function in WHERE. Make it work (QUALIFY, or a subquery).',
          setup: ORDERS,
          start: `SELECT id, cust, dt FROM orders
WHERE ROW_NUMBER() OVER (PARTITION BY cust ORDER BY dt DESC) = 1
ORDER BY id;`,
          solution: `SELECT id, cust, dt FROM orders
QUALIFY ROW_NUMBER() OVER (PARTITION BY cust ORDER BY dt DESC) = 1
ORDER BY id;`,
          expect: [
            [2, 'a', '2025-01-05'],
            [4, 'b', '2025-01-03'],
          ],
        },
      },
      {
        heading: 'Nulls',
        cite: 'SQLDA ch2 §Dealing with Nulls: coalesce, nullif, nvl Functions',
        viz: 'sql-nulls',
        points: [
          "Null means missing or not applicable, which isn't zero.",
          'Most functions return null for null input, and comparisons with null return null, not true.',
          'For 5, 10, 15, 20 and null, the sum is 50, but the average is 10 or 12.5 depending on whether the null counts in the denominator.',
          'Standard AVG skips nulls, giving 12.5.',
          'The NOT IN / NOT EXISTS case follows from the comparison rule SQLDA states.',
        ],
        table: {
          head: ['Function', 'What it does'],
          rows: [
            ['coalesce', 'gives a default value.'],
            ['nullif', 'turns a sentinel into null, which also avoids divide-by-zero.'],
            ['IS NULL', 'Test with IS NULL, not = NULL.'],
          ],
        },
        lab: {
          title: 'The NOT IN trap',
          task: 'Find customers who have no orders. The NOT IN version returns nothing because the subquery contains a NULL. Rewrite it with NOT EXISTS.',
          setup: `CREATE TABLE customers AS SELECT * FROM (VALUES (1, 'Ann'), (2, 'Bo'), (3, 'Cy')) t(id, name);
CREATE TABLE orders AS SELECT * FROM (VALUES (1), (NULL)) t(cust_id);`,
          start: `SELECT name FROM customers
WHERE id NOT IN (SELECT cust_id FROM orders)
ORDER BY name;`,
          solution: `SELECT name FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.cust_id = c.id)
ORDER BY name;`,
          expect: [['Bo'], ['Cy']],
        },
      },
      {
        heading: 'Duplicates and join fan-out',
        cite: 'ASQL ch2 §Misusing DISTINCT or UNION',
        points: [
          'Manual entry, double-firing tracking events, steps that re-run, and hidden many-to-many joins.',
          'Check for them as you go: group by the supposed key and look for count > 1.',
          "Don't sprinkle DISTINCT to hide join fan-out. It masks a missing join condition and adds a sort.",
          'UNION removes duplicates (an implicit sort or compare).',
          'UNION ALL just appends.',
        ],
        lab: {
          title: 'Fix the inflated total',
          task: 'Ann has two addresses, so joining addresses doubles her order total. Return the true total per customer (Ann 100, Bo 50).',
          setup: `CREATE TABLE customers AS SELECT * FROM (VALUES (1, 'Ann'), (2, 'Bo')) t(id, name);
CREATE TABLE addresses AS SELECT * FROM (VALUES (1, 'home'), (1, 'work'), (2, 'home')) t(cust_id, kind);
CREATE TABLE orders AS SELECT * FROM (VALUES (1, 100), (2, 50)) t(cust_id, amt);`,
          start: `SELECT c.name, SUM(o.amt) AS total
FROM orders o
JOIN customers c ON c.id = o.cust_id
JOIN addresses a ON a.cust_id = c.id
GROUP BY c.name ORDER BY c.name;`,
          solution: `SELECT c.name, SUM(o.amt) AS total
FROM orders o
JOIN customers c ON c.id = o.cust_id
GROUP BY c.name ORDER BY c.name;`,
          expect: [
            ['Ann', 100],
            ['Bo', 50],
          ],
        },
      },
      {
        heading: 'Window functions and sparse data',
        cite: 'SQLDA ch3 §Percent of Total Calculations, §Calculating Rolling Time Windows, §Rolling Time Windows with Sparse Data',
        viz: 'sql-sparse',
        points: [
          'A frame like ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW gives a running total.',
          'Use LAG for period-over-period comparisons such as month-over-month.',
          'For percent of total, divide by a windowed SUM over the partition.',
          'If an item has no row in the reporting period, a self-join or window query leaves it out.',
          "SQLDA's fix: drive the query from a date dimension (one row per date) and left-join the facts to it.",
        ],
        lab: {
          title: 'Running total',
          task: 'Add a column "running" with the running total of amt per item, in month order.',
          setup: `CREATE TABLE sales AS SELECT * FROM (VALUES
  ('shoe_a', DATE '2025-01-01', 10), ('shoe_a', DATE '2025-02-01', 20), ('shoe_a', DATE '2025-03-01', 30),
  ('shoe_b', DATE '2025-01-01', 5), ('shoe_b', DATE '2025-02-01', 5)) t(item, month, amt);`,
          start: `SELECT item, month, amt
FROM sales
ORDER BY item, month;`,
          solution: `SELECT item, month, amt,
  SUM(amt) OVER (PARTITION BY item ORDER BY month
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running
FROM sales
ORDER BY item, month;`,
          expect: [
            ['shoe_a', '2025-01-01', 10, 10],
            ['shoe_a', '2025-02-01', 20, 30],
            ['shoe_a', '2025-03-01', 30, 60],
            ['shoe_b', '2025-01-01', 5, 5],
            ['shoe_b', '2025-02-01', 5, 10],
          ],
        },
      },
      {
        heading: 'Recursive CTEs',
        cite: 'ASQL ch2 §Recursive CTEs for Hierarchical and Iterative Queries',
        points: [
          'An anchor query plus a recursive member that references the CTE, joined by UNION ALL.',
          'It repeats until an iteration adds no new rows.',
          'Use it for hierarchies of unknown depth (org charts, category trees) or for iteration.',
        ],
        lab: {
          title: 'Walk the hierarchy',
          task: 'The starting query only finds the top of the hierarchy. Use WITH RECURSIVE to list every crew member with their depth (Captain = 1).',
          setup: `CREATE TABLE crew AS SELECT * FROM (VALUES
  (1, 'Captain', NULL), (2, 'First Mate', 1), (3, 'Bosun', 2), (4, 'Gunner', 2), (5, 'Cook', 1))
  t(id, role, reports_to);`,
          start: `SELECT role, 1 AS depth
FROM crew
WHERE reports_to IS NULL;`,
          solution: `WITH RECURSIVE chain AS (
  SELECT id, role, 1 AS depth FROM crew WHERE reports_to IS NULL
  UNION ALL
  SELECT c.id, c.role, chain.depth + 1
  FROM crew c JOIN chain ON c.reports_to = chain.id
)
SELECT role, depth FROM chain ORDER BY depth, role;`,
          expect: [
            ['Captain', 1],
            ['Cook', 2],
            ['First Mate', 2],
            ['Bosun', 3],
            ['Gunner', 3],
          ],
        },
      },
      {
        heading: 'Pivots and grouping sets',
        cite: 'SQLDA ch8 §grouping sets',
        points: [
          'Pivot portably with SUM(CASE WHEN … THEN … END).',
          'Unpivot portably with UNION ALL.',
          'GROUPING SETS / CUBE / ROLLUP compute several subtotal levels in one pass instead of a UNION of GROUP BYs.',
          'SQLDA notes Redshift lacks them and MySQL has only ROLLUP, as of 2021.',
        ],
        lab: {
          title: 'Subtotals in one pass',
          task: 'Return a total per platform, a total per genre and a grand total in a single query (hint: GROUPING SETS). Sort by platform, then genre, nulls last.',
          setup: `CREATE TABLE gs AS SELECT * FROM (VALUES
  ('PS', 'Action', 10), ('PS', 'Sports', 5), ('XB', 'Action', 7)) t(platform, genre, sales);`,
          start: `SELECT platform, genre, SUM(sales) AS total
FROM gs
GROUP BY platform, genre
ORDER BY platform NULLS LAST, genre NULLS LAST;`,
          solution: `SELECT platform, genre, SUM(sales) AS total
FROM gs
GROUP BY GROUPING SETS ((platform), (genre), ())
ORDER BY platform NULLS LAST, genre NULLS LAST;`,
          expect: [
            ['PS', null, 15],
            ['XB', null, 7],
            [null, 'Action', 17],
            [null, 'Sports', 5],
            [null, null, 22],
          ],
        },
      },
      {
        heading: 'Performance anti-patterns',
        cite: 'ASQL ch2 §Avoiding Common SQL Anti-Patterns',
        points: [
          'Filter early so joins and aggregations see fewer rows.',
          'looping single-row statements from application code instead of one set-based statement.',
          'Giant transactions: batch and commit in chunks unless you need all-or-nothing.',
          "Use LIMIT and sampling so you don't overload the database.",
        ],
        exercise: {
          kind: 'sort',
          prompt: 'Anti-pattern or better practice?',
          buckets: ['Anti-pattern', 'Better practice'],
          items: [
            { text: 'Using SELECT * when you need a few columns.', bucket: 0 },
            { text: 'Leading-wildcard LIKE without full-text search.', bucket: 0 },
            { text: 'Not using prepared statements.', bucket: 0 },
            { text: 'Stale statistics.', bucket: 0 },
            { text: 'Filter early so joins and aggregations see fewer rows.', bucket: 1 },
            { text: "Use LIMIT and sampling so you don't overload the database.", bucket: 1 },
            { text: 'batch and commit in chunks unless you need all-or-nothing', bucket: 1 },
          ],
        },
      },
    ],
    flashcards: [
      { front: 'How do you filter on a window function?', back: 'Wrap the query in a subquery or CTE, or use QUALIFY where it exists.' },
      { front: 'Why does WHERE x = NULL never match?', back: 'comparisons with null return null, not true.' },
      { front: 'What does UNION do that UNION ALL does not?', back: 'UNION removes duplicates (an implicit sort or compare).' },
      { front: 'Which window frame gives a running total?', back: 'A frame like ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW gives a running total.' },
      { front: 'When does a recursive CTE stop?', back: 'It repeats until an iteration adds no new rows.' },
      { front: 'What is RBAR?', back: 'looping single-row statements from application code instead of one set-based statement.' },
      { front: 'An item vanishes from a rolling window. What is the fix?', back: "SQLDA's fix: drive the query from a date dimension (one row per date) and left-join the facts to it." },
    ],
    quiz: [
      {
        q: 'Why can you not put ROW_NUMBER() = 1 in a WHERE clause?',
        options: ['Window functions need an index', 'WHERE runs before the window is computed', 'ROW_NUMBER always returns null', 'WHERE only accepts literals'],
        answer: 1,
        evidence: "You can't filter on a window function in WHERE, because WHERE runs before the window is computed.",
      },
      {
        q: 'What does standard AVG return for 5, 10, 15, 20 and null?',
        options: ['10', 'null', '12.5', '50'],
        answer: 2,
        evidence: 'Standard AVG skips nulls, giving 12.5.',
      },
      {
        q: 'Why can a rolling-window report silently drop an item?',
        options: ['an item has no row in the reporting period', 'the window frame is too wide', 'LAG skips the first row', 'percent of total divides by zero'],
        answer: 0,
        evidence: 'If an item has no row in the reporting period, a self-join or window query leaves it out.',
      },
      {
        q: 'Which one just appends rows without removing duplicates?',
        options: ['UNION', 'DISTINCT', 'INTERSECT', 'UNION ALL'],
        answer: 3,
        evidence: 'UNION ALL just appends.',
      },
    ],
    reels: [
      { hook: 'The NULL trap', lines: ["Null means missing or not applicable, which isn't zero.", 'comparisons with null return null, not true.', 'Test with IS NULL, not = NULL.'] },
      { hook: 'Stop hiding fan-out', lines: ["Don't sprinkle DISTINCT to hide join fan-out.", 'It masks a missing join condition and adds a sort.', 'Check for them as you go: group by the supposed key and look for count > 1.'] },
    ],
  }
