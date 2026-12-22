---
section: "4. Snowflake Loading and Execution Features"
status: "4.1–4.9 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below. Every claim carries a
  [source §section] tag. No Snowflake account was used, so nothing here was run
  against Snowflake itself. The code blocks check what can be checked offline:
  the installed connector's real signatures and defaults
  (snowflake-connector-python 5.4.0), key-pair generation (cryptography),
  SQLAlchemy engine wiring (snowflake-sqlalchemy 2.1), MERGE/dedup logic run on
  DuckDB 2.0 as a stand-in SQL engine, and Snowpark DataFrame code in Snowpark's
  official local-testing mode (snowflake-snowpark-python 1.60, separate venv
  because it pins connector<5). Treat the SQL as Snowflake SQL that was
  syntax-checked on DuckDB, not as Snowflake-executed.
sources:
  SFDE: "Maja Ferle, Snowflake Data Engineering (Manning, 2024). https://learning.oreilly.com/library/view/-/9781633436855/"
  SF-API: "Snowflake docs, Python Connector API. https://docs.snowflake.com/en/developer-guide/python-connector/python-connector-api"
  SF-EX: "Snowflake docs, Using the Python Connector (binding, async queries). https://docs.snowflake.com/en/developer-guide/python-connector/python-connector-example"
  SF-CONNECT: "Snowflake docs, Connecting to Snowflake with the Python Connector. https://docs.snowflake.com/en/developer-guide/python-connector/python-connector-connect"
  SF-KEYPAIR: "Snowflake docs, Key-pair authentication and key-pair rotation. https://docs.snowflake.com/en/user-guide/key-pair-auth"
  SF-COPY: "Snowflake docs, COPY INTO <table>. https://docs.snowflake.com/en/sql-reference/sql/copy-into-table"
  SF-PUT: "Snowflake docs, PUT. https://docs.snowflake.com/en/sql-reference/sql/put"
  SF-STAGES: "Snowflake docs, Choosing an internal stage for local files. https://docs.snowflake.com/en/user-guide/data-load-local-file-system-create-stage"
  SF-PREP: "Snowflake docs, Preparing your data files (file sizing). https://docs.snowflake.com/en/user-guide/data-load-considerations-prepare"
  SF-MERGE: "Snowflake docs, MERGE. https://docs.snowflake.com/en/sql-reference/sql/merge"
  SF-WH: "Snowflake docs, Overview of warehouses. https://docs.snowflake.com/en/user-guide/warehouses-overview"
  SF-PARAMS: "Snowflake docs, Parameters (QUERY_TAG). https://docs.snowflake.com/en/sql-reference/parameters"
  SF-SQLA: "Snowflake docs, Using the Snowflake SQLAlchemy toolkit. https://docs.snowflake.com/en/developer-guide/python-connector/sqlalchemy"
  SF-SNOWPARK: "Snowflake docs, Snowpark Developer Guide for Python. https://docs.snowflake.com/en/developer-guide/snowpark/python/index"
  SF-SRC: "snowflake-connector-python 5.4.0 source, snowflake/connector/_internal/write_pandas_operation.py (read locally)."
---

# 4. Snowflake Loading and Execution Features

Loading Snowflake from Python: key-pair connections, write_pandas, stages and PUT, COPY INTO with load metadata and ON_ERROR, deduplicated MERGE, async queries and binding, Snowpark and warehouse cost.

## 4.1 Connector connections, pooling and key-pair authentication

**Key-pair auth** [SF-KEYPAIR; SF-CONNECT]
1. Generate a 2048-bit RSA key in PKCS#8 format, encrypted with a passphrase.
2. Register the public key on the user. The recommended way is a *named* key pair (`ALTER USER ... ADD KEY PAIR name PUBLIC_KEY='...'`, later `ROTATE KEY PAIR`). The older `RSA_PUBLIC_KEY` and `RSA_PUBLIC_KEY_2` properties allow two keys at once, so you can rotate without downtime.
3. Connect with `private_key_file` plus `private_key_password`. The old name `private_key_file_pwd` still works but is deprecated. You can also pass `private_key` as PEM or base64 text, DER bytes, or a key object.

Use it for service users: nothing interactive, and no password stored in config.

