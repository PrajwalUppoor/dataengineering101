---
section: "3. Pandas Features"
status: "3.1–3.9 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below. Every claim carries a
  [source §section] tag. Every code block is self-checking and passed on
  CPython 3.14.3 with pandas 3.1.2, pyarrow 26.0.1 and numpy 2.5.5.
  Pandas Cookbook 3e (2024) targets pandas 2.x; where pandas 3.0 (Jan 2026)
  changed behaviour, the pandas 3.0 release notes win and the difference is noted.
sources:
  PDC: "William Ayd & Matthew Harrison, Pandas Cookbook, 3rd Edition (Packt, 2024). https://learning.oreilly.com/library/view/-/9781836205876/"
  PD3: "pandas docs, What's new in 3.0.0 (January 21, 2026). https://pandas.pydata.org/docs/whatsnew/v3.0.0.html"
  PD-ASOF: "pandas API reference, pandas.merge_asof. https://pandas.pydata.org/docs/reference/api/pandas.merge_asof.html"
  PD-MERGE: "pandas API reference, pandas.merge. https://pandas.pydata.org/docs/reference/api/pandas.merge.html"
  PD-PARQUET: "pandas API reference, pandas.read_parquet. https://pandas.pydata.org/docs/reference/api/pandas.read_parquet.html"
  PD-SQL: "pandas API reference, pandas.read_sql. https://pandas.pydata.org/docs/reference/api/pandas.read_sql.html"
  PD-ORC: "pandas API reference, pandas.read_orc / read_feather. https://pandas.pydata.org/docs/reference/api/pandas.read_orc.html"
---

# 3. Pandas Features

pandas 3 for data engineers: explicit indexing, vectorized masks, agg vs transform, safe merges and merge_asof, nullable dtypes, time zones, chunked reads and Parquet pushdown.

> **pandas 3.0 changed two defaults you will meet everywhere** [PD3 §Dedicated string data type by default, §Consistent copy/view behaviour with Copy-on-Write]
> 1. **Strings get a dedicated `str` dtype** (PyArrow-backed when PyArrow is installed) instead of `object`. It holds only strings or missing values, and the missing value is `NaN`. Code that checks `dtype == object` breaks.
> 2. **Copy-on-Write is always on.** Every indexing result and every method result *behaves as a copy*. **Chained assignment (`df[df.x > 0]["y"] = 1`) never works**, `SettingWithCopyWarning` is gone, and defensive `.copy()` calls are unnecessary. Internally pandas still shares memory and copies only when something writes.
> pandas 3.0 needs Python 3.11+ and adds `pd.col("a") + pd.col("b")` expressions for `assign`.

## 3.1 Indexing: `.loc`, `.iloc`, `.at`, `.iat` and MultiIndex

- `ser[3]` looks up the **label** 3, not position 3, unless the index is the default `RangeIndex`. The same code silently changes meaning when the index changes. Always say what you mean: `.iloc` for position, `.loc` for label. [PDC ch2 §Basic selection from a Series, §Position-based selection of a Series]
- On a DataFrame, `df["col"]` selects columns, but `df[0:2]` slices **rows**. [PDC ch2 §Basic selection from a DataFrame]
- `.iloc` takes `[rows, cols]` positions, and slices exclude the end. `.loc` takes labels, and **label slices include both ends**. The typical use is positions for rows and labels for columns. [PDC ch2 §Position-based selection of a DataFrame, §Label-based selection from a DataFrame]
- `.at` and `.iat` are the scalar-only versions of `.loc` and `.iloc`.
- MultiIndex: `.loc` takes tuples to select across levels; `pd.IndexSlice` and `xs` slice inner levels. [PDC ch2 §Selection with a MultiIndex]
- Assign with `.loc` and `.iloc` on the object itself. Mutation is slower than reading, so change data before loading it when you can. [PDC ch2 §Item assignment with .loc and .iloc; ch10 §Avoid mutating data]

