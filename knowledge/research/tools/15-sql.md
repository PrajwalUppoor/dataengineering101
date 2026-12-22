---
topic: "SQL for data engineering"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Every code block runs on DuckDB and asserts its
  result. Where a dialect differs (QUALIFY, UNION semantics, null handling)
  the note says so and names the engines the book names.
sources:
  SQLDA: "Cathy Tanimura, SQL for Data Analysis (O'Reilly, 2021). https://learning.oreilly.com/library/view/-/9781492088776/"
  ASQL: "Rui Machado & Helder Russa, Advanced SQL (O'Reilly, 2026). https://learning.oreilly.com/library/view/-/9798341627475/"
---

# SQL for data engineering

The SQL a data engineer relies on: evaluation order, nulls, duplicates, windows, recursion, reshaping and performance.

## 1. Order of evaluation

**The logical order** [SQLDA ch8 §Understanding Order of SQL Clause Evaluation]
1. `FROM` (with JOIN/ON)
2. `WHERE`
3. `GROUP BY` (with aggregations)
4. `HAVING`
5. **window functions**
6. `SELECT`
7. `DISTINCT`
8. `UNION`
9. `ORDER BY`
10. `LIMIT`/`OFFSET`

Optimizers may *plan* things differently, but they don't compute intermediate results in a different order.

**Consequences**
- You can't filter on a window function in `WHERE`, because `WHERE` runs before the window is computed.
- Wrap the query in a subquery or CTE, or use **`QUALIFY`** where it exists. ASQL names Snowflake as supporting it; BigQuery and PostgreSQL don't. [ASQL ch2 §Tuning in Cloud Data Warehouses…] DuckDB also supports `QUALIFY`, as the block below shows.

```python
import duckdb

con = duckdb.connect()
con.execute("""CREATE TABLE orders AS SELECT * FROM (VALUES
  (1, 'a', DATE '2025-01-01', 10), (2, 'a', DATE '2025-01-05', 30),
  (3, 'b', DATE '2025-01-02', 20), (4, 'b', DATE '2025-01-03', 20)) t(id, cust, dt, amt)""")
try:
    con.execute("SELECT * FROM orders WHERE ROW_NUMBER() OVER (PARTITION BY cust ORDER BY dt DESC) = 1")
    raise AssertionError("window in WHERE should fail")
except duckdb.Error:
    pass                                                    # windows are evaluated after WHERE
latest_sub = con.execute("""SELECT id FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY cust ORDER BY dt DESC) rn
                            FROM orders) WHERE rn = 1 ORDER BY id""").fetchall()
latest_q = con.execute("""SELECT id FROM orders
                          QUALIFY ROW_NUMBER() OVER (PARTITION BY cust ORDER BY dt DESC) = 1 ORDER BY id""").fetchall()
assert latest_sub == latest_q == [(2,), (4,)]               # "latest row per key" dedup
```

## 2. Nulls

**How nulls behave** [SQLDA ch2 §Dealing with Nulls: coalesce, nullif, nvl Functions]
- Null means missing or not applicable, which isn't zero. Most functions return **null for null input**, and comparisons with null return null, not true.
- Aggregates differ. For 5, 10, 15, 20 and null, the sum is 50, but the **average is 10 or 12.5** depending on whether the null counts in the denominator. Standard `AVG` skips nulls, giving 12.5.

**Tools**
- `coalesce` gives a default value.
- `nullif` turns a sentinel into null, which also avoids divide-by-zero.
- Test with `IS NULL`, not `= NULL`.

```python
import duckdb

con = duckdb.connect()
con.execute("CREATE TABLE v AS SELECT * FROM (VALUES (5), (10), (15), (20), (NULL)) t(x)")
assert con.execute("SELECT SUM(x), AVG(x), SUM(x) / COUNT(*) FROM v").fetchone() == (50, 12.5, 10.0)
assert con.execute("SELECT COUNT(*) FROM v WHERE x = NULL").fetchone()[0] == 0          # never true
assert con.execute("SELECT COUNT(*) FROM v WHERE x IS NULL").fetchone()[0] == 1
assert con.execute("SELECT NULL + 1 IS NULL, coalesce(NULL, 0), 10 / nullif(0, 0) IS NULL").fetchone() == (True, 0, True)
# NOT IN with a NULL in the list matches nothing -- prefer NOT EXISTS
assert con.execute("SELECT COUNT(*) FROM (VALUES (1),(2)) a(k) WHERE k NOT IN (SELECT x FROM v)").fetchone()[0] == 0
assert con.execute("SELECT COUNT(*) FROM (VALUES (1),(2)) a(k) "
                   "WHERE NOT EXISTS (SELECT 1 FROM v WHERE v.x = a.k)").fetchone()[0] == 2
```

