---
topic: "Apache Iceberg"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Code blocks run offline with pyiceberg 0.12 (SQLite
  catalog + local warehouse folder), so the metadata files, snapshots,
  pruning, evolution, deletes, branches and expiry shown are real Iceberg
  behaviour. Engine-specific SQL (Spark procedures such as rewrite_data_files)
  is quoted from the books and was not executed: no Spark/JVM here.
sources:
  ICE: "Tomer Shiran, Jason Hughes & Alex Merced, Apache Iceberg: The Definitive Guide (O'Reilly, 2024). https://learning.oreilly.com/library/view/-/9781098148614/"
  ICEA: "Alex Merced, Architecting an Apache Iceberg Lakehouse (Manning, 2026). https://learning.oreilly.com/library/view/-/9781633435100/"
---

# Apache Iceberg

Iceberg is an open table format that tracks a table file by file in metadata, giving data lakes ACID commits, hidden partitioning, evolution and time travel.

## 1. What Iceberg is and why it exists

**Origin.** Iceberg is an open **table format**, created at Netflix in 2017 and donated to Apache in 2018. Netflix traced Hive's problems to one flaw: Hive tracks a table as **directories**. That's too coarse for consistency, concurrency and warehouse-like features. Iceberg tracks a table **file by file** in metadata. [ICE ch1 §What Is Apache Iceberg?, §How Apache Iceberg Came to Be]

**Key features** [ICE ch1 §Key Features of Apache Iceberg; ICEA §2.4–2.6]
- ACID transactions.
- **Hidden partitioning**.
- **Partition evolution** without rewriting data.
- Row-level updates and deletes.
- **Time travel** and rollback.
- **Schema evolution**.

**What it isn't.** Iceberg isn't a file format: data stays in Parquet, ORC or Avro. It isn't an engine either. Spark, Flink, Trino, Dremio, Snowflake and others read and write the same tables. [ICEA §2.1]

## 2. Architecture: catalog → metadata file → manifest list → manifests → data files

**The catalog** [ICE ch2 §The Catalog]
- Maps a table name to the location of its **current metadata file**.
- Its one hard requirement is **atomically swapping that pointer**. That swap is what makes commits atomic and gives every reader the same table state.

**Metadata layer** [ICE ch2 §The Metadata Layer, §Metadata Files, §Manifest Lists, §Manifest Files, §Puffin Files]
- **Metadata file (JSON).** Holds schema(s), partition spec(s), the list of snapshots and the current snapshot. A **new one is written on every change**.
- **Manifest list (Avro).** Represents one **snapshot**: the table at a point in time. It lists that snapshot's manifests, with partition bounds for each.
- **Manifest file (Avro).** Tracks data files *or* delete files, never both in one manifest. Records each file's partition, record count, and per-column **lower/upper bounds** for pruning.
- **Puffin files.** Hold extra statistics such as distinct-count sketches.

**Data layer** [ICE ch2 §The Data Layer, §Delete Files]
- **Data files** are immutable.
- **Delete files** come in two kinds:
  - **Positional**: a file path plus row position.
  - **Equality**: "rows where `order_id = 1234`". Best when there's a key.
- In the **v3 spec**, **deletion vectors** are expected to replace positional deletes: at most one per data file, so delete state can't pile up without bound. [ICEA §10.3.2 notes]

