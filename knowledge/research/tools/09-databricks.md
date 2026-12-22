---
topic: "Databricks (Delta Lake, ingestion, DLT pipelines, Unity Catalog)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Databricks itself (clusters, Auto Loader, DLT, Unity
  Catalog) is a hosted platform and was not run here; those parts are cited.
  Delta Lake table behaviour (transaction log, time travel, MERGE, schema
  enforcement/evolution, OPTIMIZE, VACUUM retention, RESTORE) IS executed
  with the open-source `deltalake` 1.7 package (delta-rs). It implements the
  Delta protocol without Spark, so Databricks-only features are not covered
  by it.
sources:
  DBXSG: "Derar Alhussein, Databricks Certified Data Engineer Associate Study Guide (O'Reilly, 2025). https://learning.oreilly.com/library/view/-/9781098166823/"
  DELTA: "Denny Lee, Tristen Wentling et al., Delta Lake: The Definitive Guide (O'Reilly, 2024). https://learning.oreilly.com/library/view/-/9781098151935/"
  UC: "Kiran Sreekumar & Karthik Subbarao, Data Governance with Unity Catalog on Databricks (O'Reilly, 2025). https://learning.oreilly.com/library/view/-/9781098179625/"
---

# Databricks

Databricks is a lakehouse platform: Delta Lake's transaction log, incremental ingestion, Delta Live Tables pipelines and Unity Catalog governance.

## 1. Platform basics

**Architecture** [DBXSG ch1 §High-Level Architecture of the Databricks Lakehouse, §All-Purpose Clusters, §Job Clusters, §Databricks Pools]
- Two parts: the **control plane**, managed by Databricks and hosting platform services, and the **data plane**, inside your cloud provider environment.

**Cluster types**
- **All-purpose clusters**: interactive notebooks and exploration, created by hand, shareable.
- **Job clusters**: **ephemeral**. Created for a job run and terminated when it ends. The right choice for scheduled production pipelines.
- **Pools**: keep idle instances ready, so clusters start faster.

## 2. Delta Lake: the transaction log is the table

**The transaction log** [DBXSG ch2 §Delta Lake Transaction Log, §Concurrent writes and reads scenario, §Failed writes scenario; DELTA ch1]
- A Delta table = **Parquet data files + `_delta_log/`**, an ordered JSON log with one commit per transaction.
- The log records the operation and **which files were added or removed**. Readers consult the log to find the current file set.

**Readers and writers**
- A reader never sees a half-written file: the file isn't in the log until the commit lands.
- A failed write leaves files that no committed version references.

```python
import json, os, tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from deltalake import DeltaTable, write_deltalake

path = tempfile.mkdtemp()
write_deltalake(path, pa.table({"id": [1, 2, 3], "name": ["a", "b", "c"]}))      # version 0
write_deltalake(path, pa.table({"id": [4], "name": ["d"]}), mode="append")        # version 1

log = sorted(os.listdir(os.path.join(path, "_delta_log")))
assert log[:2] == ["00000000000000000000.json", "00000000000000000001.json"]      # one JSON per commit
actions = [next(iter(json.loads(line))) for line in open(os.path.join(path, "_delta_log", log[1]))]
assert set(actions) == {"commitInfo", "add"}                  # commit metadata + the file it added

assert DeltaTable(path, version=0).to_pyarrow_table().num_rows == 3   # time travel by version
assert DeltaTable(path).to_pyarrow_table().num_rows == 4
```

## 3. DML, schema enforcement and evolution

**MERGE and DML** [DELTA ch3, ch5 §Schema Enforcement and Evolution; DBXSG ch2 §Rolling Back to Previous Versions]
- `MERGE` upserts in one transaction. `DELETE` and `UPDATE` are logged operations.

**Schema**
- **Schema enforcement** rejects writes whose columns don't match the table.
- **Schema evolution** (merge schema) must be requested explicitly.

**Rollback.** `RESTORE` returns the table to an earlier version, as a new commit.