The `NOT IN` / `NOT EXISTS` case follows from the comparison rule SQLDA states. It's our worked consequence; the book doesn't give this example.

## 3. Duplicates and dedup

**Where duplicates come from** [SQLDA ch2 §Detecting Duplicates, §Deduplication with GROUP BY and DISTINCT; ASQL ch2 §Misusing DISTINCT or UNION]
- Manual entry, double-firing tracking events, steps that re-run, and **hidden many-to-many joins**.
- Check for them *as you go*: group by the supposed key and look for `count > 1`.

**DISTINCT and UNION**
- Don't sprinkle `DISTINCT` to hide join fan-out. It masks a missing join condition and adds a sort.
- **`UNION` removes duplicates** (an implicit sort or compare). **`UNION ALL`** just appends. Use it when the sets are disjoint or duplicates are fine.

```python
import duckdb

con = duckdb.connect()
con.execute("CREATE TABLE customers AS SELECT * FROM (VALUES (1, 'Ann'), (2, 'Bo')) t(id, name)")
con.execute("CREATE TABLE addresses AS SELECT * FROM (VALUES (1, 'home'), (1, 'work'), (2, 'home')) t(cust_id, kind)")
con.execute("CREATE TABLE orders AS SELECT * FROM (VALUES (1, 100), (2, 50)) t(cust_id, amt)")
fanned = con.execute("""SELECT SUM(o.amt) FROM orders o JOIN customers c ON c.id = o.cust_id
                        JOIN addresses a ON a.cust_id = c.id""").fetchone()[0]
assert fanned == 250                                     # Ann's 100 counted twice
dupes = con.execute("""SELECT o.cust_id, COUNT(*) FROM orders o JOIN addresses a USING (cust_id)
                       GROUP BY 1 HAVING COUNT(*) > 1""").fetchall()
assert dupes == [(1, 2)]                                 # the duplicate check exposes the grain break
assert con.execute("SELECT COUNT(*) FROM (SELECT 1 UNION SELECT 1)").fetchone()[0] == 1
assert con.execute("SELECT COUNT(*) FROM (SELECT 1 UNION ALL SELECT 1)").fetchone()[0] == 2
```

## 4. Window functions and time series

**Window frames** [ASQL ch2 §Advanced Window Functions for Analytic Queries; SQLDA ch3 §Percent of Total Calculations, §Calculating Rolling Time Windows, §Rolling Time Windows with Sparse Data, §Calculating Cumulative Values, §Period-over-Period Comparisons]
- A frame like `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` gives a **running total**.
- Use `LAG` for period-over-period comparisons such as month-over-month.
- For percent of total, divide by a windowed `SUM` over the partition.

**Sparse data breaks rolling windows.** If an item has **no row** in the reporting period, a self-join or window query leaves it out. SQLDA's fix: drive the query from a **date dimension** (one row per date) and left-join the facts to it.

```python
import duckdb

con = duckdb.connect()
con.execute("""CREATE TABLE sales AS SELECT * FROM (VALUES
  ('shoe_a', DATE '2025-01-01', 10), ('shoe_a', DATE '2025-02-01', 20), ('shoe_a', DATE '2025-03-01', 30),
  ('shoe_b', DATE '2025-01-01', 5),  ('shoe_b', DATE '2025-02-01', 5)) t(item, month, amt)""")   # b out of stock in March
rows = con.execute("""SELECT item, month, SUM(amt) OVER (PARTITION BY item ORDER BY month
                        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
                        amt - LAG(amt) OVER (PARTITION BY item ORDER BY month) AS mom,
                        amt / SUM(amt) OVER (PARTITION BY month) AS pct_of_month
                      FROM sales WHERE item = 'shoe_a' ORDER BY month""").fetchall()
assert [r[2] for r in rows] == [10, 30, 60] and [r[3] for r in rows] == [None, 10, 10]

# rolling 3-month total "as of March": the window query silently drops shoe_b
naive = con.execute("""SELECT item FROM (SELECT item, month, SUM(amt) OVER (PARTITION BY item ORDER BY month
                         RANGE BETWEEN INTERVAL 2 MONTH PRECEDING AND CURRENT ROW) r FROM sales)
                       WHERE month = DATE '2025-03-01' ORDER BY item""").fetchall()
assert naive == [("shoe_a",)]
# date dimension x items, then join the facts: every item gets a March row
fixed = con.execute("""WITH months AS (SELECT DATE '2025-01-01' + INTERVAL (m) MONTH AS month FROM range(3) t(m)),
                       grid AS (SELECT DISTINCT item, months.month FROM sales, months)
                       SELECT g.item, SUM(s.amt) FROM grid g LEFT JOIN sales s
                         ON s.item = g.item AND s.month BETWEEN g.month - INTERVAL 2 MONTH AND g.month
                       WHERE g.month = DATE '2025-03-01' GROUP BY 1 ORDER BY 1""").fetchall()
assert fixed == [("shoe_a", 60), ("shoe_b", 10)]
```