```python
import datetime as dt, glob, os, tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.schema import Schema
from pyiceberg.transforms import DayTransform
from pyiceberg.types import DoubleType, LongType, NestedField, StringType, TimestampType

wh = tempfile.mkdtemp().replace("\\", "/")
catalog = SqlCatalog("local", uri=f"sqlite:///{wh}/catalog.db", warehouse=wh)  # catalog = pointer store
catalog.create_namespace("sales")
schema = Schema(
    NestedField(1, "order_id", LongType(), required=True),
    NestedField(2, "region", StringType()),
    NestedField(3, "ts", TimestampType()),
    NestedField(4, "amount", DoubleType()),
)
spec = PartitionSpec(PartitionField(source_id=3, field_id=1000, transform=DayTransform(), name="ts_day"))
orders = catalog.create_table("sales.orders", schema=schema, partition_spec=spec)

def rows(ids, day):
    return pa.Table.from_pydict(
        {"order_id": ids, "region": ["eu"] * len(ids),
         "ts": [dt.datetime(2025, 1, day, 10)] * len(ids), "amount": [1.0] * len(ids)},
        schema=orders.schema().as_arrow())

orders.append(rows([1, 2], day=1))
orders.append(rows([3, 4], day=2))

files = [os.path.relpath(p, wh).replace("\\", "/") for p in glob.glob(f"{wh}/sales/**/*", recursive=True)
         if os.path.isfile(p)]
metadata_json = [f for f in files if f.endswith(".metadata.json")]
manifest_lists = [f for f in files if f.split("/")[-1].startswith("snap-")]
manifests = [f for f in files if f.endswith("-m0.avro")]
data = [f for f in files if f.endswith(".parquet")]
assert len(metadata_json) == 3          # create + 2 commits: a new metadata file per change
assert len(manifest_lists) == 2         # one manifest list per snapshot
assert len(manifests) == 2 and len(data) == 2
assert {f.split("/")[3] for f in data} == {"ts_day=2025-01-01", "ts_day=2025-01-02"}
assert orders.metadata_location.split("/")[-1] in {m.split("/")[-1] for m in metadata_json}
assert [s.summary.operation.value for s in orders.snapshots()] == ["append", "append"]
```

## 3. Write and read lifecycle

**Write path** [ICE ch3 §Writing Queries in Apache Iceberg, §Insert the Query, §Merge Query]
1. The engine asks the catalog for the current metadata file.
2. It writes **new data files**.
3. It writes **new manifests, a new manifest list and a new metadata file**.
4. It **atomically swaps the catalog pointer**. If another writer committed first, the swap fails and the writer retries on the new state (optimistic concurrency).

**Read path** [ICE ch3 §The SELECT Query, §The Time-Travel Query]
1. Catalog → metadata file → current snapshot's manifest list.
2. Skip manifests whose partition bounds don't match the filter.
3. In the remaining manifests, skip data files whose column bounds don't match.
4. Read only the remaining files.

**Time travel** follows the same path from an older snapshot, and uses the **schema of that snapshot**.

```python
import datetime as dt, tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.expressions import GreaterThanOrEqual
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.schema import Schema
from pyiceberg.transforms import DayTransform
from pyiceberg.types import DoubleType, LongType, NestedField, StringType, TimestampType

wh = tempfile.mkdtemp().replace("\\", "/")
cat = SqlCatalog("local", uri=f"sqlite:///{wh}/c.db", warehouse=wh); cat.create_namespace("s")
t = cat.create_table("s.orders", schema=Schema(
        NestedField(1, "order_id", LongType(), required=True), NestedField(2, "region", StringType()),
        NestedField(3, "ts", TimestampType()), NestedField(4, "amount", DoubleType())),
    partition_spec=PartitionSpec(PartitionField(3, 1000, DayTransform(), "ts_day")))
mk = lambda ids, d: pa.Table.from_pydict({"order_id": ids, "region": ["eu"] * len(ids),
        "ts": [dt.datetime(2025, 1, d, 9)] * len(ids), "amount": [1.0] * len(ids)}, schema=t.schema().as_arrow())
for day in (1, 2, 3):
    t.append(mk([day * 10, day * 10 + 1], day))
first = t.snapshots()[0].snapshot_id

# hidden partitioning: filter on the raw column, files of other days are pruned by metadata
scan = t.scan(row_filter=GreaterThanOrEqual("ts", "2025-01-03T00:00:00"))
assert len(list(scan.plan_files())) == 1 and scan.to_arrow().num_rows == 2

# time travel: read the table as of the first snapshot
assert t.scan(snapshot_id=first).to_arrow().num_rows == 2
assert t.scan().to_arrow().num_rows == 6
```

## 4. Partitioning: hidden partitioning and partition evolution

**Hidden partitioning** [ICE ch1 §Hidden partitioning; ICE ch4 §Hidden Partitioning, §Partition Evolution]
- In Hive, a table partitioned by derived `event_year/month/day` columns is **fully scanned** when users filter on `event_timestamp`.
- Iceberg stores the **source column plus a transform** (`year`, `month`, `day`, `hour`, `bucket(N)`, `truncate(W)`, identity) in metadata.
- Users filter on the real column, and pruning still happens.

