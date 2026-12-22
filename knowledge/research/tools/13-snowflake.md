---
topic: "Snowflake (platform, pipelines, performance, security)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Snowflake is a hosted service and none of the SQL here
  was run against it; Snowflake SQL is shown in text blocks. Loading data
  from Python (connector, write_pandas, COPY, MERGE, warehouse billing) is
  covered and verified in [[04-snowflake-loading]]. The one Python block
  models stream consumption exactly as the Cookbook recipe narrates it; it is
  a model, not Snowflake.
sources:
  ADVSF: "Muhammad Fasih Ullah, Advanced Snowflake (O'Reilly, 2025). https://learning.oreilly.com/library/view/-/9781098170202/"
  SFCB: "Keith Belanger & Hamid Mahmood Qureshi, Snowflake Cookbook, 2nd ed. (Packt, 2026). https://learning.oreilly.com/library/view/-/9781806384778/"
  SFDE: "Maja Ferle, Snowflake Data Engineering (Manning, 2024). https://learning.oreilly.com/library/view/-/9781633436855/"
---

# Snowflake

Snowflake separates storage from compute. Covered here: objects, streams and tasks, Time Travel, performance tuning and security.

## 1. Architecture

**Layers** [ADVSF ch2 §Storage Layer, §Compute Layer, §Cloud Services Layer, §Cloud-Agnostic Layer, §Compression and Micro-Partitions]
- **Storage**: hybrid columnar storage in **micro-partitions**, each 50–500 MB of uncompressed data, managed automatically.
- **Compute**: **virtual warehouses**, separate from storage so workloads are isolated. Each scales independently.
- **Cloud services**: metadata, security and access checks, optimization, and query parsing and planning *before* the warehouse runs anything.
- **Cloud-agnostic**: runs on AWS, GCP or Azure.

**Pruning.** Cloud services keep **per-micro-partition metadata** (min, max, count, distinct values) and use it to **skip partitions** at planning time.

**Warehouse types.** Standard, and **Snowpark-optimized** for memory-heavy Snowpark and ML work. [ADVSF ch2 §Standard Virtual Warehouses, §Snowpark-Optimized Warehouses]

## 2. Objects a data engineer uses

**Objects** [ADVSF ch2 §Snowflake Objects … §Application]
- Databases and schemas.
- Tables:
  - permanent, transient and temporary
  - **dynamic** tables
  - **hybrid** tables (Unistore)
  - **Iceberg** tables
- Views, **secure views** and **materialized views**.
- UDFs (scalar, aggregate, external) and stored procedures.
- **Shares** for secure data sharing.
- **Streams**, **tasks**, **stages** (internal user, table and named stages; external stages) and **pipes** (Snowpipe).

**Dynamic tables**
- Defined by a query. Snowflake refreshes them on a schedule or when downstream needs require it, **incrementally or fully**, using change data from the sources.
- Pipelines become declarative SQL. [ADVSF ch2 §Dynamic tables]

**Git integration.** Objects can be managed with Git integration. [SFCB ch2 §Integrating Snowflake with Git]

## 3. Change processing: streams and tasks

**Streams** [SFCB ch4 §Exploring the concept of streams…, §Combining the concepts of streams and tasks…, §Creating and scheduling a task, §Connecting pipelines through a task tree, §Querying and viewing task history; ADVSF ch2 §Streams, §Tasks]
- A stream records **changes** to a table, not a copy of the data.
- **DEFAULT** mode tracks inserts, updates and deletes. **`APPEND_ONLY = TRUE`** tracks inserts only.
- Rows carry `METADATA$ACTION`. **An update shows up as a DELETE plus an INSERT**, so consumers that handle deletes need extra logic.
- Once a DML statement consumes the stream, those changes are **gone from it**. The next read sees only newer changes.

**Tasks**
- Run SQL, a stored procedure or scripting, on a schedule.
- Chain them into a **task tree**: a **root** task has the schedule, and child tasks run `AFTER` their parent.
- **Tasks are created suspended.** You must `ALTER TASK … RESUME`, children included.
- Check runs in the task history.

**Pattern.** Stream + task = scheduled processing of **only changed data**.

SCD Type 2 recipes built on streams: see [[11-data-modelling]] §5.

```text
-- SFCB ch4 (Snowflake SQL, not executed here)
CREATE STREAM customer_changes ON TABLE customer_staging APPEND_ONLY = TRUE;
CREATE TASK process_new_customers WAREHOUSE = COMPUTE_WH SCHEDULE = '10 MINUTE'
AS INSERT INTO customer SELECT id, name, state, country FROM customer_changes
   WHERE metadata$action = 'INSERT';
ALTER TASK process_new_customers RESUME;          -- tasks start suspended
```

