---
topic: "Data modelling (dimensional, normalization, Data Vault)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Code blocks run on DuckDB as a stand-in SQL engine:
  they check the modelling techniques themselves (surrogate keys, SCD types,
  additivity, role-playing, factless coverage, Data Vault hash keys, recursive
  hierarchies), not any one warehouse. Snowflake-specific syntax the book uses
  (dynamic tables, streams, CONNECT BY) is named but not executed.
sources:
  DWT: "Ralph Kimball & Margy Ross, The Data Warehouse Toolkit, 3rd ed. (Wiley, 2013). https://learning.oreilly.com/library/view/-/9781118530801/"
  DMS: "Serge Gershkovich, Data Modeling with Snowflake, 2nd ed. (Packt, 2025). https://learning.oreilly.com/library/view/-/9781837028030/"
---

# Data modelling

How to shape warehouse data: normal forms, dimensional design, fact and dimension patterns, slowly changing dimensions and Data Vault.

## 1. Four kinds of model

**The four modelling types** [DMS ch2 §Conceptual, §Logical, §Physical modeling, §Transformational]
- **Conceptual**: business entities and their relationships. It should describe the business as well as the database.
- **Logical**: adds attributes, keys and relationship cardinality. Many textbooks merge it with conceptual; DMS separates them by the flow of design work.
- **Physical**: actual tables, types and constraints on a specific platform.
- **Transformational**: models built with `SELECT` over data that already exists. Normal in warehouses, rare in transactional systems.

## 2. Normalization and its trade-offs

**Normal forms** [DMS ch10 §Data anomalies, §1NF, §2NF, §3NF, §Data models on a spectrum of normalization]
- Normalization fights **redundancy** and **dependency**, which cause update, insertion, deletion and domain anomalies.
- **1NF**: unique records, one value per cell.
- **2NF**: no attribute depends on only *part* of a candidate key.
- **3NF**: no **transitive** dependencies, where a non-key column depends on another non-key column (e.g. label → label country).
- Higher normal forms mean less redundancy, but **more tables and complexity**. Data Vault, 3NF, snowflake and star schemas sit at different points on that spectrum.

```python
import duckdb

con = duckdb.connect()
# Denormalized: label_country depends on label (transitive dependency) -> update anomaly
con.execute("""CREATE TABLE albums AS SELECT * FROM (VALUES
  ('Album A', 'Label X', 'UK'), ('Album B', 'Label X', 'UK'), ('Album C', 'Label Y', 'US'))
  t(album, label, label_country)""")
con.execute("UPDATE albums SET label_country = 'IE' WHERE album = 'Album A'")   # forgot Album B
assert con.execute("SELECT COUNT(DISTINCT label_country) FROM albums WHERE label = 'Label X'").fetchone()[0] == 2

# 3NF: move the dependency into its own table; one update fixes every album
con.execute("CREATE TABLE labels AS SELECT DISTINCT label, 'UK' AS label_country FROM albums WHERE label='Label X' "
            "UNION ALL SELECT 'Label Y', 'US'")
con.execute("CREATE TABLE albums_3nf AS SELECT album, label FROM albums")
con.execute("UPDATE labels SET label_country = 'IE' WHERE label = 'Label X'")
rows = con.execute("SELECT DISTINCT l.label_country FROM albums_3nf a JOIN labels l USING (label) "
                   "WHERE label = 'Label X'").fetchall()
assert rows == [("IE",)]
```

## 3. Dimensional modelling: the four-step design

**The four steps** [DWT ch2 §Four-Step Dimensional Design Process, §Grain, §Dimensions for Descriptive Context, §Facts for Measurements; DWT ch18]
1. Pick the **business process**.
2. Declare the **grain**: exactly what one fact row means. The grain is "a binding contract", declared *before* choosing dimensions or facts. Prefer **atomic** grain, the lowest level captured, because it survives unpredictable questions.
3. Identify the **dimensions**: descriptive context.
4. Identify the **facts**: numeric measurements consistent with the grain.