```python
import pandas as pd

ser = pd.Series(["a", "b", "c"], index=[2, 1, 0])
assert ser[2] == "a"                   # label 2, NOT position 2
assert ser.iloc[2] == "c"              # position 2
assert list(ser.iloc[:2]) == ["a", "b"]

df = pd.DataFrame({"amt": [10, 20, 30, 40]}, index=list("wxyz"))
assert list(df.loc["x":"z", "amt"]) == [20, 30, 40]      # label slice: end INCLUDED
assert list(df.iloc[1:3, 0]) == [20, 30]                  # position slice: end excluded
assert df.at["y", "amt"] == 30 and df.iat[2, 0] == 30
assert len(df[0:2]) == 2                                  # [] with a slice -> rows

mi = pd.DataFrame(
    {"sales": [1, 2, 3, 4]},
    index=pd.MultiIndex.from_tuples([("EU", 2025), ("EU", 2026), ("US", 2025), ("US", 2026)],
                                    names=["region", "year"]))
assert mi.loc[("US", 2026), "sales"] == 4
assert list(mi.loc[pd.IndexSlice[:, 2026], "sales"]) == [2, 4]
assert list(mi.xs(2025, level="year")["sales"]) == [1, 3]

# pandas 3.0 Copy-on-Write: chained assignment never modifies the original
orders = pd.DataFrame({"status": ["new", "paid"], "fee": [0.0, 0.0]})
try:
    orders[orders["status"] == "paid"]["fee"] = 9.9       # writes into a temporary copy
except Exception:
    pass
assert orders["fee"].tolist() == [0.0, 0.0]
orders.loc[orders["status"] == "paid", "fee"] = 9.9       # the one correct way
assert orders["fee"].tolist() == [0.0, 9.9]

col = orders["fee"]                                       # a "copy" (lazily)
col.iloc[0] = 100.0
assert orders.loc[0, "fee"] == 0.0                        # original untouched
assert str(pd.Series(["a"]).dtype) == "str"               # pandas 3 string dtype
```

## 3.2 Vectorized operations and boolean masking

- **Vectorized** methods (`ser.sum()`, `ser * 2`, `.str` and `.dt` accessors) run the loop in C, without the Python interpreter. Explicit Python loops over rows are much slower. [PDC ch10 §Use vectorized functions instead of loops]
- Boolean masks are the standard way to filter rows. Combine them with `&`, `|` and `~`, and **wrap each comparison in parentheses** (`&` binds tighter than `>`). `isin`, `between` and `where`/`mask` cover common cases. [PDC ch2 §Selection/filtering via Boolean arrays]
- Arithmetic aligns on index labels, and a label missing from one side gives NaN. [PDC ch5 §Basic pd.Series arithmetic]

```python
import time
import numpy as np
import pandas as pd

df = pd.DataFrame({"amt": np.arange(200_000, dtype="int64"),
                   "cur": np.where(np.arange(200_000) % 2 == 0, "USD", "INR")})

mask = (df["amt"] > 100) & (df["cur"] == "USD")           # parentheses required
assert mask.sum() == len(df[(df.amt > 100) & (df.cur == "USD")])
assert df["amt"].between(10, 12).sum() == 3               # inclusive both ends
assert df.loc[df["cur"].isin(["INR"]), "amt"].iloc[0] == 1

t0 = time.perf_counter(); total = 0
for v in df["amt"]:
    total += v
loop = time.perf_counter() - t0
t0 = time.perf_counter(); vec = df["amt"].sum(); fast = time.perf_counter() - t0
assert total == vec and fast < loop                       # same answer, vectorized wins

a = pd.Series([1, 2], index=["x", "y"])
b = pd.Series([10, 20], index=["y", "z"])
s = a + b
assert s["y"] == 12 and s[["x", "z"]].isna().all()        # label alignment -> NaN
assert a.add(b, fill_value=0)["x"] == 1
```

## 3.3 `groupby`, aggregations, `transform` and window functions