## 5. Recursive CTEs

**How they run** [ASQL ch2 §Recursive CTEs for Hierarchical and Iterative Queries]
- An **anchor** query plus a **recursive member** that references the CTE, joined by `UNION ALL`.
- It repeats until an iteration adds **no new rows**.
- Use it for hierarchies of unknown depth (org charts, category trees) or for iteration.

Ragged hierarchy and pathstring example: [[11-data-modelling]] §7.

```python
import duckdb

con = duckdb.connect()
# iterative use: generate a calendar (a small date dimension) without a helper table
n = con.execute("""WITH RECURSIVE d(day) AS (
                     SELECT DATE '2025-01-01'
                     UNION ALL
                     SELECT day + 1 FROM d WHERE day < DATE '2025-01-31')
                   SELECT COUNT(*), MAX(day) FROM d""").fetchone()
assert n[0] == 31 and str(n[1]) == "2025-01-31"            # stops when no new row is produced
```

## 6. Shaping: pivot, unpivot, grouping sets

**Pivot and unpivot** [SQLDA ch2 §Pivoting with CASE Statements, §Unpivoting with UNION Statements, §pivot and unpivot Functions; SQLDA ch8 §grouping sets]
- **Pivot** portably with `SUM(CASE WHEN … THEN … END)`.
- **Unpivot** portably with `UNION ALL`.
- Some engines have `PIVOT`/`UNPIVOT` functions.

**Grouping sets**
- **`GROUPING SETS` / `CUBE` / `ROLLUP`** compute several subtotal levels in one pass instead of a UNION of GROUP BYs.
- SQLDA notes Redshift lacks them and MySQL has only `ROLLUP`, as of 2021.

```python
import duckdb

con = duckdb.connect()
con.execute("""CREATE TABLE gs AS SELECT * FROM (VALUES
  ('PS', 'Action', 10), ('PS', 'Sports', 5), ('XB', 'Action', 7)) t(platform, genre, sales)""")
pivot = con.execute("""SELECT platform, SUM(CASE WHEN genre='Action' THEN sales ELSE 0 END) action,
                              SUM(CASE WHEN genre='Sports' THEN sales ELSE 0 END) sports
                       FROM gs GROUP BY 1 ORDER BY 1""").fetchall()
assert pivot == [("PS", 10, 5), ("XB", 7, 0)]
sets = con.execute("""SELECT platform, genre, SUM(sales) FROM gs
                      GROUP BY GROUPING SETS ((platform), (genre), ()) ORDER BY 1 NULLS LAST, 2 NULLS LAST""").fetchall()
assert (None, None, 22) in sets and ("PS", None, 15) in sets and (None, "Action", 17) in sets
```

## 7. Performance anti-patterns

**ASQL's list** [ASQL ch2 §Avoiding Common SQL Anti-Patterns, §Query Planning and Cost-Based Optimization, §Query Rewriting, Caching, and Materialized Views; SQLDA ch2 §How Not to Kill Your Database: LIMIT and Sampling]
- Using `SELECT *` when you need a few columns.
- **Filtering late.** Filter early so joins and aggregations see fewer rows.
- Missing indexes on filter or join columns. That applies to OLTP engines; warehouses rely on pruning and clustering instead, see [[13-snowflake]] §5.
- Leading-wildcard `LIKE` without full-text search.
- **RBAR** (row-by-agonizing-row): looping single-row statements from application code instead of one set-based statement.
- Not using prepared statements.
- Giant transactions: batch and commit in chunks unless you need all-or-nothing.
- Ignoring `EXPLAIN` / `EXPLAIN ANALYZE`.
- Stale statistics.

**While exploring.** Use `LIMIT` and sampling so you don't overload the database.

```python
import duckdb

con = duckdb.connect()
con.execute("CREATE TABLE products AS SELECT range AS id, 10.0 AS price FROM range(1000)")
ids = list(range(0, 1000, 2))
for i in ids[:5]:                                           # RBAR: one statement per row (shown on 5 rows)
    con.execute("UPDATE products SET price = price * 1.1 WHERE id = ?", [i])
con.execute("UPDATE products SET price = price * 1.1 WHERE id IN (SELECT unnest(?::BIGINT[])) AND id > 8", [ids])
assert con.execute("SELECT COUNT(*) FROM products WHERE price > 10").fetchone()[0] == 500   # set-based: one statement
plan = con.execute("EXPLAIN SELECT id FROM products WHERE id < 10").fetchall()
assert any("FILTER" in str(r).upper() or "SCAN" in str(r).upper() for r in plan)          # read the plan first
```