**Connections and pooling.**
- A connection is a session with its own parameters (role, warehouse, `QUERY_TAG`, and so on), so reuse it across queries rather than reconnecting per statement.
- The connector pages reviewed here don't describe a built-in connection pool. Pooling comes from SQLAlchemy's engine, which defaults to `QueuePool` (verified below; see 4.7). Call `engine.dispose()` to close pooled connections. [SF-SQLA]
- Under gevent workers, the connector runs calls on a thread pool of 32 threads, sized by `SNOWFLAKE_GEVENT_THREADPOOL_SIZE`. [SF-CONNECT]

```python
import inspect
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

# 1) generate an encrypted PKCS#8 key (what `openssl genrsa 2048 | openssl pkcs8 -topk8 -v2 aes-256-cbc` makes)
key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                        serialization.BestAvailableEncryption(b"s3cret-passphrase"))
assert pem.startswith(b"-----BEGIN ENCRYPTED PRIVATE KEY-----")

# 2) the public key body that goes into ALTER USER ... PUBLIC_KEY='...'
pub = key.public_key().public_bytes(serialization.Encoding.PEM,
                                    serialization.PublicFormat.SubjectPublicKeyInfo).decode()
body = "".join(pub.strip().splitlines()[1:-1])
alter_sql = f"ALTER USER loader_svc ADD KEY PAIR k2026 PUBLIC_KEY='{body}'"
assert body.startswith("MIIBIjANBgkqh")                # same prefix as the docs' example

# 3) loading it back requires the passphrase
loaded = serialization.load_pem_private_key(pem, password=b"s3cret-passphrase")
assert loaded.key_size == 2048
try:
    serialization.load_pem_private_key(pem, password=b"wrong")
except ValueError:
    pass

connect_kwargs = dict(account="myorg-myacct", user="LOADER_SVC",
                      private_key_file="/secrets/rsa_key.p8",
                      private_key_password="(from Secrets Manager, see 2.6)",
                      warehouse="LOAD_WH", role="LOADER", database="RAW", schema="ORDERS",
                      session_parameters={"QUERY_TAG": "pipeline=orders;run=2026-12-21"})
assert "password" not in connect_kwargs                  # no user password anywhere
```

## 4.2 `write_pandas` bulk loading and its parameters

**What it does.** `write_pandas` writes the DataFrame to **Parquet** files, `PUT`s them to a **temporary stage**, then runs `COPY INTO` the table. It returns `(success, num_chunks, num_rows, output)`. [SF-API §write_pandas]

**Parameters** (defaults read from the installed 5.4.0 signature)
- `chunk_size=None`: all rows in one chunk.
- `compression="gzip"`: gzip compresses better; `"snappy"` is faster.
- `on_error="abort_statement"`: takes the same values as COPY's `ON_ERROR`.
- `parallel=4`: upload threads for the PUT.
- `quote_identifiers=True`: names are quoted, so **case is preserved**. With lowercase pandas column names you get lowercase, quoted Snowflake columns.
- `auto_create_table=False`.
- `overwrite=False`.
- `table_type=""`: can be `temp` or `transient`; `create_temp_table` was removed in 5.0.
- `use_logical_type=None`.
- `bulk_upload_chunks=False`: True writes every chunk to local disk first, then uploads the folder in one go.

[SF-API §write_pandas]

**`overwrite` semantics** (read from the connector source) [SF-SRC]
- `overwrite=True` alone: `TRUNCATE` the existing table, then `COPY`.
- `overwrite=True` with `auto_create_table=True`: load into a **temporary table**, then **swap** it in, dropping the temporary table if anything fails. Readers never see an empty table.
- **Timezone-aware datetime columns trigger a warning** that they may not round-trip correctly unless `use_logical_type=True` is set.

**`pd_writer`** is the insertion method for `DataFrame.to_sql(method=pd_writer)`. snowflake-sqlalchemy doesn't quote lowercase column names when it creates tables, but `pd_writer` does, so lowercase column names can cause a `ProgrammingError`. [SF-API §pd_writer]