**Process.** Run collaborative workshops with business representatives, profile the data, and keep the **bus matrix** up to date. [DWT ch18 §Design the Dimensional Model, §Maintain Updated Bus Matrix]

**Additivity** [DWT ch2 §Additive, Semi-Additive, Non-Additive Facts]
- **Additive** facts sum across every dimension.
- **Semi-additive** facts, such as balances, sum across everything **except time**.
- **Non-additive** facts, such as ratios: store the additive parts and compute the ratio at query time.

**Surrogate keys** [DWT ch2 §Dimension Surrogate Keys, §Degenerate Dimensions, §Role-Playing Dimensions, §Junk Dimensions]
- Use meaningless integer keys assigned in sequence, not source natural keys. A tracked dimension has several rows per natural key, and different sources may disagree.
- **Degenerate dimension**: a key with no dimension table, kept in the fact table (e.g. invoice number on line-item facts).

**Role-playing dimensions.** One dimension used in several roles, e.g. order date and ship date, through **separate views with distinct column names**.

**Junk dimension.** Bundles low-cardinality flags, holding only the **combinations that actually occur**.

```python
import duckdb

con = duckdb.connect()
con.execute("CREATE TABLE dim_date AS SELECT * FROM (VALUES (20250101, DATE '2025-01-01'), "
            "(20250102, DATE '2025-01-02'), (20250105, DATE '2025-01-05')) t(date_key, full_date)")
# role-playing: separate views with unique column names
con.execute("CREATE VIEW dim_order_date AS SELECT date_key AS order_date_key, full_date AS order_date FROM dim_date")
con.execute("CREATE VIEW dim_ship_date  AS SELECT date_key AS ship_date_key,  full_date AS ship_date  FROM dim_date")
con.execute("""CREATE TABLE fct_order_line AS SELECT * FROM (VALUES
   ('INV-1', 1, 20250101, 20250102, 2, 10.0),
   ('INV-1', 2, 20250101, 20250105, 1, 5.0)) t(invoice_no, line_no, order_date_key, ship_date_key, qty, amount)""")
rows = con.execute("""SELECT f.invoice_no, f.line_no, o.order_date, s.ship_date, s.ship_date - o.order_date AS days
                      FROM fct_order_line f JOIN dim_order_date o USING (order_date_key)
                      JOIN dim_ship_date s USING (ship_date_key) ORDER BY line_no""").fetchall()
assert [r[4] for r in rows] == [1, 4]          # invoice_no is a degenerate dimension on the fact

# semi-additive: account balances add across accounts but NOT across days
con.execute("CREATE TABLE fct_balance AS SELECT * FROM (VALUES "
            "(20250101,'A',100),(20250101,'B',50),(20250102,'A',100),(20250102,'B',70)) t(date_key, acct, balance)")
assert con.execute("SELECT SUM(balance) FROM fct_balance WHERE date_key = 20250102").fetchone()[0] == 170
wrong = con.execute("SELECT SUM(balance) FROM fct_balance WHERE acct = 'A'").fetchone()[0]
right = con.execute("SELECT balance FROM fct_balance WHERE acct = 'A' ORDER BY date_key DESC LIMIT 1").fetchone()[0]
assert (wrong, right) == (200, 100)            # summing over time double counts

# non-additive: store the additive components (cost, revenue), compute the ratio last
con.execute("CREATE TABLE fct_sales AS SELECT * FROM (VALUES (90.0, 100.0), (1.0, 1000.0)) t(cost, revenue)")
avg_of_ratios = con.execute("SELECT AVG(cost / revenue) FROM fct_sales").fetchone()[0]
ratio_of_sums = con.execute("SELECT SUM(cost) / SUM(revenue) FROM fct_sales").fetchone()[0]
assert round(avg_of_ratios, 4) == 0.4505      # misleading: averages two very different-sized sales
assert round(ratio_of_sums, 4) == 0.0827      # true overall cost ratio = 91 / 1100
```

## 4. Fact table types

