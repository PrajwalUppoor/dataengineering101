---
section: "6. Memory Management"
status: "6.1–6.7 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Code blocks are self-checking under CPython 3.14.3
  (64-bit, Windows), numpy 2.5, pandas 3.1, pyarrow 26. Byte counts marked
  "measured here" come from that runtime and differ across versions and
  platforms, so the asserts compare sizes (A < B) instead of pinning exact
  numbers. The Python docs read are the 3.15.3 docs; version-specific GC
  behaviour is called out explicitly. Kubernetes behaviour comes from the docs
  only; no cluster was used.
sources:
  FP: "Luciano Ramalho, Fluent Python, 2nd ed. (O'Reilly, 2022), ch6. https://learning.oreilly.com/library/view/-/9781492056348/"
  HPP3: "Micha Gorelick & Ian Ozsvald, High Performance Python, 3rd ed. (O'Reilly, 2025). https://learning.oreilly.com/library/view/-/9781098165956/"
  PY-GC: "Python docs, gc. https://docs.python.org/3/library/gc.html"
  PY-WEAKREF: "Python docs, weakref. https://docs.python.org/3/library/weakref.html"
  PY-TRACEMALLOC: "Python docs, tracemalloc. https://docs.python.org/3/library/tracemalloc.html"
  PY-SYS: "Python docs, sys (getsizeof, intern). https://docs.python.org/3/library/sys.html"
  PY-DATAMODEL: "Python docs, Data model §__slots__. https://docs.python.org/3/reference/datamodel.html#slots"
  PY-MMAP: "Python docs, mmap. https://docs.python.org/3/library/mmap.html"
  PY-OS: "Python docs, os (process_cpu_count). https://docs.python.org/3/library/os.html"
  PY-MP: "Python docs, multiprocessing. https://docs.python.org/3/library/multiprocessing.html"
  PY-CF: "Python docs, concurrent.futures. https://docs.python.org/3/library/concurrent.futures.html"
  PD-SCALE: "pandas docs, Scaling to large datasets. https://pandas.pydata.org/docs/user_guide/scale.html"
  PD-CAT: "pandas docs, Categorical data §Memory usage. https://pandas.pydata.org/docs/user_guide/categorical.html"
  ARROW-MEM: "Apache Arrow docs, Memory and IO Interfaces. https://arrow.apache.org/docs/python/memory.html"
  ARROW-IPC: "Apache Arrow docs, Streaming, Serialization, and IPC. https://arrow.apache.org/docs/python/ipc.html"
  ARROW-PD: "Apache Arrow docs, Pandas Integration §Zero Copy Series Conversions, §Reducing Memory Use. https://arrow.apache.org/docs/python/pandas.html"
  K8S-RES: "Kubernetes docs, Resource Management for Pods and Containers. https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/"
  K8S-MEM: "Kubernetes docs, Assign Memory Resources to Containers and Pods. https://kubernetes.io/docs/tasks/configure-pod-container/assign-memory-resource/"
  K8S-EVICT: "Kubernetes docs, Node-pressure Eviction. https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/"
  CGROUP2: "Linux kernel docs, Control Group v2 §memory.max, §memory.peak. https://docs.kernel.org/admin-guide/cgroup-v2.html"
---

# 6. Memory Management

How Python uses memory and how to keep pipelines inside their limits: reference counting and the cycle collector, per-object overhead, leaks and weak references, streaming, downcasting and categoricals, mmap and Arrow, and container OOM limits.

## 6.1 Reference counting and generational garbage collection (`gc`)

**Reference counting** [FP ch6 §del and Garbage Collection]
- In CPython, every object counts the references to it. When the count reaches **zero, the object is destroyed immediately**: `__del__` runs if defined, then the memory is freed.
- `del` removes a *name*, not the object.
- Don't write `__del__` to release resources. Use context managers.

**The cycle collector** [FP ch6; PY-GC]
- Groups of objects that only reference each other never reach zero. The cycle collector, added in CPython 2.0, finds and frees them.
- The docs call it "optional": with no cycles, reference counting alone frees everything.

**Generations in 3.15 and 3.13** [PY-GC §set_threshold]
- New objects start in generation 0. Survivors move to older generations.
- A collection starts when allocations minus deallocations exceed `threshold0`. Generation 1 is also examined once generation 0 has been examined `threshold1` times.
- `gc.collect()` returns the number of objects it found unreachable, collected plus uncollectable.

