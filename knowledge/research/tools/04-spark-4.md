---
topic: "Spark 4.x features"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the source below; every claim carries a
  [HPS2 §section] tag. Code blocks run on PySpark 4.3.0 in local mode with a
  private JDK 17 (`# research-venv: spark`, see requirements-spark.txt), so the
  defaults, error messages and query plans shown are real Spark 4.3 output.
  Examples avoid table/file writes, which need Hadoop winutils on Windows.
  Declarative Pipelines, Spark Connect servers, Kubernetes and storage-
  partitioned joins are cited from the book, not executed.
sources:
  HPS2: "Holden Karau, Adi Polak & Rachel Warren, High Performance Spark, 2nd ed. (O'Reilly, early release covering Spark 4.x). https://learning.oreilly.com/library/view/-/9781098145842/"
verified_with: "pyspark 4.3.0, JDK 17.0.21 (Adoptium), Python 3.12, pandas 2.3.3"
---

# Spark 4.x: what changed and what matters for data engineering

Spark 4 keeps the lazy, staged execution model, turns ANSI SQL on by default, and adds VARIANT, SQL UDFs, Python data sources, Spark Connect and declarative pipelines.

## 1. Spark's execution model (unchanged foundations)

**Lazy evaluation** [HPS2 ch2 §Lazy Evaluation, §Wide Versus Narrow Dependencies, §Stages; ch7 §The Special Case of coalesce]
- Transformations build a plan. Nothing runs until an **action** (`count`, `collect`, a write).

**Narrow vs wide transformations**
- **Narrow**: each child partition depends on a small, fixed set of parent partitions. `filter`, `select`, `map` and *reducing* `coalesce` are narrow, with no shuffle.
- **Wide**: `groupBy`, joins, `repartition` need a **shuffle**. Each shuffle boundary starts a new **stage**.

**`coalesce` vs `repartition`.** `coalesce` lowers the partition count without a shuffle. `repartition` always shuffles.

```python
# research-venv: spark
import glob, os, pathlib, sys
venv = pathlib.Path(sys.executable).parents[1]
os.environ["JAVA_HOME"] = glob.glob(str(venv / "jdk" / "jdk-*"))[0]
os.environ["PYSPARK_PYTHON"] = sys.executable
from pyspark.sql import SparkSession, functions as F
spark = (SparkSession.builder.master("local[2]").config("spark.ui.enabled", "false")
         .config("spark.ui.showConsoleProgress", "false").getOrCreate())
spark.sparkContext.setLogLevel("ERROR")
spark.conf.set("spark.sql.adaptive.enabled", "false")        # stable plans for counting shuffles
plan = lambda df: df._jdf.queryExecution().executedPlan().toString()

df = spark.range(1000)
assert plan(df.filter("id > 5").select("id")).count("Exchange") == 0          # narrow: no shuffle
assert plan(df.groupBy((F.col("id") % 2).alias("k")).count()).count("Exchange") == 1   # wide: shuffle
shrunk = df.repartition(8).coalesce(2)
assert plan(shrunk).count("Exchange") == 1          # only the repartition shuffles
assert "Coalesce" in plan(shrunk) and shrunk.rdd.getNumPartitions() == 2
spark.stop()
```

## 2. Spark 4: defaults that change behaviour

**ANSI SQL is on by default.** Pay attention to inline SQL when upgrading. [HPS2 ch4 §General (Warning)]
- Invalid casts and division by zero now **raise errors** instead of quietly returning NULL.
- Use `try_cast` and `try_divide` where NULL is the behaviour you want. The error messages themselves suggest this.

**Insert by name.** `INSERT [OVERWRITE] ... BY NAME` (since 3.4) avoids positional column mix-ups. [HPS2 ch4 §General (Tip)]

**Parameterized SQL.** Guards against SQL injection. [HPS2 ch4 §General]

**Verified defaults (4.3.0)**
- `spark.sql.ansi.enabled=true`
- `spark.sql.adaptive.enabled=true`
- `spark.sql.adaptive.skewJoin.enabled=true`
- `spark.sql.adaptive.coalescePartitions.enabled=true`
- `spark.sql.optimizer.dynamicPartitionPruning.enabled=true`
- `spark.sql.shuffle.partitions=200`
- `spark.sql.autoBroadcastJoinThreshold=10485760b` (10 MB)