```python
import inspect
import snowflake.connector
from snowflake.connector.pandas_tools import write_pandas, pd_writer

defaults = {n: p.default for n, p in inspect.signature(write_pandas).parameters.items()
            if p.default is not inspect.Parameter.empty}
assert defaults["chunk_size"] is None
assert defaults["compression"] == "gzip"
assert defaults["on_error"] == "abort_statement"
assert defaults["parallel"] == 4
assert defaults["quote_identifiers"] is True
assert defaults["auto_create_table"] is False and defaults["overwrite"] is False
assert defaults["table_type"] == "" and defaults["use_logical_type"] is None
assert defaults["bulk_upload_chunks"] is False
assert "create_temp_table" not in defaults                # removed in 5.0

def load_orders(conn, df):
    """Idiomatic call: uppercase columns, transient table, atomic replace."""
    df = df.rename(columns=str.upper)                     # avoid quoted lowercase identifiers
    ok, nchunks, nrows, _ = write_pandas(
        conn, df, "ORDERS_STG", auto_create_table=True, overwrite=True,
        table_type="transient", chunk_size=100_000, compression="snappy",
        use_logical_type=True)                            # keep tz-aware timestamps correct
    if not ok or nrows != len(df):
        raise RuntimeError(f"partial load: {nrows}/{len(df)} rows")
    return nrows

assert snowflake.connector.__version__.startswith("5.")
assert callable(pd_writer)
```

## 4.3 Internal and external stages (`PUT`, `GET`, `@stage`)

**Internal stage types** [SF-STAGES]
- **User stage** (`@~`): private to the user.
- **Table stage** (`@%table`): tied to one table. Apache Iceberg tables don't support table stages.
- **Named internal stage** (`@name`): a database object with privileges, and the most flexible.

**External stages** point at S3, GCS or Azure. Prefer a **storage integration** object, which uses cloud IAM and needs no secrets, over embedding credentials. [SFDE ch3 §3.1 Creating external stages, §3.1.2, §3.1.3]

**`PUT`** uploads local files to an internal stage [SF-PUT]:
- `AUTO_COMPRESS=TRUE` gzips files that aren't already compressed.
- `PARALLEL` sets upload threads (default 4). Files under 64 MB upload in parallel as separate files; larger files are split.
- PUT **overwrites** a staged file with the same name.

`GET` downloads staged files. `LIST @stage` and `REMOVE @stage` manage them.

**File sizing.** For parallel loads, aim for roughly **100–250 MB compressed** per file. If it takes more than a minute to collect that much data, write a smaller file each minute. [SF-PREP]

```python
import gzip, io, os, tempfile
from pathlib import Path

MB = 1024 * 1024

def plan_put(local_dir, stage="@orders_stage/2026-12-21/", target_mb=(100, 250)):
    """Build PUT statements and warn about files outside the recommended size band."""
    stmts, warnings = [], []
    for f in sorted(Path(local_dir).glob("*.csv.gz")):
        size_mb = f.stat().st_size / MB
        if not target_mb[0] <= size_mb <= target_mb[1]:
            warnings.append(f"{f.name}: {size_mb:.1f} MB compressed")
        stmts.append(f"PUT 'file://{f.as_posix()}' {stage} AUTO_COMPRESS=FALSE PARALLEL=8")
    return stmts, warnings

with tempfile.TemporaryDirectory() as tmp:
    Path(tmp, "part-000.csv.gz").write_bytes(gzip.compress(b"id,amt\n1,10\n"))
    stmts, warnings = plan_put(tmp)
    assert stmts[0].startswith("PUT 'file://") and "AUTO_COMPRESS=FALSE" in stmts[0]
    assert warnings and "part-000.csv.gz" in warnings[0]       # tiny file flagged

for ref, kind in [("@~", "user"), ("@%orders", "table"), ("@raw.orders_stage", "named")]:
    assert ref.startswith("@")
```

## 4.4 `COPY INTO <table>`, `ON_ERROR` and file formats