**Version trap** [PY-GC]
- **3.14.0 made collection incremental.** Generation 1 was removed and `threshold2` ignored.
- **3.14.5 restored the 3.13 behaviour.**
- Measured here on 3.14.3: `gc.get_threshold()` returns `(2000, 10, 0)`. Don't hard-code threshold assumptions across patch releases.

**Tuning hooks** [PY-GC §freeze]
- `gc.disable()` turns off the automatic collector; reference counting keeps working.
- `gc.freeze()` moves every tracked object to a permanent generation that future collections skip.
- For pre-fork servers (fork without exec), the docs recommend `gc.disable()` early in the parent, `gc.freeze()` just before `fork()`, and `gc.enable()` in the children. This avoids copy-on-write page duplication.
- Since 3.14, POSIX `multiprocessing` defaults to `forkserver`, not `fork`. [PY-MP]

```python
import gc, weakref

class Node:
    def __init__(self, name): self.name, self.other = name, None

freed = []
a = Node("a")
weakref.finalize(a, freed.append, "a")
del a                                       # last reference gone -> destroyed immediately
assert freed == ["a"]                       # no gc.collect() needed: refcounting did it

gc.collect()
gc.disable()                                # automatic cycle collection off (refcounting still on)
try:
    x, y = Node("x"), Node("y")
    x.other, y.other = y, x                 # reference cycle
    weakref.finalize(x, freed.append, "x")
    del x, y                                # refcounts never reach zero
    assert "x" not in freed                 # leaked... until the cycle collector runs
    found = gc.collect()                    # explicit full collection
    assert "x" in freed and found >= 2      # returns number of unreachable objects found
finally:
    gc.enable()

assert len(gc.get_threshold()) == 3 and gc.get_threshold()[0] > 0
assert len(gc.get_count()) == 3
before = gc.get_freeze_count()
gc.freeze(); assert gc.get_freeze_count() >= before
gc.unfreeze(); assert gc.get_freeze_count() == 0
```

## 6.2 Object interning, `__slots__` and per-object overhead (`sys.getsizeof`, `pympler`, `tracemalloc`)

**Boxed primitives are expensive** [HPP3 ch12 §Objects for Primitives Are Expensive, §The array Module, §Understanding the RAM Used in a Collection]
- A list of 100 million references to the *same* object costs about 760 MB, because the list holds 8-byte pointers.
- 100 million *different* ints cost gigabytes: about 3,100 MB vs 760 MB for `array('q')`.
- `array` and NumPy store raw values contiguously.
- An `int` costs 28 bytes in Python 3.12, growing in 4-byte steps for larger values. An empty `list` costs 56 bytes plus 8 per slot.
- The book's warning: measure on your own machine rather than trust generic advice; it names GenAI answers specifically.

**`sys.getsizeof` measures the object itself, not what it references.** It calls `__sizeof__` and adds the GC header. For a container, that's the pointers only. Use the docs' recursive-sizeof recipe or `pympler.asizeof` for deep size. [PY-SYS; HPP3 ch12]

**`tracemalloc`** [PY-TRACEMALLOC]
- Tracks Python allocations by source line.
- `get_traced_memory()` returns `(current, peak)`. `take_snapshot()` and `compare_to()` show which lines grew.
- Start it at launch with `-X tracemalloc=N` or `PYTHONTRACEMALLOC=N`.

**`__slots__`** declares fixed attributes and denies the per-instance `__dict__` and `__weakref__`. The docs say the space saved "can be significant" and attribute lookup can be faster. A subclass gets a `__dict__` back unless it declares `__slots__` too. [PY-DATAMODEL §__slots__]
- Measured here (3.14.3), 100k instances with two attributes: about **96 B/instance plain vs about 56 B with `__slots__`**.
- A plain instance grows to about 160 B once its `__dict__` is materialized, e.g. by accessing `obj.__dict__`. CPython 3.14 keeps attribute values inline until then.

**Interning** [PY-SYS §intern; FP ch6 §Tricks Python Plays with Immutables]
- `sys.intern(s)` makes equal strings share one object, so lookups compare by identity. Useful for millions of repeated keys.
- Interned strings **aren't immortal**: keep a reference to the returned string.
- Literals and some tuples are shared by CPython as an optimization. Never rely on `is` for value equality.