**The three main types** [DWT ch2 §Transaction Fact Tables, §Periodic Snapshot Fact Tables, §Accumulating Snapshot Fact Tables, §Factless Fact Tables]
- **Transaction**: one row per measurement event. Rows exist only when something happens, and it's the most expressive type.
- **Periodic snapshot**: one row per period (day, month). **Uniformly dense**: a row is written even with no activity, with zero or null facts.
- **Accumulating snapshot**: one row per pipeline instance, e.g. an order line. It has a **date key for each milestone**, and the row is **updated** as the process moves along.

**Factless fact tables**
- Record events with no measures, e.g. attendance.
- Answer "**what didn't happen**" with a **coverage** table of all possibilities minus an activity table.

```python
import duckdb

con = duckdb.connect()
# coverage: products that were on promotion; activity: products that sold
con.execute("CREATE TABLE fct_promo_coverage AS SELECT * FROM (VALUES (1,'P1'),(1,'P2'),(1,'P3')) t(day, product)")
con.execute("CREATE TABLE fct_sales_activity AS SELECT * FROM (VALUES (1,'P1'),(1,'P3')) t(day, product)")
unsold = con.execute("SELECT product FROM fct_promo_coverage EXCEPT SELECT product FROM fct_sales_activity").fetchall()
assert unsold == [("P2",)]                     # promoted but did not sell

# accumulating snapshot: the same row is revisited as milestones complete
con.execute("CREATE TABLE fct_order_pipeline (order_id INT, ordered DATE, shipped DATE, delivered DATE)")
con.execute("INSERT INTO fct_order_pipeline VALUES (1, DATE '2025-01-01', NULL, NULL)")
con.execute("UPDATE fct_order_pipeline SET shipped = DATE '2025-01-03' WHERE order_id = 1")
con.execute("UPDATE fct_order_pipeline SET delivered = DATE '2025-01-06' WHERE order_id = 1")
assert con.execute("SELECT COUNT(*), MAX(delivered - ordered) FROM fct_order_pipeline").fetchone() == (1, 5)
```

## 5. Slowly changing dimensions (SCD)

**The types** [DWT ch2 §Type 0 … §Type 7; DMS ch14 §SCD types, §Recipes for maintaining SCDs in Snowflake, §Creating a dynamic Type 2 dimension]
- **Type 0**: keep the original value.
- **Type 1**: overwrite, so no history.
- **Type 2**: add a new row with a **new surrogate key**. Add at least **effective date, expiration date and a current-row indicator**. Facts point to the version that was valid when they happened.
- **Type 3**: add a "prior value" column.
- **Type 4**: split rapidly changing attributes into a **mini-dimension**, with both keys on the fact.
- **Type 5**: mini-dimension plus a Type 1 outrigger.
- **Type 6**: Type 2 rows **plus** Type 1 "current" copies of the attributes, overwritten on every row of the member.
- **Type 7**: put **both** the durable key and the surrogate key on the fact, for as-is reporting (join on the durable key to the current row) or as-was reporting (join on the surrogate key).

**DMS's Snowflake recipes**
- Type 1 with `MERGE`.
- Type 2 with streams.
- A "dynamic" Type 2 written as **one `SELECT` with window functions** over the change history (`ROW_NUMBER`/`LEAD` partitioned by the business key, ordered by load time), maintained as a dynamic table.

dbt snapshots implement Type 2 for you; see [[10-dbt]] §4.