- `groupby(...).agg(...)` **reduces** each group to one row. `transform(...)` returns a result **the same shape as the input**, aligned to the original rows, which makes it the tool for "percent of group total" or adding a group mean to each row. [PDC ch5 §Aggregations, §Transformations; ch8 §Group by basics]
- Named aggregation: `agg(total=("amt", "sum"))`.
- `groupby.apply` passes each group's *whole DataFrame* to your function. It's flexible but slow, its behaviour is ambiguous, and it tends to break between pandas releases. Use it **only as a last resort**, after `agg` and `transform`. [PDC ch8 §Group by apply]
- **Windows** [PDC ch8 §Window operations]:
  - `rolling(n)` looks back over n rows; a window that isn't full gives NaN unless you set `min_periods`. `center=True` centres the window, and time-based windows such as `"7D"` use a datetime index.
  - `expanding()` grows from the first row.
  - `ewm()` weights recent rows more.
  - Window results may come back as float even for `Int64` input, so cast back if needed.
  - `groupby(...).rolling(...)` gives per-group windows.

```python
import pandas as pd

df = pd.DataFrame({
    "store": ["A", "A", "A", "B", "B"],
    "day": pd.to_datetime(["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-01", "2026-12-02"]),
    "amt": [10, 20, 30, 5, 15]})

agg = df.groupby("store").agg(total=("amt", "sum"), orders=("amt", "size"))
assert agg.loc["A"].tolist() == [60, 3] and agg.shape == (2, 2)          # reduced

df["pct_of_store"] = df["amt"] / df.groupby("store")["amt"].transform("sum")
assert len(df) == 5 and round(df.loc[0, "pct_of_store"], 4) == round(10 / 60, 4)  # same shape

df = df.sort_values(["store", "day"])
df["running"] = df.groupby("store")["amt"].cumsum()
assert df["running"].tolist() == [10, 30, 60, 5, 20]

roll = df["amt"].rolling(2).sum()
assert pd.isna(roll.iloc[0]) and roll.iloc[1] == 30                         # incomplete window
assert df["amt"].rolling(2, min_periods=1).sum().iloc[0] == 10

a = df[df.store == "A"].set_index("day")["amt"]
assert a.rolling("2D").sum().tolist() == [10.0, 30.0, 30.0]                 # time window: gap on 12-03
assert a.expanding().mean().tolist() == [10.0, 15.0, 20.0]
ew = a.ewm(span=2, adjust=False).mean()
assert ew.iloc[-1] > a.mean()                                               # recent values weigh more

per_store = df.groupby("store")["amt"].rolling(2, min_periods=1).mean()
assert per_store.loc[("B", 4)] == 10.0                                      # windows never cross groups
```

## 3.4 Joins, merges, concatenation, `merge_asof` and reshaping

**`pd.merge`** [PDC ch7 §Merging DataFrames with pd.merge; PD-MERGE]
- The default is an **inner** join; `how` can be `left`, `right`, `outer` or `cross`.
- `indicator=True` adds `_merge` (`left_only`, `right_only`, `both`), which is useful for reconciliation.
- Overlapping column names get `_x`/`_y` suffixes, or your own via `suffixes=`. Use `left_on`/`right_on` for differently named keys.
- **`validate="one_to_one"` / `"many_to_one"`** raises if keys are duplicated where they shouldn't be, catching row explosion before it happens.
- **Null keys match each other**, unlike SQL joins, which can create unexpected rows. Drop or fill null keys first.

**`pd.concat`** stacks objects vertically or side by side and only supports inner or outer alignment. [PDC ch7 §Concatenating pd.DataFrame objects]

**`merge_asof`** is a left join on the *nearest* key rather than an equal one [PD-ASOF]:
- Both sides **must be sorted by the key**.
- `direction` can be `backward` (last row with key ≤ the left key, the default), `forward` or `nearest`.
- `by=` matches exact keys first, `tolerance=` caps the distance, and `allow_exact_matches` controls whether equal keys count.
- Classic use: attach the latest exchange rate, price or dimension version that was valid at each event's time.

**Reshaping** [PDC ch7 §Reshaping with stack/unstack, melt, pivot and pivot_table, explode]
- `melt`: wide to long.
- `pivot`: long to wide, and fails on duplicate entries.
- `pivot_table`: long to wide with aggregation, so duplicates are allowed.
- `stack`/`unstack`: move a level between rows and columns.
- `explode`: one row per list element.