**Load metadata prevents duplicates** [SFDE ch3 §3.1.5, §Loading files with expired metadata]
- For each table, Snowflake records which files it has loaded: name, size, ETag, row count, load time and errors.
- **Running `COPY` again, even at the same moment, skips files already loaded**, and retries files that failed.
- This metadata is kept for **64 days**. Older or uncertain files are skipped to avoid duplicates. `FORCE=TRUE` reloads everything; `LOAD_UNCERTAIN_FILES=TRUE` attempts files whose metadata has expired.
- To check loads, use `INFORMATION_SCHEMA.LOAD_HISTORY` (last 14 days) or `SNOWFLAKE.ACCOUNT_USAGE.LOAD_HISTORY` (365 days). The status is `LOADED`, `LOAD FAILED` or `PARTIALLY LOADED`.

**`ON_ERROR`** [SF-COPY]
- `ABORT_STATEMENT` stops at the first error. It's the default for bulk `COPY` and records no errors.
- `CONTINUE` skips bad rows and records each one.
- `SKIP_FILE` skips the whole file. It's the default for **Snowpipe**.
- `SKIP_FILE_<n>` and `SKIP_FILE_<n>%` skip a file once it has n errors, or n% of rows bad.

**Other options**
- `PURGE=TRUE` deletes files after a successful load. **Check yourself that they were removed**: if the stage can't delete them, it still reports no error. [SFDE ch3; SF-COPY]
- **Named file formats** (`CREATE FILE FORMAT`) keep parsing options in one reusable object. [SFDE ch3 §3.1.6]

```python
def copy_sql(table, stage, fmt, on_error="ABORT_STATEMENT", pattern=None, purge=False, force=False):
    allowed = {"ABORT_STATEMENT", "CONTINUE", "SKIP_FILE"}
    if on_error not in allowed and not on_error.startswith("SKIP_FILE_"):
        raise ValueError(f"bad ON_ERROR {on_error}")
    parts = [f"COPY INTO {table}", f"FROM {stage}", f"FILE_FORMAT = (FORMAT_NAME = '{fmt}')",
             f"ON_ERROR = {on_error}"]
    if pattern:
        parts.append(f"PATTERN = '{pattern}'")
    if purge:
        parts.append("PURGE = TRUE")
    if force:
        parts.append("FORCE = TRUE")                    # reloads ALL files: duplicates risk
    return "\n".join(parts)

sql = copy_sql("raw.orders_stg", "@raw.orders_stage/2026-12-21/", "raw.csv_gz",
               on_error="SKIP_FILE_10", pattern=r".*\.csv\.gz")
assert "ON_ERROR = SKIP_FILE_10" in sql and "FORCE" not in sql
try:
    copy_sql("t", "@s", "f", on_error="IGNORE")
except ValueError:
    pass

load_check = """
SELECT file_name, status, row_count, row_parsed, first_error_message
FROM information_schema.load_history          -- 14 days; ACCOUNT_USAGE keeps 365
WHERE schema_name = 'ORDERS' AND table_name = 'ORDERS_STG'
  AND status <> 'LOADED'
ORDER BY last_load_time DESC"""
assert "status <> 'LOADED'" in load_check
```

## 4.5 `MERGE INTO` upserts and incremental loads from Python

**`MERGE` and duplicate source rows** [SF-MERGE §Duplicate join behavior, §Nondeterministic results]
- When several source rows match one target row for an UPDATE or DELETE, the result is **nondeterministic**.
- With `ERROR_ON_NONDETERMINISTIC_MERGE = TRUE`, the default, Snowflake raises an error.
- **Always deduplicate the source first**, keeping the latest version per key (`QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY updated_at DESC) = 1`).

**Idempotent incremental design** [SFDE ch12 §12.2.3 Designing idempotent data pipelines]
- `MERGE` on unique identifiers.
- Skip rows whose **hash** was already ingested.
- Only pull rows created or changed after the last ingestion timestamp (the **watermark**).
- A rerun must not create duplicates or gaps.

**Streams for change data capture** [SFDE ch12 §12.3]
- A stream on a table records DML changes in `METADATA$ACTION` (`INSERT`/`DELETE`) and `METADATA$ISUPDATE`. An update appears as a DELETE plus an INSERT.
- It keeps only the net difference between versions and stores no table data.
- **Consuming the stream inside a committed transaction empties it.**

**History.** SCD type 2 keeps history with validity ranges. An append-only table keeps every version. [SFDE ch12 §12.2]