**Partition evolution**
- Changing the spec is a **metadata-only** change. Old files keep the old spec, new files use the new one, and queries plan across both.
- No table rewrite is needed.

**Schema evolution.** Add, drop, rename and reorder columns, and widen types, all as **metadata changes**. Columns are tracked by **ID**, not name, so a rename doesn't break old files. [ICE ch1 §Schema evolution]

```python
import datetime as dt, tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.schema import Schema
from pyiceberg.transforms import DayTransform, IdentityTransform
from pyiceberg.types import LongType, NestedField, StringType, TimestampType

wh = tempfile.mkdtemp().replace("\\", "/")
cat = SqlCatalog("local", uri=f"sqlite:///{wh}/c.db", warehouse=wh); cat.create_namespace("s")
t = cat.create_table("s.events", schema=Schema(NestedField(1, "id", LongType(), required=True),
        NestedField(2, "region", StringType()), NestedField(3, "ts", TimestampType())),
    partition_spec=PartitionSpec(PartitionField(3, 1000, DayTransform(), "ts_day")))
t.append(pa.Table.from_pydict({"id": [1], "region": ["eu"], "ts": [dt.datetime(2025, 1, 1)]},
                              schema=t.schema().as_arrow()))
v1 = t.current_snapshot().snapshot_id

with t.update_schema() as u:                     # schema evolution: metadata only
    u.add_column("channel", StringType())
    u.rename_column("region", "market")
with t.update_spec() as u:                       # partition evolution: no rewrite
    u.add_field("market", IdentityTransform(), "market")
t.append(pa.Table.from_pydict({"id": [2], "market": ["us"], "ts": [dt.datetime(2025, 1, 2)],
                               "channel": ["web"]}, schema=t.schema().as_arrow()))

assert [f.name for f in t.schema().fields] == ["id", "market", "ts", "channel"]
assert len(t.specs()) == 2                                       # both specs live side by side
assert sorted(t.inspect.files().column("spec_id").to_pylist()) == [0, 1]   # old file: spec 0, new: spec 1
assert t.scan(snapshot_id=v1).to_arrow().column_names == ["id", "region", "ts"]  # old schema
now = t.scan().to_arrow().to_pylist()
assert {r["id"]: r["market"] for r in now} == {1: "eu", 2: "us"}  # rename kept old data (by field id)
```

## 5. Row-level changes: copy-on-write vs merge-on-read

**The problem.** Data files are immutable, and the rows you update may sit in many files. [ICE ch4 §Copy-on-Write Versus Merge-on-Read, §Configuring COW and MOR]

**Copy-on-write (COW)**
- Rewrites every affected file with the change applied.
- **Slower writes, fastest reads.**

**Merge-on-read (MOR)**
- Writes **delete files** (and, for updates, new data files holding only the new rows). Readers reconcile them.
- **Fast writes, slower reads** until **compaction**.
- To keep MOR cheap: compact only recent files with a filter, and use partial-progress commits.

**Choosing per operation.** The table properties `write.delete.mode`, `write.update.mode` and `write.merge.mode` pick COW or MOR for each operation. Each **engine** must honour them, and support varies.

**pyiceberg.** It deletes and upserts by copy-on-write; the snapshot operation is `overwrite` (verified). `upsert` needs identifier fields, i.e. a key.