```python
import pandas as pd

orders = pd.DataFrame({"cust": [1, 2, 2, None], "amt": [10, 20, 30, 40]})
custs = pd.DataFrame({"cust": [1, 2, 3, None], "name": ["ana", "bo", "cy", "ghost"]})

m = orders.merge(custs, on="cust", how="outer", indicator=True)
assert set(m["_merge"]) == {"both", "right_only"}
assert m.loc[m["amt"] == 40, "name"].item() == "ghost"     # NaN key matched NaN key!
clean = orders.dropna(subset=["cust"]).merge(custs.dropna(subset=["cust"]), on="cust",
                                             validate="many_to_one")
assert len(clean) == 3

dup_dim = pd.concat([custs, custs.iloc[[0]]])              # dimension with a duplicate key
try:
    orders.merge(dup_dim, on="cust", validate="many_to_one")
except pd.errors.MergeError:
    pass                                                    # caught before rows multiply

trades = pd.DataFrame({"ts": pd.to_datetime(["10:00:01", "10:00:05", "10:00:09"]),
                       "pair": ["USDINR", "USDINR", "EURINR"], "qty": [1, 2, 3]})
rates = pd.DataFrame({"ts": pd.to_datetime(["10:00:00", "10:00:04", "10:00:08", "09:59:00"]),
                      "pair": ["USDINR", "USDINR", "USDINR", "EURINR"],
                      "rate": [83.1, 83.2, 83.3, 90.0]}).sort_values("ts")
j = pd.merge_asof(trades.sort_values("ts"), rates, on="ts", by="pair", direction="backward")
assert j["rate"].tolist() == [83.1, 83.2, 90.0]            # latest rate at or before each trade
j2 = pd.merge_asof(trades.sort_values("ts"), rates, on="ts", by="pair",
                   tolerance=pd.Timedelta("30s"))
assert pd.isna(j2.loc[j2.pair == "EURINR", "rate"]).all()   # 70s-old rate rejected

wide = pd.DataFrame({"sku": ["a", "b"], "jan": [1, 2], "feb": [3, 4]})
long = wide.melt(id_vars="sku", var_name="month", value_name="units")
assert long.shape == (4, 3)
back = long.pivot(index="sku", columns="month", values="units")
assert back.loc["b", "feb"] == 4
dupes = pd.concat([long, long])
try:
    dupes.pivot(index="sku", columns="month", values="units")
except ValueError:
    pass                                                    # pivot refuses duplicates
assert dupes.pivot_table(index="sku", columns="month", values="units", aggfunc="sum").loc["a", "jan"] == 2
tags = pd.DataFrame({"id": [1], "tags": [["x", "y"]]}).explode("tags")
assert tags["tags"].tolist() == ["x", "y"]
```

## 3.5 Nullable dtypes and PyArrow-backed types

**History.** pandas began on NumPy, whose integer and boolean types can't hold a missing value. So pandas used `np.nan`, which is really an IEEE floating-point value. Consequences of the defaults [PDC ch3 §Missing value handling, §NumPy type system, the object type, and pitfalls]:
- One missing value turns an `int64` column into `float64`. That's slower, and large integers lose precision.
- A missing value turns a boolean column into `object`, which accepts *anything*.
- Datetimes use a separate sentinel, `NaT`.

**Extension (nullable) dtypes** (`Int64`, `Float64`, `boolean`, `string`) use `pd.NA` without changing the column's type. Ways to get them:
- `convert_dtypes()`.
- `dtype_backend="numpy_nullable"` on readers.
- `dtype_backend="pyarrow"`, or explicit `"int64[pyarrow]"`, for PyArrow types, which also include decimals, lists and timestamps with a timezone.
- Filling missing values with 0 and casting back changes the data, so counts and means come out different.
[PDC ch3 §Integral types, §Missing value handling, §PyArrow decimal types, §PyArrow List types]

**`object` dtype** is "one of the worst" choices: it enforces nothing and is slow. In pandas 3 strings default to `str`. [PDC ch3 §NumPy type system...; ch10 §Avoid dtype=object; PD3 §Dedicated string data type by default]

