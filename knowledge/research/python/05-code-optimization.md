---
section: "5. Code Optimization"
status: "5.1–5.6 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Code blocks are self-checking and run under
  CPython 3.14.3 with numpy 2.5, pandas 3.1, pyarrow 26, orjson and msgpack
  (see knowledge/research/requirements.txt). The Python docs read are the
  3.15.3 docs, which were current on the research date; where 3.15 differs from
  the 3.14 runtime used for the checks, the text says so. Timing claims are
  the book's measurements on its authors' hardware, not ours; our asserts check
  behaviour and operation counts, never wall-clock speed, so they cannot flake.
sources:
  HPP3: "Micha Gorelick & Ian Ozsvald, High Performance Python, 3rd ed. (O'Reilly, 2025). https://learning.oreilly.com/library/view/-/9781098165956/"
  PY-TC: "Python 3.15 docs, Time complexity of operations on built-in types. https://docs.python.org/3/builtins/time-complexity.html"
  PY-COLL: "Python docs, collections (deque). https://docs.python.org/3/library/collections.html"
  PY-HEAPQ: "Python docs, heapq. https://docs.python.org/3/library/heapq.html"
  PY-TIMEIT: "Python docs, timeit. https://docs.python.org/3/library/timeit.html"
  PY-PROFILE: "Python 3.15 docs, profile / profiling.tracing / pstats. https://docs.python.org/3/library/profile.html"
  NP-BCAST: "NumPy docs, Broadcasting. https://numpy.org/doc/stable/user/basics.broadcasting.html"
  PD-PERF: "pandas docs, Enhancing performance. https://pandas.pydata.org/docs/user_guide/enhancingperf.html"
  PD-MIG: "pandas docs, Migration guide for pandas 3.0 (Copy-on-Write). https://pandas.pydata.org/docs/user_guide/migration.html"
  ARROW-IPC: "Apache Arrow docs, Streaming, Serialization, and IPC. https://arrow.apache.org/docs/python/ipc.html"
  ORJSON: "orjson README. https://github.com/ijl/orjson"
  MSGPACK: "msgpack-python README. https://github.com/msgpack/msgpack-python"
  FP: "Luciano Ramalho, Fluent Python, 2nd ed. (O'Reilly, 2022). https://learning.oreilly.com/library/view/-/9781492056348/"
---

# 5. Code Optimization

Making Python data code faster: profile first, pick the right data structure, vectorize with NumPy, stream with backpressure, batch I/O and avoid needless copies.

**Order of work** [HPP3 ch2 §Profiling Efficiently, §Using the cProfile Module, §Strategies to Profile Your Code Successfully]
1. **Profile first.**
2. Form a hypothesis about what's slow, then measure. The authors' blunt warning: your gut feeling *will* be wrong.
3. Optimize only the bottleneck.
4. Keep unit tests running so the faster code stays correct.

Compiling or rewriting a block that isn't the bottleneck doesn't improve overall speed.

## 5.1 Algorithmic complexity and data structure selection (`set`, `dict`, `deque`, `heapq`)

**Costs in CPython** [PY-TC; PY-COLL; PY-HEAPQ]

| Structure | Fast operations | Slow operations | Notes |
|---|---|---|---|
| `list` | append, index: O(1) | `pop(k)`, `insert(k, x)`, `del l[k]`: O(n−k) (worst at the front); `x in l`: O(n) | The docs suggest `collections.deque` when you add or remove at both ends. |
| `dict` / `set` | lookup, insert, delete: O(1) **average** | Every O(1) becomes O(n) if all keys hash alike | Assumes a good hash with few collisions. |
| `deque` | Append and pop at **either** end: about O(1), thread-safe | — | `maxlen` makes a bounded buffer that drops items from the other end. |
| `heapq` | `heap[0]` is always the smallest; push and pop keep that invariant | — | `nlargest`/`nsmallest` work best for small n; for n=1 use `min`/`max`, for large n sort. `merge()` lazily merges already-sorted inputs, e.g. timestamped log files. |
| `frozendict` | Same costs as `dict` | — | Appears on the 3.15 page; not in the 3.14 runtime used here. |