```python
import sys, tracemalloc
from array import array
import numpy as np

class Plain:
    def __init__(self, x, y): self.x, self.y = x, y
class Slotted:
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x, self.y = x, y

def per_instance(cls, n=50_000):
    tracemalloc.start()
    objs = [cls(1, 2) for _ in range(n)]
    current, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    return current / n

plain, slotted = per_instance(Plain), per_instance(Slotted)
assert slotted < plain                          # measured here: ~56 vs ~96 bytes
assert not hasattr(Slotted(1, 2), "__dict__")
try:
    Slotted(1, 2).z = 3                         # no __dict__: new attributes rejected
except AttributeError:
    pass
class Child(Slotted): pass
assert hasattr(Child(1, 2), "__dict__")         # subclass without __slots__ gets __dict__ back

# getsizeof is shallow
rows = [list(range(1000)) for _ in range(10)]
assert sys.getsizeof(rows) < 200                # just 10 pointers + header
def deep(o, seen=None):
    seen = seen if seen is not None else set()
    if id(o) in seen: return 0
    seen.add(id(o))
    size = sys.getsizeof(o)
    if isinstance(o, (list, tuple, set)): size += sum(deep(i, seen) for i in o)
    if isinstance(o, dict): size += sum(deep(k, seen) + deep(v, seen) for k, v in o.items())
    return size
assert deep(rows) > 100 * sys.getsizeof(rows)

arr = np.arange(1_000_000, dtype=np.int64)
assert sys.getsizeof(arr) >= arr.nbytes == 8_000_000      # owning array counts its buffer
assert sys.getsizeof(arr[:10]) < 1_000                     # a view doesn't: same data, tiny number

# unboxed storage vs list of distinct ints [HPP3 ch12]
tracemalloc.start(); boxed = list(range(200_000)); b_cur = tracemalloc.get_traced_memory()[0]; tracemalloc.stop()
tracemalloc.start(); packed = array("q", range(200_000)); p_cur = tracemalloc.get_traced_memory()[0]; tracemalloc.stop()
assert p_cur < b_cur / 3                                    # 8 B/value vs pointer + int object

# snapshot diff points at the allocating line
tracemalloc.start()
s1 = tracemalloc.take_snapshot()
cache = [bytes(1000) for _ in range(1000)]                  # the "leak"
s2 = tracemalloc.take_snapshot()
tracemalloc.stop()
top = s2.compare_to(s1, "lineno")[0]
assert top.size_diff >= 1_000_000

# interning
k1 = "".join(["cust", "omer_id"]); k2 = "".join(["custo", "mer_id"])
assert k1 == k2 and k1 is not k2                            # runtime-built: two objects
assert sys.intern(k1) is sys.intern(k2)                     # interned: one shared object
```

## 6.3 Memory leaks, circular references and `weakref`

**Common Python leaks**
- Ever-growing module-level caches or registries.
- Closures and bound methods that keep large objects alive.
- Reference cycles through objects that hold external resources.
- `lru_cache` on methods, which keeps `self` alive.

To find one, diff `tracemalloc` snapshots (6.2) and use `gc.get_referrers` for debugging. `gc.set_debug(gc.DEBUG_LEAK)` reports what the collector finds. [PY-GC; PY-TRACEMALLOC]

**Weak references** [PY-WEAKREF; FP ch6]
- A weak reference "is not enough to keep the object alive". It doesn't raise the reference count.
- The docs name the main use: **caches or mappings holding large objects** that shouldn't stay alive just because they're in the cache.
- `WeakValueDictionary` drops an entry when its value dies. `WeakKeyDictionary` attaches side data to objects without owning them.
- `weakref.finalize` registers cleanup that runs at most once, more reliably than `__del__`.
- Not every type supports weak references: `int`, `str`, `tuple` and `list` instances don't, and neither do classes with `__slots__` unless `__weakref__` is listed.

```python
import functools, gc, weakref

class Frame:                                  # stands in for a big DataFrame / model
    def __init__(self, key): self.key, self.payload = key, bytearray(1_000_000)

# leak: strong cache keeps every frame forever
strong_cache = {}
def load_strong(key):
    if key not in strong_cache: strong_cache[key] = Frame(key)
    return strong_cache[key]
f = load_strong("orders"); del f
assert "orders" in strong_cache               # still held -> memory never released

# fix: weak-value cache shares live objects but doesn't keep them alive
weak_cache = weakref.WeakValueDictionary()
def load_weak(key):
    obj = weak_cache.get(key)
    if obj is None:
        obj = Frame(key); weak_cache[key] = obj
    return obj
f1, f2 = load_weak("orders"), load_weak("orders")
assert f1 is f2                               # deduplicated while in use
del f1, f2
assert "orders" not in weak_cache             # gone with the last strong reference

# side-table without ownership
meta = weakref.WeakKeyDictionary()
fr = Frame("x"); meta[fr] = {"rows": 10}
del fr
assert len(meta) == 0

# lru_cache on a method holds `self` alive (cache is on the function, keyed by self)
class Repo:
    @functools.lru_cache(maxsize=None)
    def lookup(self, k): return k * 2
r = Repo(); r.lookup(1)
probe = weakref.ref(r); del r; gc.collect()
assert probe() is not None                    # leaked via the cache
Repo.lookup.cache_clear(); gc.collect()
assert probe() is None

try:
    weakref.ref([1, 2])                       # lists can't be weakly referenced
except TypeError:
    pass
```