```python
import tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from deltalake import DeltaTable, write_deltalake

path = tempfile.mkdtemp()
write_deltalake(path, pa.table({"id": [1, 2, 3], "name": ["a", "b", "c"]}))
dt = DeltaTable(path)
dt.delete("id = 2")
res = (dt.merge(pa.table({"id": [3, 5], "name": ["C", "e"]}), "t.id = s.id",
                source_alias="s", target_alias="t")
         .when_matched_update_all().when_not_matched_insert_all().execute())
assert (res["num_target_rows_updated"], res["num_target_rows_inserted"]) == (1, 1)
assert sorted(r["id"] for r in DeltaTable(path).to_pyarrow_table().to_pylist()) == [1, 3, 5]

try:                                                     # enforcement: unknown column rejected
    write_deltalake(path, pa.table({"id": [9], "x": [1.0]}), mode="append")
    raise SystemExit("expected schema mismatch")
except Exception as e:
    assert "schema" in type(e).__name__.lower() or "schema" in str(e).lower()
write_deltalake(path, pa.table({"id": [9], "name": ["z"], "x": [1.0]}),
                mode="append", schema_mode="merge")      # evolution: explicit opt-in
dt = DeltaTable(path)
assert [f.name for f in dt.schema().fields] == ["id", "name", "x"]
assert [h["operation"] for h in dt.history()][:3] == ["WRITE", "MERGE", "DELETE"]   # newest first

dt.restore(0)                                            # roll back to version 0 (as a new commit)
assert sorted(r["id"] for r in DeltaTable(path).to_pyarrow_table().to_pylist()) == [1, 2, 3]
```

## 4. Maintenance: OPTIMIZE, Z-order / liquid clustering, VACUUM

**Small files** [DELTA ch5 §Using OPTIMIZE to Fix the Small File Problem, §Z-Order Optimize, §Vacuum; DELTA ch10 §Cluster By, §Autocompaction, §Optimized writes, §Bloom Filter Index; DBXSG ch2 §Z-Order Indexing, §Vacuuming]
- Frequent small appends create many files. **`OPTIMIZE`** compacts them.
- **Z-order** co-locates related values to help data skipping.

**Liquid clustering** (Delta 3.0, `CLUSTER BY`)
- Replaces Hive-style partitioning with better space-filling curves.
- Must be declared **at table creation** and **can't be combined with partitioning**.
- Sets the `clusteringColumns` table property.

**VACUUM**
- Deletes files no longer referenced and **older than the retention threshold**: **7 days by default**. Files you vacuum can no longer be used for time travel.

**Table properties**
- `delta.logRetentionDuration`: default **30 days** of history.
- `delta.deletedFileRetentionDuration`: default **1 week**.

**Deletion vectors** give **merge-on-read** deletes and updates: rows are marked deleted rather than rewritten. [DELTA ch8 §Deletion Vectors]

```python
import tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from deltalake import DeltaTable, write_deltalake

path = tempfile.mkdtemp()
for i in range(4):                                       # four small appends -> four files
    write_deltalake(path, pa.table({"id": [i]}), mode="append")
dt = DeltaTable(path)
assert len(dt.file_uris()) == 4
metrics = dt.optimize.compact()                          # OPTIMIZE (bin-packing)
assert (metrics["numFilesAdded"], metrics["numFilesRemoved"]) == (1, 4)
dt = DeltaTable(path)
assert len(dt.file_uris()) == 1 and dt.to_pyarrow_table().num_rows == 4

assert dt.vacuum(dry_run=True) == []                     # nothing older than 7 days yet
try:
    dt.vacuum(retention_hours=0, dry_run=True)           # below the 7-day (168 h) safety floor
    raise SystemExit("expected retention check")
except Exception as e:
    assert "168" in str(e)
stale = dt.vacuum(retention_hours=0, dry_run=True, enforce_retention_duration=False)
assert len(stale) == 4                                   # the 4 pre-OPTIMIZE files are now unreferenced
```

## 5. Incremental ingestion: COPY INTO vs Auto Loader