**How dicts and sets work** [HPP3 ch4 §How Do Dictionaries and Sets Work?, §Resizing, §Hash Functions and Entropy]
- They are hash tables. A dict stays under two-thirds full (a set under three-fifths), starting at 8 buckets.
- Growing means rehashing every element. That's expensive, but amortized.
- A poor `__hash__` turns lookups into probing chains.
- The book's DE-relevant example: finding unique names with a list is O(n²), with a set it's O(n).

**Binary search.** On a sorted list, `bisect` gives O(log n) search. Sort once and search many times. [HPP3 ch3 §A More Efficient Search]

```python
import bisect, heapq
from collections import deque
from itertools import islice

class Counted:
    """Wraps a value and counts equality comparisons, so complexity is measured, not timed."""
    calls = 0
    def __init__(self, v): self.v = v
    def __eq__(self, other):
        Counted.calls += 1
        return self.v == other.v
    def __hash__(self): return hash(self.v)

items = [Counted(i) for i in range(10_000)]
needle = Counted(9_999)

Counted.calls = 0
assert needle in items                         # list: linear scan
list_cmp = Counted.calls
Counted.calls = 0
assert needle in set(items)                    # set: hash, then ~1 comparison
set_cmp = Counted.calls
assert list_cmp == 10_000 and set_cmp <= 2

class BadHash(Counted):
    def __hash__(self): return 42              # every key collides -> O(n) per lookup
bad = {BadHash(i) for i in range(500)}
Counted.calls = 0
assert BadHash(499) in bad
assert Counted.calls > 100                     # degraded to a probe chain

# deque as a bounded "last N events" buffer (e.g. recent errors for an alert payload)
recent = deque(maxlen=3)
for e in ["e1", "e2", "e3", "e4", "e5"]:
    recent.append(e)
assert list(recent) == ["e3", "e4", "e5"]
recent.appendleft("e0")                        # O(1) at the left end too
assert list(recent) == ["e0", "e3", "e4"]

# heapq: top-k largest files without sorting everything
sizes = {"a.parquet": 120, "b.parquet": 900, "c.parquet": 30, "d.parquet": 610}
assert heapq.nlargest(2, sizes, key=sizes.get) == ["b.parquet", "d.parquet"]
# merge already-sorted partitions lazily (no full re-sort, no full materialization)
p1, p2 = [(1, "x"), (4, "y")], [(2, "z"), (3, "w")]
assert list(heapq.merge(p1, p2)) == [(1, "x"), (2, "z"), (3, "w"), (4, "y")]

# bisect on a sorted list: O(log n) lookups, e.g. map an event time to a partition boundary
bounds = [0, 100, 200, 300]
assert bisect.bisect_right(bounds, 250) - 1 == 2
```

## 5.2 Profiling (`cProfile`, `pstats`, `line_profiler`, `scalene`) and benchmarking (`timeit`)

**Profiling basics** [HPP3 ch2 §Profiling Efficiently, §Using the cProfile Module, §Using line_profiler, §Combining CPU and Memory Profiling with Scalene, §Strategies to Profile Your Code Successfully]
- Profilers add overhead; the book cites 10–100× slowdowns as typical. So profile a representative, isolated piece of the system.

**The tools, in order**
1. A timing decorator or `%timeit` for a quick look.
2. **cProfile**, sorted by cumulative time (`-s cumulative`), to find the slow functions.
3. **line_profiler** on those functions (`@profile`, then `kernprof -l -v`) for per-line hit counts and time. The authors call it the strongest tool for CPU-bound problems.
4. **Scalene** profiles CPU, memory and GPU together with low overhead and needs no code changes. It splits time into Python, native and system time; system time points at I/O.
5. **py-spy** inspects a process that's already running.

**Stable benchmarks**
- Turbo Boost and battery power make timings drift. The book measured 3.3 s on a cold CPU with Turbo vs 5.6 s without.
- Stop background jobs, repeat runs, reboot and rerun.
- Add a **no-op `@profile`** so tests still pass when the profiler isn't loaded.

**Python 3.15 change** [PY-PROFILE]
- The pure-Python `profile` module is **deprecated in 3.15 and will be removed in 3.17**.
- `profiling.tracing` is the C deterministic profiler. `cProfile` remains a backward-compatible alias for it.
- `profiling.sampling` is a sampling profiler meant for production debugging.
- `pstats` still formats the results.
- On 3.14 (our runtime), use `cProfile`, which works in both versions.