```python
import decimal
import pandas as pd
import pyarrow as pa

legacy = pd.Series([1, None, 3])
assert str(legacy.dtype) == "float64"                       # int silently became float
nullable = pd.Series([1, None, 3], dtype="Int64")
assert str(nullable.dtype) == "Int64" and nullable[1] is pd.NA
assert nullable.sum() == 4 and nullable.mean() == 2.0       # NA skipped, not zero
assert legacy.fillna(0).astype(int).mean() == 4 / 3         # filling changes the answer

big = 2**53 + 1
assert int(pd.Series([big, None]).iloc[0]) != big           # float64 loses precision
assert pd.Series([big, None], dtype="Int64").iloc[0] == big

flags = pd.Series([True, None])
assert str(flags.dtype) == "object"                         # legacy: anything goes
assert str(pd.Series([True, None], dtype="boolean").dtype) == "boolean"

s = pd.Series(["a", None])
assert str(s.dtype) == "str" and pd.isna(s[1])              # pandas 3 default
try:
    s.iloc[0] = 42                                          # str dtype only holds strings
except TypeError:
    pass

conv = pd.DataFrame({"i": [1, None], "f": [1.5, None], "b": [True, None]}).convert_dtypes()
assert [str(t) for t in conv.dtypes] == ["Int64", "Float64", "boolean"]

dec = pd.Series([decimal.Decimal("0.10"), decimal.Decimal("0.20")],
                dtype=pd.ArrowDtype(pa.decimal128(10, 2)))
assert dec.sum() == decimal.Decimal("0.30")                  # exact money math
assert 0.1 + 0.2 != 0.3                                      # unlike float
lists = pd.Series([[1, 2], [3]], dtype=pd.ArrowDtype(pa.list_(pa.int64())))
assert lists.list.len().tolist() == [2, 1]
```

## 3.6 Missing values, date/time parsing and timezones

- Test with `pd.isna`/`notna`, which work across all missing-value markers. Never compare `== np.nan`, which is always False. Clean with `fillna`, `ffill`/`bfill`, `dropna(subset=...)` and `interpolate`. [PDC ch3 §Missing value handling]
- **The most common timestamp bug is timezones.** A source sends midnight UTC, someone converts it to US Eastern local time, then truncates to a date, and the row moves to the *previous day*, which skews weekly, monthly and yearly buckets. [PDC ch9 §Timezone handling]
  - *Naive* timestamps have no zone (`dt.tz is None`). *Aware* ones do.
  - `tz_localize` *attaches* a zone to naive times.
  - `tz_convert` *changes* the zone of aware times (the same instant).
  - Store and compute in UTC, and convert only for display.
- Parse with `pd.to_datetime(..., format=..., utc=True)`. `errors="coerce"` turns unparseable values into `NaT` instead of raising, so count them afterwards.

```python
import numpy as np
import pandas as pd

s = pd.Series([1.0, np.nan, 3.0])
assert (s == np.nan).sum() == 0 and s.isna().sum() == 1     # never compare to NaN
assert s.ffill().tolist() == [1.0, 1.0, 3.0]
assert s.interpolate().tolist() == [1.0, 2.0, 3.0]

utc = pd.to_datetime(pd.Series(["2024-01-01T00:00:00Z", "2024-07-01T00:00:00Z"]), utc=True)
assert str(utc.dt.tz) == "UTC"
ny = utc.dt.tz_convert("America/New_York")                  # same instants, NY wall clock
assert (ny == utc).all()
assert ny.dt.date.astype(str).tolist() == ["2023-12-31", "2024-06-30"]   # the classic off-by-one
assert utc.dt.date.astype(str).tolist() == ["2024-01-01", "2024-07-01"]
assert [ny.iloc[0].utcoffset().total_seconds() / 3600,
        ny.iloc[1].utcoffset().total_seconds() / 3600] == [-5.0, -4.0]   # EST vs EDT

naive = pd.Series(pd.to_datetime(["2026-03-08 01:30"]))
assert naive.dt.tz is None
local = naive.dt.tz_localize("America/New_York")            # attach a zone (no shift)
assert local.dt.tz_convert("UTC").iloc[0].hour == 6

raw = pd.Series(["2026-12-21", "21/12/2026", "garbage"])
parsed = pd.to_datetime(raw, format="%Y-%m-%d", errors="coerce")
assert parsed.isna().sum() == 2                              # count what failed, don't hide it
```

## 3.7 Chunked reading and writing (`chunksize`)