The example runs the same `MERGE` logic on DuckDB, a local SQL engine, to show why deduplication matters. **DuckDB silently picked one of the duplicates** (verified), which is exactly the outcome Snowflake turns into an error by default.

```python
import duckdb

con = duckdb.connect()
con.execute("CREATE TABLE tgt (id INT PRIMARY KEY, amt INT, updated_at TIMESTAMP)")
con.execute("INSERT INTO tgt VALUES (1, 10, '2026-12-20 09:00')")
con.execute("""CREATE TABLE stg AS SELECT * FROM (VALUES
    (1, 11, TIMESTAMP '2026-12-21 08:00'),
    (1, 12, TIMESTAMP '2026-12-21 09:00'),      -- same key twice in one batch
    (2, 20, TIMESTAMP '2026-12-21 08:30')) t(id, amt, updated_at)""")

MERGE = """
MERGE INTO tgt USING (
    SELECT * FROM stg
    QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY updated_at DESC) = 1
) src ON tgt.id = src.id
WHEN MATCHED AND src.updated_at > tgt.updated_at THEN
    UPDATE SET amt = src.amt, updated_at = src.updated_at
WHEN NOT MATCHED THEN
    INSERT (id, amt, updated_at) VALUES (src.id, src.amt, src.updated_at)"""

con.execute(MERGE)
first = con.execute("SELECT id, amt FROM tgt ORDER BY id").fetchall()
assert first == [(1, 12), (2, 20)]                       # latest version per key won
con.execute(MERGE)                                       # rerun the same batch
assert con.execute("SELECT id, amt FROM tgt ORDER BY id").fetchall() == first   # idempotent

con.execute("CREATE TABLE tgt2 (id INT PRIMARY KEY, amt INT)")
con.execute("INSERT INTO tgt2 VALUES (1, 10)")
con.execute("""MERGE INTO tgt2 USING stg ON tgt2.id = stg.id
               WHEN MATCHED THEN UPDATE SET amt = stg.amt""")   # NO dedup
picked = con.execute("SELECT amt FROM tgt2").fetchone()[0]
assert picked in (11, 12)            # arbitrary winner; Snowflake would raise by default

watermark = con.execute("SELECT max(updated_at) FROM tgt").fetchone()[0]
incremental = f"SELECT * FROM source_orders WHERE updated_at > '{watermark}'"
assert "2026-12-21 09:00" in incremental
```

## 4.6 Asynchronous queries (`execute_async`, `get_results_from_sfqid`) and bind variables

**Async queries** [SF-EX §Performing an asynchronous query, §Best practices for asynchronous queries]
- `cur.execute_async(sql)` returns at once with `cur.sfqid`.
- Poll with `conn.get_query_status(qid)` and `conn.is_still_running(status)`. `get_query_status` doesn't raise on query errors; `get_query_status_throw_if_error` does.
- Fetch with `cur.get_results_from_sfqid(qid)`, even from **another connection**.
- Async results aren't guaranteed to be ordered, even with `ORDER BY`.
- Know the dependencies between queries before running them in parallel.
- If `ABORT_DETACHED_QUERY` is TRUE, queries are aborted 5 minutes after connectivity is lost.

All of these methods exist on the installed 5.4.0 classes (verified).

**Binding** [SF-EX §Binding data, §Avoid SQL injection attacks]
- The default `paramstyle` is **`pyformat`** (`%s`, `%(name)s`), verified. It binds on the **client**.
- `qmark` (`?`) and `numeric` (`:1`) bind on the **server** and let the connector optimize batch inserts with `executemany`. Set them with `paramstyle=` before connecting.
- Server-side binding doesn't support bind variables inside `IN (...)`; use client-side binding for that.
- **Never build SQL with Python string formatting**: that's the SQL-injection risk the docs warn about.