**COPY INTO** [DBXSG ch5 §COPY INTO Command, §Auto Loader, §Schema management, Table 5-3]
- A SQL command. **Idempotent and incremental**: files already loaded are skipped.
- Suits **thousands** of files.

**Auto Loader** (`cloudFiles`)
- Built on Structured Streaming.
- Scales to **millions of files** and "billions of files" overall, and splits work into batches.
- Uses **checkpoints** for exactly-once file processing and resume after failure.
- Databricks **recommends Auto Loader** for cloud object storage.

**Schema handling.** Auto Loader infers and evolves the schema, stored at `cloudFiles.schemaLocation` to avoid re-inferring. JSON and CSV columns are inferred as **strings** unless type inference is enabled.

**Structured Streaming basics** [DBXSG ch5 §Trigger Intervals, §Output Modes, §Checkpointing, §Structured Streaming Guarantees]
- Triggers: continuous mode, or incremental batch (`availableNow`, `once`).
- Output modes: append or complete.
- **Checkpoints** plus replayable sources plus idempotent sinks give exactly-once.
- Streaming sources must be **append-only**.

```text
# DBXSG ch5 §Implementation (Databricks runtime only, not executed)
spark.readStream.format("cloudFiles")
     .option("cloudFiles.format", "json")
     .option("cloudFiles.schemaLocation", "/chk/orders/schema")
     .load("/landing/orders/")
     .writeStream.option("checkpointLocation", "/chk/orders")
     .table("bronze.orders")
```

## 6. Production pipelines: Delta Live Tables (DLT)

**Object types** [DBXSG ch6 §DLT object types, §DLT Expectations, §Production mode, §Development mode, §APPLY CHANGES INTO command, §Disadvantages of APPLY CHANGES INTO]
- **Streaming tables** process only new data from an append-only or streaming source.
- **Materialized views** (live tables).
- **Views**.

**Expectations**: `CONSTRAINT name EXPECT (cond) ON VIOLATION …`
- **No clause** (the default): keep the row and record the violation in metrics.
- **`DROP ROW`**: discard bad rows.
- **`FAIL UPDATE`**: stop the pipeline.

**Development vs production mode**
- **Development** reuses the job cluster (it runs for 2 h by default; set `pipelines.clusterShutdown.delay`) and disables retries.
- **Production** creates a new cluster per run, restarts it on recoverable errors, and retries.

**`APPLY CHANGES INTO`**
- Applies a **CDC feed** with `KEYS`, `SEQUENCE BY` (handles out-of-order events) and `APPLY AS DELETE WHEN`.
- **Downside:** the target is no longer append-only, so it **can't be a streaming source** further downstream.

Generic quality-gate patterns: see [[07-system-design]] 7.6.

## 7. Governance: Unity Catalog

**Structure** [UC ch2 §Unity Catalog Architecture, §The metastore regional construct, §Decoupled Storage Credentials, §External Location for Cloud Object Storage; UC ch5 §Permissions Model, §Managed and Unmanaged Datasets, §Fine-grained access controls, §Attribute-based access controls, §Data Governance Models]
- **One metastore per region**, attached to workspaces. Governance is centralized across workspaces, not per cluster as with the Hive metastore.
- Securables use a **three-level namespace**: `catalog.schema.object`, for tables, views, volumes, functions and models.

**Storage access**
- **Storage credentials** wrap the cloud identity: an IAM role, an Azure managed identity / service principal, or a GCP service account.
- **External locations** map a credential to a storage URI.
- Both sit under the metastore and are granted like other securables. Users don't handle cloud keys.

**Data types**
- **Managed** data: UC controls the storage and lifecycle.
- **External** data: you own the storage path.

**Fine-grained access.** Row filters, column masks, and **ABAC** with governed tags and policies.

**Governance models**
- Centralized, distributed or federated.
- Catalog layout and naming, and who should be **metastore admin**.

**Hive-metastore-era privileges.** SELECT, MODIFY, CREATE, READ_METADATA, USAGE, ALL PRIVILEGES, plus GRANT, REVOKE, DENY and SHOW GRANTS. [DBXSG ch8 §Granting Permissions, §Advanced Privilege Management]