To handle a CSV bigger than memory [PDC ch4 §CSV – strategies for reading large files]:
1. Read a sample (`nrows=1000`) and check `info(memory_usage="deep")`.
2. Pass explicit, smaller `dtype=` values (`Int16`, `float32`) and check that `describe()` hasn't changed.
3. Read low-cardinality text as strings and convert to `category` afterwards. Passing `category` in `dtype=` uses NaN as the missing value.
4. Skip unneeded columns with `usecols=`.
5. Stream with `chunksize=`, which returns an iterator of DataFrames, and aggregate as you go.

`read_sql` also takes `chunksize` and then returns an iterator. [PD-SQL] For writes, `to_sql(chunksize=..., method="multi")` batches inserts, and `to_csv(mode="a", header=False)` appends chunk by chunk.

```python
import io, sqlite3
import numpy as np
import pandas as pd

n = 50_000
csv = io.StringIO()
pd.DataFrame({"id": np.arange(n), "region": np.random.default_rng(0).choice(["EU", "US", "IN"], n),
              "amt": np.random.default_rng(1).integers(1, 1000, n),
              "notes": ["x" * 20] * n}).to_csv(csv, index=False)

csv.seek(0)
full = pd.read_csv(csv)
csv.seek(0)
lean = pd.read_csv(csv, usecols=["region", "amt"], dtype={"amt": "int16", "region": "str"})
lean["region"] = lean["region"].astype("category")
assert lean.memory_usage(deep=True).sum() < full.memory_usage(deep=True).sum() / 5
assert lean["amt"].sum() == full["amt"].sum()                      # same numbers, far less RAM

csv.seek(0)
totals, chunks = {}, 0
for chunk in pd.read_csv(csv, chunksize=10_000, usecols=["region", "amt"]):
    chunks += 1
    for region, amt in chunk.groupby("region")["amt"].sum().items():
        totals[region] = totals.get(region, 0) + amt
assert chunks == 5
assert totals == full.groupby("region")["amt"].sum().to_dict()      # streamed == in-memory

con = sqlite3.connect(":memory:")
full[["id", "amt"]].to_sql("orders", con, index=False, chunksize=5_000, method="multi")
it = pd.read_sql("SELECT * FROM orders", con, chunksize=20_000)
sizes = [len(c) for c in it]
assert sizes == [20_000, 20_000, 10_000]
```

## 3.8 Parquet, ORC and Feather I/O with column pruning and predicate pushdown

- For storing DataFrames, **Parquet is the best general-purpose format** [PDC ch4 §Apache Parquet]:
  - It stores **type metadata**, so dtypes survive a round trip, unlike CSV.
  - It supports **partitioning** into directories such as `year=2026/` and reads a whole directory as one table.
  - It's queryable on disk, parallel and compressed.
  - It should replace CSV except for legacy exchange.
- **Column pruning:** `columns=[...]` reads only those columns, which is cheap because the format is columnar. **Predicate pushdown:** `filters=[("region", "==", "EU")]` (a list of tuples, or a list of lists for OR) lets the engine skip partitions and row groups. [PDC ch4 §Apache Parquet; PD-PARQUET]
- **ORC** (`read_orc`) is another columnar format. **Feather** (Arrow IPC) is for fast local serialization of tables. Both need PyArrow and accept `columns=`. [PD-ORC] *Platform note (found while testing):* on Windows, pyarrow's ORC writer fails on timestamp columns unless the IANA time-zone database is installed and `TZDIR` points to it. Linux containers usually have `/usr/share/zoneinfo`.
- pandas 3.0 added `read_iceberg`/`to_iceberg`. [PD3 §Other enhancements]