```python
import snowflake.connector
from snowflake.connector.connection import SnowflakeConnection
from snowflake.connector.cursor import SnowflakeCursor

assert snowflake.connector.paramstyle == "pyformat"
for name in ("execute_async", "get_results_from_sfqid", "sfqid"):
    assert hasattr(SnowflakeCursor, name)
for name in ("get_query_status", "get_query_status_throw_if_error", "is_still_running"):
    assert hasattr(SnowflakeConnection, name)

def wait_for(conn, qid, sleep, max_polls=100):
    """Poll an async query; raise on failure (uses the real connector method names)."""
    for _ in range(max_polls):
        status = conn.get_query_status_throw_if_error(qid)
        if not conn.is_still_running(status):
            return status
        sleep()
    raise TimeoutError(qid)

class FakeConn:                                    # stands in for SnowflakeConnection
    def __init__(self, states):
        self.states = list(states)
    def get_query_status_throw_if_error(self, qid):
        s = self.states.pop(0)
        if s == "FAILED_WITH_ERROR":
            raise RuntimeError(f"{qid} failed")
        return s
    def is_still_running(self, s):
        return s in {"RUNNING", "QUEUED", "RESUMING_WAREHOUSE"}

naps = []
assert wait_for(FakeConn(["QUEUED", "RUNNING", "SUCCESS"]), "01b2", lambda: naps.append(1)) == "SUCCESS"
assert len(naps) == 2
try:
    wait_for(FakeConn(["RUNNING", "FAILED_WITH_ERROR"]), "01b3", lambda: None)
except RuntimeError:
    pass

rows = [("milk", 2), ("egg", 12)]
qmark_sql = "INSERT INTO grocery (item, qty) VALUES (?, ?)"           # server-side binding
pyformat_sql = "SELECT * FROM grocery WHERE item IN (%(items)s)"      # client-side: IN works
assert qmark_sql.count("?") == len(rows[0])
evil = "milk'); DROP TABLE grocery; --"
unsafe = f"INSERT INTO grocery VALUES ('{evil}', 1)"                   # what NOT to do
assert "DROP TABLE" in unsafe
```

## 4.7 `snowflake-sqlalchemy` and SQLAlchemy Core

`snowflake-sqlalchemy` provides a `snowflake://` dialect. Build URLs with `snowflake.sqlalchemy.URL(...)`; the engine pools connections (`QueuePool` by default, verified) and `engine.dispose()` closes them. Use SQLAlchemy Core (`text()` with named binds, `insert()`) for portable SQL, and `pandas.read_sql` or `to_sql(method=pd_writer)` on top. [SF-SQLA; SF-API §pd_writer] Version check: snowflake-sqlalchemy 2.1 requires connector ≥ 5.1 (found while installing).

```python
from sqlalchemy import create_engine, text
from sqlalchemy.pool import QueuePool
from snowflake.sqlalchemy import URL

url = URL(account="myorg-myacct", user="LOADER_SVC", database="RAW", schema="ORDERS",
          warehouse="LOAD_WH", role="LOADER")
assert str(url) == "snowflake://LOADER_SVC:@myorg-myacct/RAW/ORDERS?role=LOADER&warehouse=LOAD_WH"  # empty password: key-pair goes in connect_args
engine = create_engine(url, pool_size=5, max_overflow=2, pool_pre_ping=True,
                       connect_args={"private_key_file": "/secrets/rsa_key.p8",
                                     "session_parameters": {"QUERY_TAG": "svc=orders-api"}})
assert isinstance(engine.pool, QueuePool) and engine.pool.size() == 5   # created lazily, no connect yet
assert engine.dialect.name == "snowflake"
stmt = text("SELECT * FROM orders WHERE region = :region AND dt >= :since")
assert set(stmt.compile().params) == {"region", "since"}
engine.dispose()
```

## 4.8 Snowpark Python API (DataFrames, stored procedures, UDFs)

