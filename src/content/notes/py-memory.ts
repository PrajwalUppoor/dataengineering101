import type { Module } from '../types'

export const pyMemory: Module = {
  num: 47,
  slug: 'python-memory-management',
  title: 'Python: memory management',
  file: 'research/python/06-memory-management.md',
  books: ["Luciano Ramalho, Fluent Python, 2nd ed. (O'Reilly, 2022), ch6", "Micha Gorelick & Ian Ozsvald, High Performance Python, 3rd ed. (O'Reilly, 2025)"],
  summary: 'How Python uses memory and how to keep pipelines inside their limits: reference counting and the cycle collector, per-object overhead, leaks and weak references, streaming, downcasting and categoricals, mmap and Arrow, and container OOM limits.',
  minutes: 16,
  sections: [
    {
      heading: 'Reference counting and the cycle collector',
      cite: 'FP ch6 §del and Garbage Collection',
      viz: 'mem-gc',
      points: [
        'In CPython, every object counts the references to it. When the count reaches zero, the object is destroyed immediately',
        'del removes a name, not the object.',
        "Don't write __del__ to release resources. Use context managers.",
        'Groups of objects that only reference each other never reach zero. The cycle collector, added in CPython 2.0, finds and frees them.',
        'gc.collect() returns the number of objects it found unreachable, collected plus uncollectable.',
        "3.14.0 made collection incremental. Generation 1 was removed and threshold2 ignored.",
        '3.14.5 restored the 3.13 behaviour.',
        "Don't hard-code threshold assumptions across patch releases.",
      ],
    },
    {
      heading: 'Per-object overhead',
      cite: 'HPP3 ch12 §Objects for Primitives Are Expensive, §The array Module, §Understanding the RAM Used in a Collection',
      points: [
        '100 million different ints cost gigabytes: about 3,100 MB vs 760 MB for array(\'q\').',
        'An int costs 28 bytes in Python 3.12, growing in 4-byte steps for larger values.',
        "The book's warning: measure on your own machine rather than trust generic advice; it names GenAI answers specifically.",
        'sys.getsizeof measures the object itself, not what it references.',
        'get_traced_memory() returns (current, peak). take_snapshot() and compare_to() show which lines grew.',
        'Measured here (3.14.3), 100k instances with two attributes: about 96 B/instance plain vs about 56 B with __slots__.',
        'Interned strings aren\'t immortal: keep a reference to the returned string.',
      ],
    },
    {
      heading: 'Leaks and weak references',
      cite: 'PY-WEAKREF; FP ch6',
      points: [
        'Ever-growing module-level caches or registries.',
        'lru_cache on methods, which keeps self alive.',
        'A weak reference "is not enough to keep the object alive". It doesn\'t raise the reference count.',
        'WeakValueDictionary drops an entry when its value dies. WeakKeyDictionary attaches side data to objects without owning them.',
        'weakref.finalize registers cleanup that runs at most once, more reliably than __del__.',
        "Not every type supports weak references: int, str, tuple and list instances don't",
      ],
      pylab: {
        title: 'A cache that does not leak',
        task: 'The cache keeps every loaded frame alive forever. Use a weakref.WeakValueDictionary so an entry disappears once nothing else holds the frame. Print the cache size before and after the caller lets go.',
        setup: `import weakref, gc
class Frame:
    def __init__(self, name):
        self.name = name`,
        start: `cache = {}
def load(name):
    if name not in cache:
        cache[name] = Frame(name)
    return cache[name]

f = load("orders")
before = len(cache)
del f
gc.collect()
print(before, len(cache))`,
        solution: `cache = weakref.WeakValueDictionary()
def load(name):
    f = cache.get(name)
    if f is None:
        f = Frame(name)
        cache[name] = f
    return f

f = load("orders")
before = len(cache)
del f
gc.collect()
print(before, len(cache))`,
        expect: '1 0',
      },
    },
    {
      heading: 'Streaming instead of materializing',
      cite: 'HPP3 ch5 §Lazy Generator Evaluation, §Wrap-Up',
      points: [
        'A list holds the whole dataset at once. A generator or chunked reader holds one item or chunk.',
        'Load less data: columns= on Parquet reads only those columns.',
        'Use chunking: read_csv(chunksize=...) and similar return an iterator of DataFrames. Aggregate per chunk, then combine.',
        'Eager pandas needs about 3–5× the data size at peak (5.6).',
      ],
    },
    {
      heading: 'Downcasting and categoricals',
      cite: 'PD-SCALE §Use efficient datatypes',
      viz: 'mem-category',
      points: [
        'pd.to_numeric(s, downcast="integer"|"unsigned"|"float") picks the smallest dtype that holds the values.',
        'Check value ranges first, and remember float32 has about 7 significant digits: never use it for money.',
        'So categoricals win for low-cardinality columns and can lose when almost every value is unique.',
        'pandas category maps to Arrow DICTIONARY, and Parquet uses dictionary encoding by default for repeated values.',
      ],
      pylab: {
        title: 'Shrink a DataFrame',
        task: 'Downcast id to the smallest unsigned integer, ratio to float32, and status (3 values) to category. Print the three dtypes.',
        packages: ['pandas'],
        setup: `import numpy as np, pandas as pd
n = 100_000
df = pd.DataFrame({
    "id": np.arange(n, dtype=np.int64),
    "status": np.random.default_rng(0).choice(["NEW", "PAID", "SHIPPED"], n),
    "ratio": np.random.default_rng(1).random(n),
})`,
        start: `small = df
print(small["id"].dtype, small["ratio"].dtype, small["status"].dtype)`,
        solution: `small = df.assign(
    id=pd.to_numeric(df["id"], downcast="unsigned"),
    ratio=pd.to_numeric(df["ratio"], downcast="float"),
    status=df["status"].astype("category"),
)
print(small["id"].dtype, small["ratio"].dtype, small["status"].dtype)`,
        expect: 'uint32 float32 category',
      },
    },
    {
      heading: 'mmap and Arrow buffers',
      cite: 'PY-MMAP',
      points: [
        'The OS pages data in on demand, so you can slice a multi-GB file without reading it all.',
        'ACCESS_READ is read-only, ACCESS_WRITE writes through to the file, and ACCESS_COPY is private copy-on-write.',
        "Memory mapping doesn't reduce resident memory once the data is actually touched.",
        "No nulls: Arrow's validity bitmaps aren't supported by pandas.",
        'Anything else copies.',
      ],
    },
    {
      heading: 'Container limits and worker sizing',
      cite: 'K8S-RES; K8S-MEM; K8S-EVICT; CGROUP2',
      viz: 'mem-workers',
      points: [
        'Memory limits are enforced by the kernel with OOM kills.',
        'In Kubernetes the killed container shows OOMKilled, exit code 137, and is restarted per its restart policy.',
        "That's a crash loop if the job always needs more than the limit.",
        'memory.peak records the high-water mark, useful for setting limits from measurements.',
        'Workers = min(CPU you can use, memory limit ÷ per-worker peak), keeping headroom for the parent process and buffers.',
        'The docs define it by system CPUs and affinity, not container CPU quotas.',
        'Pool(maxtasksperchild=N) replaces each worker after N tasks so leaked memory is returned.',
      ],
    },
  ],
  flashcards: [
    { front: 'What does del do?', back: 'del removes a name, not the object.' },
    { front: 'What frees objects that only reference each other?', back: 'The cycle collector, added in CPython 2.0, finds and frees them.' },
    { front: 'Does sys.getsizeof include what a list points to?', back: 'sys.getsizeof measures the object itself, not what it references.' },
    { front: 'When do categoricals lose?', back: 'can lose when almost every value is unique.' },
    { front: 'Should money be float32?', back: 'float32 has about 7 significant digits: never use it for money.' },
    { front: 'What exit code does an OOM-killed container show?', back: 'OOMKilled, exit code 137' },
    { front: 'Does os.process_cpu_count() see container CPU quotas?', back: 'The docs define it by system CPUs and affinity, not container CPU quotas.' },
  ],
  quiz: [
    {
      q: 'A 4 GiB pod runs 8 workers that each peak at 600 MiB. What happens?',
      options: ['It runs fine', 'The scheduler adds memory', 'Python swaps to disk', 'Memory limits are enforced by the kernel with OOM kills.'],
      answer: 3,
      evidence: 'Memory limits are enforced by the kernel with OOM kills.',
    },
    {
      q: 'Which collection keeps an entry only while something else holds its value?',
      options: ['WeakValueDictionary', 'lru_cache', 'dict', 'WeakKeyDictionary'],
      answer: 0,
      evidence: 'WeakValueDictionary drops an entry when its value dies.',
    },
    {
      q: 'You convert a user-id column where every value is unique to category. What happens to memory?',
      options: ['It shrinks a lot', 'can lose when almost every value is unique', 'It stays the same', 'It becomes zero-copy'],
      answer: 1,
      evidence: 'So categoricals win for low-cardinality columns and can lose when almost every value is unique.',
    },
    {
      q: 'With no nulls and a single chunk, which Arrow columns convert to pandas zero-copy?',
      options: ['String columns', 'Any column', 'Integer or float columns (timestamps included).', 'Dictionary columns'],
      answer: 2,
      evidence: 'Integer or float columns (timestamps included).',
    },
  ],
  reels: [
    { hook: 'Exit code 137', lines: ['Memory limits are enforced by the kernel with OOM kills.', 'In Kubernetes the killed container shows OOMKilled, exit code 137', "That's a crash loop if the job always needs more than the limit."] },
    { hook: 'Caches that leak', lines: ['Ever-growing module-level caches or registries.', 'lru_cache on methods, which keeps self alive.', 'WeakValueDictionary drops an entry when its value dies.'] },
  ],
}