```python
# Model of the stream behaviour narrated in SFCB ch4 §Exploring the concept of streams
class Stream:
    def __init__(self, append_only=False):
        self.append_only, self.pending = append_only, []
    def on_insert(self, row):
        self.pending.append(("INSERT", row))
    def on_update(self, old, new):
        if not self.append_only:                     # update = DELETE + INSERT
            self.pending += [("DELETE", old), ("INSERT", new)]
    def consume(self):                               # a DML statement reading the stream advances it
        rows, self.pending = self.pending, []
        return rows

s = Stream()
s.on_insert({"id": 1, "name": "Jane Doe"}); s.on_insert({"id": 2, "name": "Alpha"})
assert [a for a, _ in s.consume()] == ["INSERT", "INSERT"]
assert s.consume() == []                             # already processed -> zero rows
s.on_update({"id": 1, "name": "Jane Doe"}, {"id": 1, "name": "John Smith"})
assert [a for a, _ in s.consume()] == ["DELETE", "INSERT"]

ao = Stream(append_only=True)
ao.on_update({"id": 1}, {"id": 1, "x": 2})
assert ao.consume() == []                            # APPEND_ONLY ignores updates
```

## 4. Time Travel, Fail-safe, cloning

**Time Travel** [ADVSF ch2 §Time Travel, §Zero-Copy Clone; SFCB ch8; SFCB ch6 §Identifying and reducing unnecessary Fail-safe and Time Travel storage usage]
- Query or restore data as it was: `AT (TIMESTAMP => …)` and related syntax.
- Restore dropped tables, schemas and databases with **`UNDROP`**.
- Default retention is **1 day**, up to **90 days on Enterprise Edition**, set per database, schema or table. Longer retention costs storage.

**Fail-safe**
- After Time Travel expires, data enters **Fail-safe for 7 days**: Snowflake-managed disaster recovery that you can't query yourself.
- This applies **even when Time Travel retention is 0**.

**Table types and storage cost**
- **Permanent** tables (the default) have Time Travel and Fail-safe.
- For staging or scratch data, use **transient** or temporary tables to avoid Fail-safe storage.
- The Cookbook is inconsistent on transient tables: one passage says Time Travel and Fail-safe are both disabled, another says transient tables support Time Travel but have no Fail-safe. Both agree there's **no Fail-safe**.
- To find waste, look for tables with large Time-Travel or Fail-safe bytes but few active bytes.

**Zero-copy clone**
- The clone points at the same storage. You pay only for data that later changes.
- Useful for dev and test environments and for debugging "as of" a point, combined with Time Travel.

## 5. Performance and cost

**Diagnosing slow queries** [SFCB ch6 §Identifying query plans and bottlenecks, §Reviewing query plans to modify table clustering, §Optimizing virtual warehouse scale, §Optimizing warehouse generations and Query Acceleration Service (QAS), §Projections in Snowflake for performance]
- Use the **query profile**. "Partitions scanned ≈ partitions total" means **no pruning**. Consider a **clustering key** on the filter column, e.g. `TXN_DATE`.

**Warehouse sizing decision**
- **Queued queries** mean you've hit concurrency limits. **Scale out** with a **multi-cluster** warehouse (`MIN_CLUSTER_COUNT`/`MAX_CLUSTER_COUNT`, `SCALING_POLICY = STANDARD`).
- **Bytes spilled** to local, or worse remote, storage means not enough memory. **Scale up** to a larger size.

**Other features**
- Query Acceleration Service.
- Newer warehouse generations.

**Billing.** Per-second, with a 60 s minimum; credits double per size step. See [[04-snowflake-loading]] 4.7.

```text
-- SFCB ch6: scale out for concurrency (Snowflake SQL, not executed here)
ALTER WAREHOUSE wh_scale_test SET MIN_CLUSTER_COUNT = 1 MAX_CLUSTER_COUNT = 3 SCALING_POLICY = STANDARD;
```

## 6. Security and governance

**Roles** [SFCB ch5 §Setting up custom roles…, §Safeguarding the ACCOUNTADMIN role…, §Implementing column-level security with masking policies, §Implementing row-level security with row access policies, §Classifying and tagging sensitive data, §Setting up development, testing, pre-production, and production database hierarchies and roles]
- Build a **custom role hierarchy** under the system roles.
- Give users sensible **default roles**.
- Separate user management from security administration.
- Keep **ACCOUNTADMIN** to a few protected users.

**Data protection**
- **Masking policies** for column-level security.
- **Row access policies** for row-level security.
- Both are managed by a security role through grants such as `CREATE MASKING POLICY ON SCHEMA … TO ROLE SECURITYADMIN`.
- Classify and tag sensitive data.

**Environments.** Separate dev, test, pre-prod and prod databases, each with its own roles.

## 7. Loading data

**Covered elsewhere** [SFDE; see [[04-snowflake-loading]]]
- Stages, `COPY INTO` options and load metadata.
- Snowpipe, `write_pandas`, `MERGE`, key-pair authentication.
- Warehouse economics.
- That note's examples are verified against the connector source and local engines.