**What Snowpark is.** Snowpark DataFrame operations are **turned into SQL and run in Snowflake's engine**, so data doesn't move to the client. Functions and stored procedures are serialized and run in a secure sandbox on the server, with Anaconda packages from the Snowflake channel (an ORGADMIN has to accept Anaconda's terms first). You can also schedule procedures as tasks. [SFDE ch6 §6.1 Introducing Snowpark, Figure 6.1; SF-SNOWPARK]

**Local testing.** `Session.builder.config("local_testing", True)` runs DataFrame code with no account, which is useful in CI. It's an emulator: here `SUM` came back as a float where Snowflake returns NUMBER (verified), so check type-sensitive logic against a real account.

```python
# research-venv: snowpark
import warnings
warnings.filterwarnings("ignore")
from snowflake.snowpark import Session
from snowflake.snowpark.functions import col, sum as sum_, upper

session = Session.builder.config("local_testing", True).create()
orders = session.create_dataframe(
    [[1, "eu", 10], [2, "us", 20], [3, "eu", 30], [4, "in", -5]],
    schema=["id", "region", "amt"])

summary = (orders.filter(col("amt") > 0)                         # lazily built, run on collect
                 .with_column("region", upper(col("region")))
                 .group_by("region").agg(sum_("amt").alias("total"))
                 .sort("region"))
rows = summary.collect()
assert [(r["REGION"], float(r["TOTAL"])) for r in rows] == [("EU", 40.0), ("US", 20.0)]
assert isinstance(rows[0]["TOTAL"], float)                      # emulator quirk, see note

summary.write.save_as_table("region_totals", mode="overwrite")
assert session.table("region_totals").count() == 2
session.close()
```

## 4.9 Session parameters, warehouse sizing and scaling, and query tagging

**Credits and billing** [SF-WH §Warehouse sizes, §Impact on credit usage and billing]
- X-Small uses 1 credit per hour on Gen1 warehouses, and **each size up doubles the credits per hour**.
- Billing is **per second, with a 60-second minimum each time a warehouse starts**.
- Auto-suspend and auto-resume are on by default.

**Sizing by measurement** [SFDE ch9 §9.2–9.4]
- Run the same query on several sizes with `USE_CACHED_RESULT=FALSE`, so the result cache doesn't hide the cost, and compare total execution time with *bytes spilled*.
- **Spilling** means the warehouse ran out of memory and wrote to local, then remote, disk. A bigger size, or a query that filters earlier, removes it.
- The warehouse's local cache is **lost on suspend**. Suggested `AUTO_SUSPEND`: right away for task-only warehouses, about 5 minutes for ad hoc use, 10 minutes or more for BI dashboards.
- The **result cache** (persisted query results) returns identical repeated queries without running them.
- `MAX_CONCURRENCY_LEVEL` (default 8) can be lowered so heavy queries get more resources, at the cost of more queueing.
- `STATEMENT_TIMEOUT_IN_SECONDS` and `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` bound runaway or queued queries. [SF-WH]

**`QUERY_TAG`** is a session parameter, a string of up to 2,000 characters, that labels every statement in the session. It can be set at account, user or session level. Tag each pipeline run so its costs can be attributed in `QUERY_HISTORY`. [SF-PARAMS §QUERY_TAG]

```python
import json

SIZES = ["X-Small", "Small", "Medium", "Large", "X-Large", "2X-Large"]
credits_per_hour = {s: 2 ** i for i, s in enumerate(SIZES)}       # doubles per size step
assert credits_per_hour["X-Small"] == 1 and credits_per_hour["Large"] == 8

def billed_credits(size, seconds):
    """Per-second billing with a 60 s minimum per start."""
    return credits_per_hour[size] * max(seconds, 60) / 3600

assert billed_credits("X-Small", 10) == billed_credits("X-Small", 60)   # minimum applies
assert billed_credits("Medium", 600) == 4 * 600 / 3600
# a 4x bigger warehouse that finishes 4x faster costs the same credits:
assert billed_credits("Large", 300) == billed_credits("Small", 1200)

def query_tag(**fields):
    tag = json.dumps(fields, separators=(",", ":"), sort_keys=True)
    if len(tag) > 2000:
        raise ValueError("QUERY_TAG max is 2000 characters")
    return tag

tag = query_tag(pipeline="orders", run_id="2026-12-21T02:00", step="merge")
session_parameters = {"QUERY_TAG": tag, "STATEMENT_TIMEOUT_IN_SECONDS": 3600}
cost_by_step = f"""SELECT PARSE_JSON(query_tag):step::string AS step,
       SUM(total_elapsed_time)/1000 AS seconds
FROM snowflake.account_usage.query_history
WHERE query_tag LIKE '%"pipeline":"orders"%' GROUP BY 1"""
assert json.loads(session_parameters["QUERY_TAG"])["step"] == "merge"
try:
    query_tag(blob="x" * 2000)
except ValueError:
    pass
```