```python
import duckdb

con = duckdb.connect()
# change history for one customer (business key 100), as loaded from source
con.execute("""CREATE TABLE src_customer_history AS SELECT * FROM (VALUES
  (100, 'Basic',   TIMESTAMP '2025-01-01'), (100, 'Premium', TIMESTAMP '2025-03-01'),
  (200, 'Basic',   TIMESTAMP '2025-02-01')) t(customer_id, tier, ldts)""")
# window-function Type 2, in the spirit of DMS ch14 "dynamic Type 2"
con.execute("""CREATE VIEW dim_customer AS
  SELECT ROW_NUMBER() OVER (ORDER BY customer_id, ldts)                        AS customer_sk,
         customer_id,                                                          -- durable key
         tier,
         ldts                                                                  AS valid_from,
         COALESCE(LEAD(ldts) OVER w, TIMESTAMP '9999-12-31')                   AS valid_to,
         LEAD(ldts) OVER w IS NULL                                             AS is_current,
         LAST_VALUE(tier) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS current_tier  -- Type 6 column
  FROM src_customer_history WINDOW w AS (PARTITION BY customer_id ORDER BY ldts)""")
rows = con.execute("SELECT customer_sk, customer_id, tier, is_current, current_tier FROM dim_customer "
                   "WHERE customer_id = 100 ORDER BY valid_from").fetchall()
assert rows == [(1, 100, "Basic", False, "Premium"), (2, 100, "Premium", True, "Premium")]

# facts look up the surrogate key valid at the event time (as-was) ...
con.execute("CREATE TABLE sales AS SELECT * FROM (VALUES (100, TIMESTAMP '2025-02-15', 50), "
            "(100, TIMESTAMP '2025-03-15', 70)) t(customer_id, sold_at, amount)")
as_was = con.execute("""SELECT d.tier, SUM(amount) FROM sales s JOIN dim_customer d
                        ON s.customer_id = d.customer_id AND s.sold_at >= d.valid_from AND s.sold_at < d.valid_to
                        GROUP BY 1 ORDER BY 1""").fetchall()
assert as_was == [("Basic", 50), ("Premium", 70)]
# ... or report everything by today's value via the durable key + current row (Type 7 / as-is)
as_is = con.execute("""SELECT d.tier, SUM(amount) FROM sales s JOIN dim_customer d
                       ON s.customer_id = d.customer_id AND d.is_current GROUP BY 1""").fetchall()
assert as_is == [("Premium", 120)]
```

## 6. Integration: conformed dimensions and the bus matrix