**`timeit`** [PY-TIMEIT]
- `repeat()` returns a list of timings. **Take the `min()`**: higher values come from other processes interfering, not from your code varying.
- `timeit` **turns off garbage collection** while timing by default. Pass `'gc.enable()'` as setup to include GC cost.

```python
import cProfile, gc, io, pstats, timeit

def parse(rows):        return [r.split(",") for r in rows]
def to_int(rows):       return [[int(x) for x in r] for r in rows]

def pipeline(n):
    rows = [f"{i},{i+1},{i+2}" for i in range(n)]
    return sum(map(sum, to_int(parse(rows))))

prof = cProfile.Profile()
prof.enable()
result = pipeline(20_000)
prof.disable()
assert result == sum(3 * i + 3 for i in range(20_000))

out = io.StringIO()
stats = pstats.Stats(prof, stream=out).sort_stats(pstats.SortKey.CUMULATIVE)
stats.print_stats(5)
report = out.getvalue()
assert "pipeline" in report and "to_int" in report and "cumulative" in report
funcs = {k[2]: v for k, v in stats.stats.items()}       # (file, line, name) -> (cc, nc, tt, ct, callers)
assert funcs["to_int"][1] == 1                            # called once
assert funcs["to_int"][3] >= funcs["to_int"][2]           # cumulative >= own time

# timeit: repeat, then take the minimum
t = timeit.Timer("sorted(data)", setup="import random; data = random.sample(range(10_000), 10_000)")
runs = t.repeat(repeat=5, number=20)
assert len(runs) == 5 and min(runs) > 0

# timeit disables GC while timing unless setup re-enables it
probe = timeit.Timer("flags.append(gc.isenabled())", setup="import gc", globals={"flags": (flags := [])})
probe.timeit(number=1)
probe_on = timeit.Timer("flags.append(gc.isenabled())", setup="gc.enable()", globals={"flags": flags, "gc": gc})
probe_on.timeit(number=1)
assert flags == [False, True]

# a no-op @profile so tests pass without kernprof / memory_profiler injecting one [HPP3 ch2]
import builtins
profile = getattr(builtins, "profile", lambda f: f)
@profile
def hot(x): return x * 2
assert hot(21) == 42
```

## 5.3 Vectorization, NumPy broadcasting and delegating to C extensions