```python
import tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.expressions import EqualTo
from pyiceberg.schema import Schema
from pyiceberg.types import LongType, NestedField, StringType

wh = tempfile.mkdtemp().replace("\\", "/")
cat = SqlCatalog("local", uri=f"sqlite:///{wh}/c.db", warehouse=wh); cat.create_namespace("s")
t = cat.create_table("s.customers", schema=Schema(
    NestedField(1, "id", LongType(), required=True), NestedField(2, "name", StringType()),
    identifier_field_ids=[1]))                                   # key for upserts / equality deletes
A = lambda ids, names: pa.Table.from_pydict({"id": ids, "name": names}, schema=t.schema().as_arrow())

t.append(A([1, 2, 3], ["a", "b", "c"]))
t.delete(EqualTo("id", 1))                                       # row-level delete
assert t.current_snapshot().summary.operation.value == "overwrite"   # rewrote the file (COW)
res = t.upsert(A([2, 4], ["B", "d"]))                           # MERGE-like
assert (res.rows_updated, res.rows_inserted) == (1, 1)
assert sorted(t.scan().to_arrow().to_pylist(), key=lambda r: r["id"]) == \
       [{"id": 2, "name": "B"}, {"id": 3, "name": "c"}, {"id": 4, "name": "d"}]
t.upsert(A([2, 4], ["B", "d"]))                                  # rerun: nothing changes
assert t.scan().to_arrow().num_rows == 3
```

## 6. Performance and maintenance: compaction, sorting, file sizes, snapshot expiry

**Small files** [ICE ch4 §Compaction, §File Size and Row Group Size, §Compaction Strategies; ICEA §10.1–10.2]
- Each file costs open, read and close plus metadata. Streaming ingestion creates many tiny files.
- Compaction (Spark `rewrite_data_files`) merges them.

**Strategies**
- **binpack**: fastest. Just combines files.
- **sort**: clusters data by the columns you filter on.
- **z-order**: clusters by several equally weighted columns. Longest to run.

**Sizes.** The default target is **512 MB files with 128 MB Parquet row groups**. Keep file size a multiple of row-group size.

**Other levers.** Partitioning, sort order, `rewrite_manifests` against metadata sprawl, write distribution mode, and Bloom filters.

**Snapshot expiration** [ICEA §10.3.1–10.3.3]
- Removes old snapshots and **only the files no retained snapshot still needs**.
- Expire more aggressively for CDC and streaming tables with thousands of commits a day.
- **GDPR/CCPA**: a delete only hides rows. Bytes are physically gone only after the snapshots that reference them **expire** (and compaction for MOR). Align retention with legal deadlines.

```python
import datetime as dt, tempfile, time, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.schema import Schema
from pyiceberg.types import LongType, NestedField

wh = tempfile.mkdtemp().replace("\\", "/")
cat = SqlCatalog("local", uri=f"sqlite:///{wh}/c.db", warehouse=wh); cat.create_namespace("s")
t = cat.create_table("s.clicks", schema=Schema(NestedField(1, "id", LongType(), required=True)))
for i in range(5):                                         # "streaming": many tiny commits
    t.append(pa.Table.from_pydict({"id": [i]}, schema=t.schema().as_arrow()))
assert len(t.snapshots()) == 5 and t.inspect.files().num_rows == 5    # 5 small files

time.sleep(0.05)
cutoff = dt.datetime.now(dt.timezone.utc)
t.append(pa.Table.from_pydict({"id": [99]}, schema=t.schema().as_arrow()))
t.maintenance.expire_snapshots().older_than(cutoff).commit()
t = cat.load_table("s.clicks")
assert len(t.snapshots()) == 1                             # history trimmed...
assert t.scan().to_arrow().num_rows == 6                   # ...current data intact (files still referenced)
```

## 7. Catalogs

**Requirements.** A catalog maps a table identifier to its current metadata file, and swaps that pointer atomically. [ICE ch5 §Requirements of an Iceberg Catalog, §Catalog Comparison, §The REST Catalog]

**Options**
- **Hadoop**: filesystem-based. Not recommended for production on object stores.
- **Hive Metastore**.
- **AWS Glue**.
- **Nessie**: git-like, with catalog-level branches and tags.
- **JDBC**: any relational database. pyiceberg's `SqlCatalog`, used in these examples, is this kind.
- **REST**: an HTTP interface that any service can implement. Few client dependencies, and the server can enforce access control. Polaris, Unity Catalog and Glue's REST endpoint are examples. [ICEA ch7]

**Migrating between catalogs.** The Iceberg catalog-migration CLI moves table registrations from one catalog to another.

## 8. Branches, tags, write-audit-publish and rollback

**Table-level refs** [ICE ch10 §Isolation of Changes with Branches, §Table tagging, §Rolling Back Changes]
- **Branches** and **tags** are named references to snapshots.
- A branch has its own line of commits. A tag pins a snapshot, e.g. a quarter-end audit state, with its own retention.