```python
# research-venv: spark
import glob, os, pathlib, sys
venv = pathlib.Path(sys.executable).parents[1]
os.environ["JAVA_HOME"] = glob.glob(str(venv / "jdk" / "jdk-*"))[0]
os.environ["PYSPARK_PYTHON"] = sys.executable
from pyspark.sql import SparkSession
from pyspark.errors import ArithmeticException, NumberFormatException
spark = (SparkSession.builder.master("local[1]").config("spark.ui.enabled", "false")
         .config("spark.ui.showConsoleProgress", "false").getOrCreate())
spark.sparkContext.setLogLevel("OFF")

assert spark.conf.get("spark.sql.ansi.enabled") == "true"
assert spark.conf.get("spark.sql.adaptive.enabled") == "true"
assert spark.conf.get("spark.sql.shuffle.partitions") == "200"
assert spark.conf.get("spark.sql.autoBroadcastJoinThreshold") == "10485760b"

try:
    spark.sql("SELECT CAST('abc' AS INT)").collect(); raise SystemExit("expected ANSI error")
except NumberFormatException as e:
    assert "CAST_INVALID_INPUT" in str(e) and "try_cast" in str(e)
try:
    spark.sql("SELECT 1/0").collect(); raise SystemExit("expected ANSI error")
except ArithmeticException as e:
    assert "DIVIDE_BY_ZERO" in str(e)
assert spark.sql("SELECT try_cast('abc' AS INT) v, try_divide(1, 0) d").first() == (None, None)

# parameterized SQL: values are bound, not string-formatted into the query
rows = spark.sql("SELECT * FROM VALUES (1), (2), (3) t(x) WHERE x > :lo", args={"lo": 1}).collect()
assert [r.x for r in rows] == [2, 3]
spark.stop()
```

## 3. Query optimizer: AQE, pruning, join strategies

**Faster SQL.** Benchmarks show Spark SQL running **more than 2× faster** than in Spark 2.4. [HPS2 ch4 §Partition Pruning and Predicate Pushdown, §Joins]

**Optimizer features**
- **Adaptive query execution (AQE)** re-plans at runtime: coalescing partitions and splitting skewed joins.
- **Dynamic partition pruning** skips partitions even inside joins.
- Richer **predicate pushdown**.
- With Iceberg, **column statistics** can skip files. This is usually less effective than partition pruning.

**New join techniques.** Bloom-filter joins for "medium" tables (too big to broadcast), and shuffle hash join, which avoids sorting.

**Join hints**
- `BROADCAST`: small table, ideally < 1 GB. Good for skewed, repeated keys.
- `MERGE`: both tables large.
- `SHUFFLE_HASH`: large tables with an even key distribution.
- `SHUFFLE_REPLICATE_NL`: tiny inputs, cartesian-style joins.

**Broadcast hash join.** It avoids a shuffle entirely by copying the small side to every executor. [HPS2 ch6 §Speeding up joins using a broadcast hash join]

**Writes.** The newer S3A committers are the default since Spark 4.1. They don't affect Iceberg, which has its own commit path. [HPS2 ch4 §Joins]

```python
# research-venv: spark
import glob, os, pathlib, sys
venv = pathlib.Path(sys.executable).parents[1]
os.environ["JAVA_HOME"] = glob.glob(str(venv / "jdk" / "jdk-*"))[0]
os.environ["PYSPARK_PYTHON"] = sys.executable
from pyspark.sql import SparkSession, functions as F
spark = (SparkSession.builder.master("local[2]").config("spark.ui.enabled", "false")
         .config("spark.ui.showConsoleProgress", "false").getOrCreate())
spark.sparkContext.setLogLevel("ERROR")
plan = lambda df: df._jdf.queryExecution().executedPlan().toString()

facts = spark.range(100_000).withColumn("country_id", F.col("id") % 10)
countries = spark.createDataFrame([(i, f"c{i}") for i in range(10)], "country_id long, name string")

auto = facts.join(countries, "country_id")
assert "AdaptiveSparkPlan" in plan(auto)              # AQE wraps the plan by default
assert "BroadcastHashJoin" in plan(auto)              # small side < 10 MB -> broadcast automatically

spark.conf.set("spark.sql.adaptive.enabled", "false")
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", "-1")     # turn auto-broadcast off
assert "SortMergeJoin" in plan(facts.join(countries, "country_id"))
assert "ShuffledHashJoin" in plan(facts.join(countries.hint("shuffle_hash"), "country_id"))
assert "BroadcastHashJoin" in plan(facts.join(F.broadcast(countries), "country_id"))  # explicit hint wins
assert auto.count() == 100_000
spark.stop()
```