**Conformed dimensions** [DWT ch2 §Conformed Dimensions, §Shrunken Dimensions, §Drilling Across, §Enterprise Data Warehouse Bus Matrix; DWT ch1 §Kimball's DW/BI Architecture, §Hub-and-Spoke Corporate Information Factory Inmon Architecture]
- Dimensions **conform** when they share column names and domain values. Reports can then **drill across** several fact tables, aligning on the conformed attribute.
- **Shrunken dimensions** are conformed subsets, e.g. month instead of day.

**The bus matrix**
- Rows are business processes, columns are dimensions.
- Use it to design, communicate, and prioritize delivery **one row (process) at a time**.

**Architectures.** Kimball's bus architecture, versus Inmon's hub-and-spoke Corporate Information Factory (a normalized EDW feeding marts), versus hybrids.

**Kimball's five myths.** Dimensional models aren't only for summaries, aren't departmental, do scale, aren't only for predictable questions, and can be integrated. [DWT ch1 §Dimensional Modeling Myths]

## 7. Other dimension techniques

**Late-arriving dimensions** [DWT ch2 §Late Arriving Dimensions, §Multivalued Dimensions and Bridge Tables, §Audit Dimensions; DWT ch2 §Fixed Depth Positional Hierarchies, §Ragged/Variable Depth Hierarchies…; DMS ch17 §Recursively navigating a ragged hierarchy]
- When a fact arrives before its dimension row, create a placeholder row holding the unresolved natural key and "unknown" attributes. Fill it in when the context arrives.

**Bridge tables.** Model **multivalued** dimensions, e.g. several diagnoses per treatment, with one bridge row per member of a group.

**Hierarchies**
- **Fixed-depth** hierarchies flatten into columns.
- **Ragged** (variable-depth) hierarchies need recursion. Snowflake uses `CONNECT BY` (DMS); standard SQL uses `WITH RECURSIVE`. Kimball also suggests pathstring attributes or bridge tables.

```python
import duckdb

con = duckdb.connect()
con.execute("""CREATE TABLE crew AS SELECT * FROM (VALUES
  (1, 'Captain', NULL), (2, 'First Mate', 1), (3, 'Bosun', 2), (4, 'Gunner', 2), (5, 'Cook', 1))
  t(id, role, reports_to)""")
rows = con.execute("""WITH RECURSIVE chain AS (
        SELECT id, role, 1 AS depth, role AS path FROM crew WHERE reports_to IS NULL
        UNION ALL
        SELECT c.id, c.role, chain.depth + 1, chain.path || ' > ' || c.role
        FROM crew c JOIN chain ON c.reports_to = chain.id)
      SELECT role, depth, path FROM chain ORDER BY path""").fetchall()
assert ("Bosun", 3, "Captain > First Mate > Bosun") in rows     # pathstring attribute
assert max(r[1] for r in rows) == 3 and ("Cook", 2, "Captain > Cook") in rows   # ragged depths
```

## 8. Data Vault 2.0

**Building blocks** [DMS ch18 §Demystifying Data Vault 2.0, §Hubs, §Links, §Satellites, §Loading with multi-table inserts, §Modeling the data marts]
- **Hub**: one per business entity. Holds the **business key** (a meaningful natural key, not a source surrogate), a **hash key** PK, load date and record source.
- **Link**: the relationship between two or more hubs. A hash of the combined business keys plus the hub hash keys. It's like a **fact table without facts**.
- **Satellite**: descriptive attributes and their history, keyed by the hub or link hash key plus load date. Includes a **hash diff** of all attributes, so a change is found by comparing one column.
- All tables are **insert-only**.

**Consumption.** Star or snowflake data marts are built **on top of** the raw vault for querying.

```python
import hashlib, duckdb

def hk(*parts):                                   # hash key / hash diff (MD5, as DMS allows)
    return hashlib.md5("||".join(str(p).strip().upper() for p in parts).encode()).hexdigest()

con = duckdb.connect()
con.execute("CREATE TABLE hub_customer (hub_customer_hk VARCHAR PRIMARY KEY, customer_bk VARCHAR, load_dts TIMESTAMP, rec_src VARCHAR)")
con.execute("CREATE TABLE sat_customer_sys1 (hub_customer_hk VARCHAR, load_dts TIMESTAMP, hash_diff VARCHAR, "
            "name VARCHAR, tier VARCHAR, PRIMARY KEY (hub_customer_hk, load_dts))")

def load(batch, ts):
    for bk, name, tier in batch:
        h = hk(bk)
        con.execute("INSERT INTO hub_customer SELECT ?, ?, ?, 'sys1' WHERE NOT EXISTS "
                    "(SELECT 1 FROM hub_customer WHERE hub_customer_hk = ?)", [h, bk, ts, h])
        diff = hk(name, tier)
        latest = con.execute("SELECT hash_diff FROM sat_customer_sys1 WHERE hub_customer_hk = ? "
                             "ORDER BY load_dts DESC LIMIT 1", [h]).fetchone()
        if latest is None or latest[0] != diff:   # insert-only: new sat row only on change
            con.execute("INSERT INTO sat_customer_sys1 VALUES (?, ?, ?, ?, ?)", [h, ts, diff, name, tier])

load([("C-1", "Ann", "Basic"), ("C-2", "Bo", "Basic")], "2025-01-01")
load([("C-1", "Ann", "Basic"), ("C-2", "Bo", "Gold")], "2025-02-01")       # only C-2 changed
assert con.execute("SELECT COUNT(*) FROM hub_customer").fetchone()[0] == 2
assert con.execute("SELECT COUNT(*) FROM sat_customer_sys1").fetchone()[0] == 3
assert hk(" c-1 ") == hk("C-1")                   # normalize business keys before hashing
```

## 9. Modern context

**Modern patterns** [DMS ch18 §Diving into data lakes, §Discovering Data Mesh, §Data modeling in the dawn of AI; DWT ch21]
- Data lakes and **data mesh** don't remove the need for modelling.
- Mesh needs business-led domains, governance guidelines, data quality and a culture of sharing.
- DMS argues that well-modelled, well-described data matters more once AI tools consume it. See the semantic-layer points in [[08-ai-for-data-engineering]] §5.