**Write-audit-publish (WAP)**
1. **Write** new data to a branch.
2. **Audit** it with quality checks.
3. **Publish**: fast-forward `main` to the branch.

Consumers of `main` never see unvalidated data.

**Rollback.** Procedures include `rollback_to_snapshot`, `rollback_to_timestamp`, `set_current_snapshot` and `cherrypick_snapshot`. Nessie adds **catalog-level** branches spanning several tables (multi-table transactions).

```python
import tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.schema import Schema
from pyiceberg.types import LongType, NestedField

wh = tempfile.mkdtemp().replace("\\", "/")
cat = SqlCatalog("local", uri=f"sqlite:///{wh}/c.db", warehouse=wh); cat.create_namespace("s")
t = cat.create_table("s.sales", schema=Schema(NestedField(1, "amount", LongType(), required=True)))
A = lambda xs: pa.Table.from_pydict({"amount": xs}, schema=t.schema().as_arrow())
t.append(A([10, 20]))
base = t.current_snapshot().snapshot_id
t.manage_snapshots().create_tag(base, "q4_close").create_branch(base, "wap").commit()

t.append(A([30, -999]), branch="wap")                          # WRITE to the branch
wap_rows = t.scan(snapshot_id=t.snapshot_by_name("wap").snapshot_id).to_arrow()
assert t.scan().to_arrow().num_rows == 2                       # main untouched meanwhile
bad = [x for x in wap_rows.column("amount").to_pylist() if x < 0]   # AUDIT
assert bad == [-999]

t.manage_snapshots().remove_branch("wap").commit()             # audit failed: discard
t.manage_snapshots().create_branch(base, "wap2").commit()
t.append(A([30]), branch="wap2")
good = t.snapshot_by_name("wap2").snapshot_id
t.manage_snapshots().set_current_snapshot(good).commit()       # PUBLISH (fast-forward main)
assert sorted(t.scan().to_arrow().column("amount").to_pylist()) == [10, 20, 30]

t.manage_snapshots().rollback_to_snapshot(base).commit()       # rollback
assert t.scan().to_arrow().num_rows == 2
assert t.scan(snapshot_id=t.snapshot_by_name("q4_close").snapshot_id).to_arrow().num_rows == 2
```

## 9. Migrating to Iceberg

**In-place vs shadow migration** [ICE ch13 §Migration Considerations, §Three-Step In-Place Migration Plan, §Four-Phase Shadow Migration Plan, §Migrating Hive Tables to Apache Iceberg, §Using the add_files Procedure]
- **In-place** keeps the existing data files and writes Iceberg metadata over them. Cheap, but the old layout stays.
- **Shadow** rewrites data into new Iceberg tables. It costs more, but lets you repartition and validate side by side before cutting over.

**Spark procedures**
- `snapshot` creates a test Iceberg table over the Hive table's files without changing the source.
- `migrate` converts the table in place.
- `add_files` registers existing Parquet files.
- Delta and Hudi tables can be converted with or without keeping their history.

```python
import tempfile, warnings
warnings.filterwarnings("ignore")
import pyarrow as pa, pyarrow.parquet as pq
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.schema import Schema
from pyiceberg.types import LongType, NestedField, StringType

wh = tempfile.mkdtemp().replace("\\", "/")
legacy = f"{wh}/legacy/part-0.parquet"                          # an existing "Hive-style" file
import os; os.makedirs(f"{wh}/legacy")
pq.write_table(pa.table({"id": pa.array([1, 2], pa.int64()), "name": ["a", "b"]}), legacy)

cat = SqlCatalog("local", uri=f"sqlite:///{wh}/c.db", warehouse=wh); cat.create_namespace("s")
t = cat.create_table("s.migrated", schema=Schema(NestedField(1, "id", LongType()), NestedField(2, "name", StringType())))
t.add_files([legacy])                                          # in-place: register, don't copy
assert t.scan().to_arrow().num_rows == 2
assert t.inspect.files().column("file_path").to_pylist()[0].endswith("legacy/part-0.parquet")
```