## 6.4 Streaming vs in-memory materialization, and generator pipelines

**Materializing has a cost.** A list holds the whole dataset at once. A generator or chunked reader holds one item or chunk. The book's example streams about 631 million per-second readings through chained generators, which wouldn't fit in RAM as lists. [HPP3 ch5 §Lazy Generator Evaluation, §Wrap-Up]

**pandas scaling advice** [PD-SCALE]
- **Load less data**: `columns=` on Parquet reads only those columns.
- **Use efficient dtypes**: see 6.5.
- **Use chunking**: `read_csv(chunksize=...)` and similar return an iterator of DataFrames. Aggregate per chunk, then combine.
- Beyond that, use an out-of-core library.

**Peak memory vs dataset size.** Eager pandas needs about 3–5× the data size at peak (5.6). Stream when the input, or input × 3–5, approaches the container limit (6.7). [HPP3 ch7 §Pandas's Internal Model]

```python
import io, tracemalloc
import pandas as pd

csv_text = "region,amt\n" + "".join(f"{'eu' if i % 3 else 'us'},{i % 100}\n" for i in range(300_000))

tracemalloc.start()
full = pd.read_csv(io.StringIO(csv_text))
eager_total = full.groupby("region")["amt"].sum()
_, eager_peak = tracemalloc.get_traced_memory()
tracemalloc.stop()
del full

tracemalloc.start()
partials = [chunk.groupby("region")["amt"].sum()
            for chunk in pd.read_csv(io.StringIO(csv_text), chunksize=20_000)]
stream_total = pd.concat(partials).groupby(level=0).sum()
_, stream_peak = tracemalloc.get_traced_memory()
tracemalloc.stop()

assert stream_total.equals(eager_total)          # same answer
assert stream_peak < eager_peak                  # lower peak: only one chunk alive at a time

def total_by_region(lines):                      # pure-generator version, O(#groups) memory
    acc = {}
    for line in lines:
        region, amt = line.split(",")
        acc[region] = acc.get(region, 0) + int(amt)
    return acc
lines = io.StringIO(csv_text); next(lines)
gen_total = total_by_region(l.rstrip("\n") for l in lines)
assert gen_total == eager_total.to_dict()
```

## 6.5 Downcasting numeric types and categorical / dictionary encoding

**Downcasting.** `pd.to_numeric(s, downcast="integer"|"unsigned"|"float")` picks the smallest dtype that holds the values. In the docs' example, the `id` column dropped from about 8.4 MB to 2.1 MB as `uint16`, and `x` and `y` halved as `float32`. **Check value ranges first**, and remember float32 has about 7 significant digits: never use it for money. [PD-SCALE §Use efficient datatypes]

**Categoricals** [PD-CAT §Memory usage; PD-SCALE]
- A categorical's memory is proportional to the number and size of the categories plus the length of the data, which is stored as small integer codes. An object column is proportional to object size × length.
- So categoricals win for **low-cardinality** columns and can *lose* when almost every value is unique.
- Merges that produce non-categorical dtypes use more memory.

**Arrow dictionary encoding** is the same idea at the format level. pandas `category` maps to Arrow `DICTIONARY`, and Parquet uses dictionary encoding by default for repeated values. [ARROW-PD §pandas -> Arrow Conversion]

```python
import numpy as np
import pandas as pd
import pyarrow as pa

n = 100_000
df = pd.DataFrame({
    "id": np.arange(n, dtype=np.int64),
    "status": np.random.default_rng(0).choice(["NEW", "PAID", "SHIPPED"], n),
    "ratio": np.random.default_rng(1).random(n),
    "uid": [f"u{i:07d}" for i in range(n)],       # high cardinality
})
before = df.memory_usage(deep=True)

small = df.assign(
    id=pd.to_numeric(df["id"], downcast="unsigned"),
    ratio=pd.to_numeric(df["ratio"], downcast="float"),
    status=df["status"].astype("category"),
)
after = small.memory_usage(deep=True)
assert str(small["id"].dtype) == "uint32"          # 0..99_999 fits in uint32 (not uint16)
assert str(small["ratio"].dtype) == "float32"
assert after["id"] == before["id"] // 2 and after["ratio"] == before["ratio"] // 2
assert after["status"] < before["status"] / 5      # 3 categories + int8 codes

uid_cat = df["uid"].astype("category")             # every value unique
assert uid_cat.memory_usage(deep=True) > df["uid"].memory_usage(deep=True)   # categorical loses

# downcasting is lossy for floats: check before you shrink
price = pd.Series([12345678.91])
assert float(price.astype("float32").iloc[0]) != 12345678.91

assert pd.to_numeric(pd.Series([1, 2, 300]), downcast="integer").dtype == np.int16
arrow_type = pa.Table.from_pandas(small[["status"]]).schema.field("status").type
assert pa.types.is_dictionary(arrow_type) and arrow_type.index_type == pa.int8()
# measured here: values are large_string, because pandas 3 categories hold the Arrow-backed str dtype
assert arrow_type.value_type in (pa.string(), pa.large_string())
```

## 6.6 Memory mapping (`mmap`) and zero-copy Arrow buffers

**`mmap`** [PY-MMAP]
- A memory-mapped file behaves like both a `bytearray` and a file object.
- The OS pages data in on demand, so you can slice a multi-GB file without reading it all.
- `ACCESS_READ` is read-only, `ACCESS_WRITE` writes through to the file, and `ACCESS_COPY` is private copy-on-write.
- A read-only or copy map can't be resized.

**Arrow** [ARROW-MEM; ARROW-IPC]
- Arrow buffers can be **sliced zero-copy** and converted to `memoryview` zero-copy.
- `pa.memory_map` plus the Arrow IPC **file** format, which supports random access, reads record batches **without allocating** process memory: they point into the mapped pages.
- Memory mapping doesn't reduce resident memory once the data is actually touched.

**Arrow → pandas zero-copy only in narrow cases** [ARROW-PD §Zero Copy Series Conversions, §Reducing Memory Use in Table.to_pandas]
- Integer or float columns (timestamps included).
- **No nulls**: Arrow's validity bitmaps aren't supported by pandas.
- A **single chunk**.
- Anything else copies.
- `to_pandas(self_destruct=True, split_blocks=True)` can free Arrow buffers column by column as they convert, but the docs say this "is not guaranteed to save memory".

```python
import mmap, os, tempfile
import numpy as np
import pyarrow as pa

tmp = tempfile.mkdtemp()

# mmap: random access into a file without reading it
path = os.path.join(tmp, "data.bin")
with open(path, "wb") as f:
    f.write(b"HEADER" + bytes(10_000_000) + b"FOOTER")
with open(path, "rb") as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as m:
    assert m[:6] == b"HEADER" and m[-6:] == b"FOOTER"
    assert m.find(b"FOOTER") == 10_000_006
    try:
        m[0:1] = b"X"
    except TypeError:
        pass                                     # read-only map
with open(path, "r+b") as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_COPY) as m:
    m[0:6] = b"header"                           # private copy-on-write
with open(path, "rb") as f:
    assert f.read(6) == b"HEADER"                # file untouched

# Arrow IPC file + memory map: zero allocation on read
table = pa.table({"id": pa.array(np.arange(1_000_000, dtype=np.int64)),
                  "amt": pa.array(np.ones(1_000_000))})
arrow_path = os.path.join(tmp, "t.arrow")
with pa.OSFile(arrow_path, "wb") as sink, pa.ipc.new_file(sink, table.schema) as w:
    w.write_table(table)
before = pa.total_allocated_bytes()
with pa.memory_map(arrow_path, "r") as src:
    loaded = pa.ipc.open_file(src).read_all()
    assert loaded.num_rows == 1_000_000
    assert pa.total_allocated_bytes() - before == 0          # buffers point into the map
    del loaded

# zero-copy slicing of buffers
buf = pa.py_buffer(b"0123456789")
assert buf.slice(2, 3).to_pybytes() == b"234" and buf.slice(2, 3).address == buf.address + 2

# Arrow -> numpy: zero-copy only for null-free, single-chunk numeric data
ok = pa.chunked_array([pa.array([1, 2, 3], pa.int64())])
assert ok.num_chunks == 1
np_view = ok.to_numpy()
assert np_view.ctypes.data == ok.chunk(0).buffers()[1].address   # same memory
with_null = pa.array([1, None, 3], pa.int64())
try:
    with_null.to_numpy(zero_copy_only=True)
except pa.ArrowInvalid:
    pass                                          # nulls force a copy
two_chunks = pa.chunked_array([[1, 2], [3]])
assert two_chunks.to_numpy().tolist() == [1, 2, 3]   # works, but had to copy into one buffer
```

## 6.7 Container memory limits, OOM-killer behaviour and worker sizing

**Requests and limits** [K8S-RES; K8S-MEM; K8S-EVICT; CGROUP2]
- **Requests** are used for **scheduling**. A container may use more than its request if the node has spare memory. If it does and the node runs short, the pod is likely to be **evicted**.
- **Memory limits are enforced by the kernel with OOM kills.** The cgroup v2 `memory.max` is a hard limit: if usage reaches it and can't be reclaimed, **the OOM killer runs inside that cgroup** and kills nothing outside it.
- In Kubernetes the killed container shows **`OOMKilled`, exit code 137**, and is restarted per its restart policy. That's a crash loop if the job always needs more than the limit.
- `memory.peak` records the high-water mark, useful for setting limits from measurements.
- **QoS** ("Guaranteed" needs requests equal to limits for every container) sets `oom_score_adj`. Under node pressure, the kubelet evicts pods that exceed their requests first.
- A container with no memory limit can use all of the node's memory and is more likely to be OOM-killed.
- An `emptyDir` with `medium: Memory` counts against the pod's memory limit.

**Python worker sizing**
- Memory per worker ≈ interpreter baseline + peak working set. That's about 3–5× the data for eager pandas (5.6, 6.4).
- Workers = min(CPU you can use, memory limit ÷ per-worker peak), keeping headroom for the parent process and buffers.
- `os.process_cpu_count()` (3.13+) returns the CPUs usable by the current thread. The docs define it by system CPUs and affinity, **not container CPU quotas**. Override with `PYTHON_CPU_COUNT` or `-X cpu_count=N` so pools match the pod limit. [PY-OS]
- `ThreadPoolExecutor` defaults to `min(32, process_cpu_count() + 4)` workers. `ProcessPoolExecutor` defaults to the CPU count, at most 61 on Windows. [PY-CF]
- `Pool(maxtasksperchild=N)` replaces each worker after N tasks so leaked memory is returned. The default `None` keeps workers for the pool's lifetime. [PY-MP]

```python
import os
from concurrent.futures import ThreadPoolExecutor
from multiprocessing.pool import Pool
import inspect

def read_cgroup_limit(root="/sys/fs/cgroup"):
    """cgroup v2: memory.max holds bytes or the string 'max' (unlimited)."""
    try:
        raw = open(os.path.join(root, "memory.max")).read().strip()
    except OSError:
        return None                               # not on Linux / not in a cgroup v2 container
    return None if raw == "max" else int(raw)

def size_workers(limit_bytes, per_worker_peak, cpus, reserve_bytes=256 * 2**20, headroom=0.8):
    """Workers that fit in the memory limit and the usable CPUs."""
    if limit_bytes is None:
        return cpus
    budget = (limit_bytes - reserve_bytes) * headroom
    return max(1, min(cpus, int(budget // per_worker_peak)))

GiB, MiB = 2**30, 2**20
# 4 GiB pod, each worker peaks at ~600 MiB (e.g. 150 MiB chunk x 4 for eager pandas)
assert size_workers(4 * GiB, 600 * MiB, cpus=8) == 5
assert size_workers(4 * GiB, 600 * MiB, cpus=2) == 2          # CPU-bound cap
assert size_workers(None, 600 * MiB, cpus=8) == 8             # no limit found
assert size_workers(1 * GiB, 2 * GiB, cpus=8) == 1            # never zero; chunk smaller instead

limit = read_cgroup_limit()
assert limit is None or limit > 0

cpus = os.process_cpu_count()
assert cpus is None or cpus >= 1
with ThreadPoolExecutor() as ex:
    assert ex._max_workers == min(32, (cpus or 1) + 4)        # documented default

assert inspect.signature(Pool).parameters["maxtasksperchild"].default is None
OOM_EXIT_CODE = 128 + 9                                       # SIGKILL -> 137, as kubectl shows
assert OOM_EXIT_CODE == 137
```