**Why NumPy is faster** [HPP3 ch6 §Aren't Python Lists Good Enough?, §Enter numpy, §Memory Allocations and In-Place Operations]
- Python lists hold pointers to boxed objects scattered in memory. NumPy stores values **contiguously** and loops in C.
- Book measurement for a vector norm: `numpy.dot` was **about 50× faster** than a pure-Python loop and 46.7× faster than a list comprehension.
- Allocating memory costs more than a cache miss. Preallocate and use **in-place** operations (`+=`, `out=`): the array's `id()` stays the same, so no new buffer was allocated.
- `numexpr` and `DataFrame.eval` do large expressions in cache-sized chunks, avoiding big temporaries. pandas doesn't warn you if numexpr isn't installed. [HPP3 ch6 §numexpr; HPP3 ch12 §Using Less RAM in NumPy with NumExpr; PD-PERF]

**Broadcasting rules** [NP-BCAST]
- Shapes are compared from the **trailing** dimension backwards.
- Two dimensions are compatible if they're **equal or one of them is 1**. Otherwise NumPy raises `ValueError: operands could not be broadcast together`.
- Broadcasting loops in C "without making needless copies of data".

**pandas row-wise work** [HPP3 ch7 §Applying a Function to Many Rows of Data, Examples 7-6 to 7-9]
- On the authors' benchmark, `iloc` in a loop was slowest, then `iterrows`, then `apply`. `apply(raw=True)` was faster still: it passes NumPy arrays and skips building a Series per row.
- A real vectorized column expression beats all of them.
- **Don't call `concat` repeatedly** inside a loop. Collect the parts and build the result once. [HPP3 ch7 §Building from Partial Results Rather than Concatenating]

**Compiling to C** [HPP3 ch8 §What Sort of Speed Gains Are Possible?, §When to Use Each Technology]
- Cython, Numba and PyPy help **Python-level loops that create many temporary objects**, often by one to two orders of magnitude.
- They **don't help** code that already calls vectorized NumPy, regex, string or database libraries, or I/O-bound code.
- Numba gives quick wins on numeric code. Cython is the most general but adds a "support tax". PyPy is strong unless you depend on C extensions like NumPy.

```python
import numpy as np
import pandas as pd

# broadcasting: per-column z-score with no Python loop, no tiled copies
X = np.arange(12, dtype=np.float64).reshape(4, 3)          # (4, 3)
mu, sd = X.mean(axis=0), X.std(axis=0)                    # (3,) each, aligns on trailing dim
Z = (X - mu) / sd
assert Z.shape == (4, 3) and np.allclose(Z.mean(axis=0), 0)
assert np.broadcast_shapes((4, 3), (3,)) == (4, 3)
assert np.broadcast_shapes((4, 1), (1, 3)) == (4, 3)      # a 1 stretches
try:
    np.broadcast_shapes((4, 3), (4,))                      # trailing 3 vs 4: incompatible
except ValueError as e:
    assert "broadcast" in str(e)

# broadcasting does not materialize the stretched operand
row = np.arange(3.0)
view = np.broadcast_to(row, (1_000_000, 3))
assert view.strides[0] == 0 and not view.flags.writeable   # zero-stride view, no copy

# in-place ops reuse the buffer (same id), out-of-place allocate a new one [HPP3 ch6]
a = np.ones(1_000)
before = id(a)
a += 1
assert id(a) == before
b = a + 1
assert id(b) != id(a)
np.multiply(a, 2, out=a)                                   # ufunc with out=
assert id(a) == before and a[0] == 4.0

# the pandas ladder: same answer, vectorized is the target
df = pd.DataFrame({"qty": np.arange(1, 6), "price": np.linspace(1.0, 5.0, 5)})
slow = [r.qty * r.price for r in df.itertuples()]
mid = df.apply(lambda r: r["qty"] * r["price"], axis=1)
raw = df[["qty", "price"]].apply(lambda a: a[0] * a[1], axis=1, raw=True)   # ndarray per row
fast = df["qty"] * df["price"]                                              # vectorized
assert slow == mid.tolist() == raw.tolist() == fast.tolist()

# build once instead of concat-in-a-loop
parts = [pd.DataFrame({"k": [i], "v": [i * i]}) for i in range(50)]
once = pd.concat(parts, ignore_index=True)
assert len(once) == 50 and once["v"].iloc[-1] == 49 * 49
```

## 5.4 Lazy evaluation, streaming pipelines and backpressure

**Generators** [HPP3 ch5 §Lazy Generator Evaluation, §Wrap-Up]
- A generator holds only the current value. It's single-pass ("online").
- The book's example scans 20 years of per-second data (631,152,000 points) that can't fit in RAM, using chained generators for read → group by day → filter anomalies.
- Besides saving memory, generators skip the cost of repeated `append`s.
- `itertools` provides the building blocks. In 3.12+, `itertools.batched` gives fixed-size chunks (see [[01-native-features]] 1.7).

**Backpressure** stops a fast producer from swamping a slow consumer.
- In pull-based generator pipelines, backpressure is built in: nothing is produced until the consumer asks.
- Across threads or async tasks, a **bounded** `queue.Queue(maxsize)` / `asyncio.Queue(maxsize)` blocks the producer when it's full, and a semaphore limits work in flight. [HPP3 ch9 §Asynchronous Web Crawler, Figure 9-4]
- On the book's benchmark, more concurrent requests gave **diminishing returns after about 250**. A real database had a throughput cap (100 req/s in their example), so they **flushed batches of 100**. [HPP3 ch9 §Batched CPU Workload, §Fully Asynchronous CPU Workload]

```python
import asyncio, io, itertools, queue, threading

calls = {"read": 0}
def read_lines(f):
    for line in f:                       # file objects are lazy iterators already
        calls["read"] += 1
        yield line.rstrip("\n")

def parse(lines):
    for line in lines:
        ts, v = line.split(",")
        yield int(ts), float(v)

def anomalies(rows, limit):
    return (r for r in rows if r[1] > limit)

src = io.StringIO("".join(f"{i},{i % 7}\n" for i in range(1_000_000)))
pipe = anomalies(parse(read_lines(src)), limit=5.5)
first3 = list(itertools.islice(pipe, 3))
assert first3 == [(6, 6.0), (13, 6.0), (20, 6.0)]
assert calls["read"] == 21               # pulled only what was needed (lazy, pull-based)

# backpressure with a bounded queue: producer cannot run ahead more than maxsize items
q = queue.Queue(maxsize=2)
max_seen = 0
def producer():
    for i in range(10):
        q.put(i)                         # blocks when full
    q.put(None)
t = threading.Thread(target=producer)
t.start()
got = []
while (item := q.get()) is not None:
    max_seen = max(max_seen, q.qsize())
    got.append(item)
t.join()
assert got == list(range(10)) and max_seen <= 2

# async: semaphore caps in-flight requests; batches flush every N results
async def main():
    sem, in_flight, peak, sent = asyncio.Semaphore(5), 0, 0, []
    async def call(i):
        nonlocal in_flight, peak
        async with sem:
            in_flight += 1
            peak = max(peak, in_flight)
            await asyncio.sleep(0)
            in_flight -= 1
            return i
    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(call(i)) for i in range(50)]
    results = [t.result() for t in tasks]
    for batch in itertools.batched(results, 20):          # 3.12+
        sent.append(len(batch))
    return peak, sent
peak, sent = asyncio.run(main())
assert peak <= 5 and sent == [20, 20, 10]
```

## 5.5 I/O batching, connection reuse and serialization (`orjson`, `msgpack`, Arrow)

**Batching and reuse**
- Every network call costs a fixed round-trip, so **batch** requests: SQS sends up to 10 messages, Snowflake loads files via `COPY`, `executemany` with server-side binds.
- **Reuse** clients and connections: one boto3 client per thread, the connector's session, SQLAlchemy's pool.
- See [[02-boto3]] 2.1 and 2.5, and [[04-snowflake-loading]] 4.1, 4.6 and 4.7.

**orjson** [ORJSON]
- `orjson.dumps` returns **`bytes`**, not `str`.
- It serializes `dataclass`, `datetime`, `UUID` and, with `OPT_SERIALIZE_NUMPY`, NumPy arrays natively.
- Non-`str` dict keys need `OPT_NON_STR_KEYS`.
- It doesn't deserialize to dataclasses and has no `object_hook`.
- It benchmarks as the fastest Python JSON library, according to its README.

**msgpack** [MSGPACK]
- A binary format, "like JSON … but faster and smaller".
- Current defaults: `Packer(use_bin_type=True)`, `Unpacker(raw=False)`, `strict_map_key=True` (guards against hash-DoS).
- `datetime` needs `default=`/`ext_hook`.
- `Unpacker` can read a stream incrementally.

**Arrow IPC** [ARROW-IPC]
- The Arrow **file** format supports random access and works with memory maps. The **streaming** format is for sequences of record batches.
- Reading from a zero-copy source returns batches **without allocating new memory**.
- Use it to hand columnar data between processes or services with no per-row encoding.

```python
import dataclasses, datetime as dt, io, json, uuid
import msgpack, numpy as np, orjson
import pyarrow as pa

@dataclasses.dataclass
class Event:
    id: uuid.UUID
    ts: dt.datetime
    amount: float

ev = Event(uuid.UUID(int=1), dt.datetime(2026, 12, 21, 2, 0, tzinfo=dt.timezone.utc), 9.5)
blob = orjson.dumps(ev)
assert isinstance(blob, bytes)                                   # bytes, not str
assert orjson.loads(blob) == {"id": "00000000-0000-0000-0000-000000000001",
                              "ts": "2026-12-21T02:00:00+00:00", "amount": 9.5}
try:
    json.dumps(dataclasses.asdict(ev))                           # stdlib can't do UUID/datetime
except TypeError:
    pass
assert orjson.dumps({1: "a"}, option=orjson.OPT_NON_STR_KEYS) == b'{"1":"a"}'
try:
    orjson.dumps({1: "a"})
except orjson.JSONEncodeError:
    pass
assert orjson.dumps(np.array([1, 2]), option=orjson.OPT_SERIALIZE_NUMPY) == b"[1,2]"

rec = {"id": 7, "tags": ["a", "b"], "payload": b"\x00\x01"}
packed = msgpack.packb(rec)                                      # use_bin_type=True default
assert msgpack.unpackb(packed) == rec                            # raw=False: str stays str
assert len(packed) < len(json.dumps({**rec, "payload": "AAE="}).encode())
unpacker = msgpack.Unpacker()                                    # streaming decode
unpacker.feed(packed[:5]); assert list(unpacker) == []           # incomplete: nothing yet
unpacker.feed(packed[5:]); assert list(unpacker) == [rec]

# Arrow IPC stream: columnar hand-off, zero-copy read from an in-memory buffer
batch = pa.record_batch({"id": pa.array(range(5)), "amt": pa.array([1.5] * 5)})
sink = io.BytesIO()
with pa.ipc.new_stream(sink, batch.schema) as w:
    w.write_batch(batch)
buf = pa.py_buffer(sink.getvalue())
pool_before = pa.total_allocated_bytes()
table = pa.ipc.open_stream(buf).read_all()
assert table.num_rows == 5 and table.column("amt").to_pylist() == [1.5] * 5
assert pa.total_allocated_bytes() - pool_before == 0             # zero-copy: no new buffers
```

## 5.6 Avoiding redundant copies, chained indexing and needless type conversions

**pandas 3.0 behaviour** [PD-MIG; HPP3 ch7 §Pandas's Internal Model]
- **Copy-on-Write is always on.** Selections behave as copies, but data is actually copied only when someone writes, so many defensive `.copy()` calls are now redundant.
- **Chained assignment (`df[col][mask] = v`) never updates `df`** and warns with `ChainedAssignmentError`. Use a single `df.loc[mask, col] = v`.
- Eager pandas operations create temporaries. The book suggests expecting **3–5× your data size** in peak RAM while manipulating DataFrames, and says pandas suits datasets **under about 10 GB**.

**Copies** [FP ch6 §Copies Are Shallow by Default]
- `list(x)`, `x[:]` and `copy.copy` are **shallow**. Nested mutables are still shared.
- `deepcopy` copies everything, even cycles.
- Copy only what you'll mutate.

**Needless conversions**
- Each `df.to_numpy()` → `list` → `DataFrame` round trip, or `astype(object)`, allocates and boxes every value.
- Arrow ↔ pandas conversion is zero-copy **only** for one-chunk integer or float columns with no nulls (see 6.6). [HPP3 ch7 §Arrow and NumPy]
- Prefer Arrow-backed strings (pandas 3's default `str` dtype) over Python objects. Keep numeric columns as NumPy unless you need nullable integers.

```python
import copy, warnings
import numpy as np
import pandas as pd

df = pd.DataFrame({"region": ["eu", "us", "eu"], "amt": [10.0, 20.0, 30.0]})

# chained assignment: never writes through in pandas 3 (and warns)
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    df["amt"][df["region"] == "eu"] = 0.0
assert df["amt"].tolist() == [10.0, 20.0, 30.0]                 # unchanged!
assert any("ChainedAssignment" in type(x.message).__name__ for x in w)
df.loc[df["region"] == "eu", "amt"] = 0.0                       # the correct single step
assert df["amt"].tolist() == [0.0, 20.0, 0.0]

# Copy-on-Write: a derived frame shares memory until written, so no defensive copy needed
sub = df[["amt"]]
assert np.shares_memory(sub["amt"].to_numpy(), df["amt"].to_numpy())
sub.loc[0, "amt"] = 99.0                                         # triggers the real copy
assert df.loc[0, "amt"] == 0.0 and sub.loc[0, "amt"] == 99.0

# shallow vs deep copies [FP ch6]
cfg = {"tables": ["a", "b"]}
shallow, deep = copy.copy(cfg), copy.deepcopy(cfg)
cfg["tables"].append("c")
assert shallow["tables"] == ["a", "b", "c"] and deep["tables"] == ["a", "b"]

# needless round trip: same values, two extra full allocations + boxing
round_trip = pd.DataFrame(df.to_numpy().tolist(), columns=df.columns)
assert round_trip["amt"].dtype == np.float64 and round_trip.equals(df)
assert df.astype(object)["amt"].dtype == object                  # boxed: slower, bigger
assert str(df["region"].dtype) == "str"                          # pandas 3 default string dtype
```