```python
import tempfile
from pathlib import Path
import pandas as pd
import pyarrow.parquet as pq

df = pd.DataFrame({"year": [2025, 2025, 2026, 2026], "region": ["EU", "US", "EU", "US"],
                   "sales": pd.array([1, 2, 3, None], dtype="Int64"),
                   "ts": pd.to_datetime(["2025-01-01", "2025-02-01", "2026-01-01", "2026-02-01"], utc=True)})

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp) / "sales"
    df.to_parquet(root, partition_cols=["year"], index=False)
    assert sorted(p.name for p in root.iterdir()) == ["year=2025", "year=2026"]

    one = pd.read_parquet(root, columns=["region", "sales"], filters=[("year", "==", 2026)])
    assert one.shape == (2, 2) and one["sales"].isna().sum() == 1       # pruned + pushed down
    assert str(one["sales"].dtype) == "Int64"                            # dtype round-tripped

    either = pd.read_parquet(root, filters=[[("region", "==", "EU")], [("sales", ">", 1)]])
    assert len(either) == 3                                               # OR of two conditions

    f = Path(tmp) / "flat.parquet"
    df.to_parquet(f, row_group_size=2, index=False)
    meta = pq.ParquetFile(f).metadata
    assert meta.num_row_groups == 2                                       # unit the filters skip
    stats = meta.row_group(0).column(0).statistics
    assert (stats.min, stats.max) == (2025, 2025)                         # min/max enable skipping

    csvf = Path(tmp) / "flat.csv"
    df.to_csv(csvf, index=False)
    assert str(pd.read_csv(csvf)["ts"].dtype) == "str"                    # CSV forgets types

    df.drop(columns="ts").to_orc(Path(tmp) / "x.orc", index=False)   # see Windows note above
    assert pd.read_orc(Path(tmp) / "x.orc", columns=["region"]).shape == (4, 1)
    df.to_feather(Path(tmp) / "x.feather")
    assert pd.read_feather(Path(tmp) / "x.feather", columns=["sales"])["sales"].sum() == 6
```

## 3.9 `apply`, `map` and `pipe` vs native vectorization

From the Cookbook's comparison [PDC ch5 §Aggregations, §Transformations, §Map, §Apply, §Chaining with .pipe]:
- **`.agg` reduces, `.transform` keeps the shape, `.map` works element by element.** Each has a clear meaning.
- **`.apply` can behave like any of the three.** On a Series it works element-wise like `map`. On a DataFrame it passes each column, or each row with `axis=1`, as a Series, and depending on what you return it acts like `agg` or `transform`. Because pandas has to guess the result shape, try `agg`, `transform` and `map` (and vectorized expressions) first.
- `.map` calls a Python function per element. Use it only when elements really need individual handling, such as mixed types.
- `.pipe(func)` writes a sequence of DataFrame-to-DataFrame steps as a chain. It's a matter of style, not speed: pandas has no query optimizer that would make a chain faster. [PDC ch5 §Chaining with .pipe]
- Low-cardinality strings: convert to `category` (dictionary encoding) to save a lot of memory. [PDC ch10 §Dictionary-encode low cardinality data]

```python
import time
import numpy as np
import pandas as pd

df = pd.DataFrame({"qty": np.arange(1, 100_001), "price": np.full(100_000, 2.5)})

t0 = time.perf_counter(); a = df.apply(lambda r: r["qty"] * r["price"], axis=1); t_apply = time.perf_counter() - t0
t0 = time.perf_counter(); v = df["qty"] * df["price"]; t_vec = time.perf_counter() - t0
assert a.equals(v) and t_vec * 20 < t_apply                  # row-wise apply is far slower

tier = np.select([df["qty"] < 10, df["qty"] < 1000], ["small", "mid"], default="large")
assert (pd.Series(tier).value_counts()["small"]) == 9        # vectorized if/elif/else

mixed = pd.Series([1, [2, 4], 3])
assert mixed.map(lambda x: sum(x) / len(x) if isinstance(x, list) else x).tolist() == [1, 3.0, 3]

def add_total(d):
    return d.assign(total=d["qty"] * d["price"])
def big_only(d, threshold):
    return d[d["total"] > threshold]
out = df.pipe(add_total).pipe(big_only, threshold=249_990)
assert out["qty"].tolist() == [99_997, 99_998, 99_999, 100_000]
assert df.assign(total=pd.col("qty") * pd.col("price"))["total"].iloc[-1] == 250_000.0  # pandas 3 pd.col

colors = pd.Series(np.random.default_rng(0).choice(["red", "green", "blue"], 300_000))
as_cat = colors.astype("category")
assert as_cat.memory_usage(deep=True) * 5 < colors.memory_usage(deep=True)
```