## 4. New data types and SQL features

**New data types and functions** [HPS2 ch4 §General, §SQL UDFs/UDTFs, §Python Specific]
- **VARIANT** stores semi-structured data cheaply. Iceberg and other table formats support it too.
- Many more built-in functions: check whether old UDFs can be deleted.
- Per-column **default values**.

**SQL UDFs and UDTFs.** Written in SQL, and Catalyst can optimize them.

**Python data sources.** You can now define a data source in Python, without JVM libraries. The authors still prefer JVM sources when available, because they perform better and allow more pushdown.

```python
# research-venv: spark
import glob, os, pathlib, sys
venv = pathlib.Path(sys.executable).parents[1]
os.environ["JAVA_HOME"] = glob.glob(str(venv / "jdk" / "jdk-*"))[0]
os.environ["PYSPARK_PYTHON"] = sys.executable
from pyspark.sql import SparkSession, functions as F
from pyspark.sql.datasource import DataSource, DataSourceReader
spark = (SparkSession.builder.master("local[1]").config("spark.ui.enabled", "false")
         .config("spark.ui.showConsoleProgress", "false").getOrCreate())
spark.sparkContext.setLogLevel("ERROR")

# VARIANT: semi-structured value with path extraction
v = spark.sql("""SELECT parse_json('{"order":7,"customer":{"tier":"gold"}}') AS payload""")
assert v.schema.simpleString() == "struct<payload:variant>"
assert v.select(F.expr("variant_get(payload, '$.customer.tier', 'string')")).first()[0] == "gold"

# SQL UDF
spark.sql("CREATE TEMPORARY FUNCTION net(gross DOUBLE, tax DOUBLE) RETURNS DOUBLE RETURN gross - tax")
assert spark.sql("SELECT net(10, 2.5) AS n").first().n == 7.5

# Python data source
class Sequence(DataSource):
    @classmethod
    def name(cls):
        return "sequence"
    def schema(self):
        return "n int"
    def reader(self, schema):
        return SequenceReader(int(self.options.get("count", 3)))

class SequenceReader(DataSourceReader):
    def __init__(self, count):
        self.count = count
    def read(self, partition):
        for i in range(self.count):
            yield (i,)

spark.dataSource.register(Sequence)
assert [r.n for r in spark.read.format("sequence").option("count", 4).load().collect()] == [0, 1, 2, 3]
spark.stop()
```

## 5. Caching, checkpointing and accumulators

**Persist / cache** [HPS2 ch7 §Persist and cache, §Checkpointing, §Accumulators]
- Keeps partitions on the executors and **remembers lineage**, so lost partitions are recomputed.
- Storage levels combine disk, memory, off-heap, serialization and replication.

**Checkpoint**
- Writes to external storage and **drops lineage**.
- It survives the application, but costs a write.

**Accumulators**
- Updated only when an action runs, and **again on every recomputation**.
- Fine for process metrics, "disastrous" for data counts such as invalid records. Caching avoids the recount.

```python
# research-venv: spark
import glob, os, pathlib, sys
venv = pathlib.Path(sys.executable).parents[1]
os.environ["JAVA_HOME"] = glob.glob(str(venv / "jdk" / "jdk-*"))[0]
os.environ["PYSPARK_PYTHON"] = sys.executable
from pyspark.sql import SparkSession
spark = (SparkSession.builder.master("local[2]").config("spark.ui.enabled", "false")
         .config("spark.ui.showConsoleProgress", "false").getOrCreate())
spark.sparkContext.setLogLevel("ERROR")
sc = spark.sparkContext

bad_records = sc.accumulator(0)
def parse(x):
    bad_records.add(1)                  # pretend every record is "bad"
    return x
rdd = sc.parallelize(range(10), 2).map(parse)
rdd.count(); rdd.count()                # two actions -> lineage recomputed twice
assert bad_records.value == 20          # double counted!

bad_cached = sc.accumulator(0)
def parse2(x):
    bad_cached.add(1)
    return x
cached = sc.parallelize(range(10), 2).map(parse2).cache()
cached.count(); cached.count()          # second action reads the cache
assert bad_cached.value == 10
spark.stop()
```

## 6. Testing and validation

**Unit testing** [HPS2 ch11 §Testing DataFrames, §Choosing Your Integration Testing Environment, §Output tables and WAP, §Side-by-Side Runs]
- Compare DataFrames to expected rows. PySpark ships `pyspark.testing.assertDataFrameEqual`.
- Integration tests can run in local mode, on Docker/Kubernetes, or on a staging cluster.

**Validating output**
- **Write-audit-publish** (built into Iceberg; see [[02-apache-iceberg]] §8) stages output where consumers can't see it until it's validated.
- The warning: once data is visible, someone will depend on it.

**Upgrades.** Run the old and new versions **side by side** and compare results and performance. [HPS2 ch3 §Verifying Correctness and Performance]

```python
# research-venv: spark
import glob, os, pathlib, sys
venv = pathlib.Path(sys.executable).parents[1]
os.environ["JAVA_HOME"] = glob.glob(str(venv / "jdk" / "jdk-*"))[0]
os.environ["PYSPARK_PYTHON"] = sys.executable
from pyspark.sql import Row, SparkSession, functions as F
from pyspark.testing import assertDataFrameEqual
from pyspark.errors import PySparkAssertionError
spark = (SparkSession.builder.master("local[1]").config("spark.ui.enabled", "false")
         .config("spark.ui.showConsoleProgress", "false").getOrCreate())
spark.sparkContext.setLogLevel("ERROR")

def daily_revenue(orders):                         # the transformation under test
    return orders.groupBy("day").agg(F.sum("amount").alias("revenue"))

orders = spark.createDataFrame([("d1", 10), ("d1", 5), ("d2", 7)], "day string, amount int")
assertDataFrameEqual(daily_revenue(orders), [Row(day="d1", revenue=15), Row(day="d2", revenue=7)])
try:
    assertDataFrameEqual(daily_revenue(orders), [Row(day="d1", revenue=99), Row(day="d2", revenue=7)])
    raise SystemExit("should have failed")
except PySparkAssertionError:
    pass                                           # mismatch is reported with a row diff
spark.stop()
```

## 7. Upgrading to Spark 4 (book guidance)

**Where breakage shows up** [HPS2 ch3 §Finding What You Need to Change, §Python, §SQL, §Places Where Performance Can Get Worse]
- Breakage appears at compile time, as runtime exceptions, or, worst of all, as **different results**.
- SQL has the fewest API changes but the least checking before it runs. The authors point to SQLFluff with their Spark-upgrade rules.

**Performance regressions.** Some upgrades get *slower*. The new data-source write path can add a **global sort** to match the table's distribution, undoing hand-tuned partitioning. Workarounds: turn off the write distribution mode, or persist just before the write.

**Order of work after upgrading** [HPS2 ch4 §Prioritizing Upgrades]
1. Upgrade the language and libraries.
2. Revisit join hints in light of the new join types.
3. Use the improved UI to find the expensive parts.

**Platform support** [HPS2 ch4 §Additional Upgrades Required (Not Code), §The Bad News: GraphX]
- Scala 2.13, Python up to 3.14, JDK up to 25.
- Kubernetes, with schedulers such as Volcano.
- RocksDB state store for streaming.
- **Storage-partitioned joins** with Iceberg 1.2+ and Spark 3.3+ avoid shuffles when tables share a partition key.
- **GraphX** is effectively unmaintained. Spark ML algorithm development has slowed; use Spark to feed ML libraries instead.

## 8. New ways to run Spark

**Spark Connect** [HPS2 ch2 §Spark Connect; ch4 §General]
- A thin client sends **logical plans** to a remote Spark server.
- Clients are no longer upgraded in lockstep with the cluster (except when using UDFs).
- One client can't crash the shared driver for everyone.

**Spark Declarative Pipelines (4.1+)** [HPS2 ch4 §Spark Declarative Pipelines]
- Steps are functions returning DataFrames, marked with decorators such as `@dp.materialized_view` and `@dp.temporary_view`. A YAML spec lists them, created with `spark-pipelines init`.
- Spark works out the dependencies.
- For pure PySpark and SQL jobs it can stand in for Airflow or dbt. The authors hold back a full recommendation because it can't mix JVM and Python jobs.

**Streaming and PySpark extras** [HPS2 ch4 §General, §Python Specific]
- Streaming: `transformWithState`, new low-latency modes, and several stateful operators per stream.
- PySpark: pandas API on Spark, `mapInArrow`, shipping virtualenv/Conda/PEX via `--archives`, and built-in PyTorch distributed training.
