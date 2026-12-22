---
section: "1. Python Native Features"
status: "1.1–1.10 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below. No passages are copied from
  O'Reilly books; source text was read, not reproduced. Every claim carries a
  [source §section] tag. Every code block is runnable and self-checking (assert),
  and was executed on CPython 3.14.3 before being committed.
sources:
  FP: "Luciano Ramalho, Fluent Python, 2nd Edition (O'Reilly, 2022). https://learning.oreilly.com/library/view/fluent-python-2nd/9781492056348/"
  PYDOC-TASKS: "Python 3.15 docs, Coroutines and Tasks. https://docs.python.org/3/library/asyncio-task.html"
  PYDOC-ITERTOOLS: "Python 3.15 docs, itertools. https://docs.python.org/3/library/itertools.html"
  PYNUT: "Alex Martelli, Anna Martelli Ravenscroft, Steve Holden, Paul McGuire, Python in a Nutshell, 4th Edition (O'Reilly, 2023). https://learning.oreilly.com/library/view/-/9781098113544/"
  EFFPY: "Brett Slatkin, Effective Python, 3rd Edition (Addison-Wesley, 2024). https://learning.oreilly.com/library/view/-/9780138172398/"
  CEDP: "Sev Leonard, Cost-Effective Data Pipelines (O'Reilly, 2023). https://learning.oreilly.com/library/view/-/9781492098638/"
  ROBUST: "Patrick Viafore, Robust Python (O'Reilly, 2021). https://learning.oreilly.com/library/view/-/9781098100650/"
  AWS-BACKOFF: "Marc Brooker, Timeouts, retries, and backoff with jitter (Amazon Builders' Library). https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/"
  PYDANTIC: "Pydantic v2 docs: Models, Validators, Strict Mode. https://docs.pydantic.dev/latest/concepts/models/"
  PYDOC-FT: "Python 3.15 docs, Python support for free threading. https://docs.python.org/3/howto/free-threading-python.html"
---

# 1. Python Native Features

Python features a data engineer leans on: generators, context managers, decorators, asyncio, threads and processes, typing and dataclasses, functools and itertools, exceptions and retries, file I/O and pydantic.

## 1.1 Iterators, generators and generator expressions

**Iterable vs iterator.** An *iterable* is anything `iter()` can turn into an iterator: an object with `__iter__`, or a sequence with 0-based `__getitem__`. An *iterator* has `__next__` (returns the next item or raises `StopIteration`) and an `__iter__` that returns itself. Python always gets iterators *from* iterables. [FP ch17 §Iterables Versus Iterators]

**What `for` does.** A `for` loop calls `iter()` on the iterable, then calls `next()` until `StopIteration`, which the loop swallows. List comprehensions and unpacking use the same machinery. [FP ch17 §Iterables Versus Iterators]

**Generator functions.** Any function with `yield` in its body is a generator function: calling it does not run the body; it returns a generator object, which is an iterator. Each `next()` runs the body up to the next `yield` and suspends there. When the body returns, the generator raises `StopIteration`. A generator *yields* values; `return x` inside it ends iteration (the value travels inside `StopIteration`). [FP ch17 §How a Generator Works]

**Generator expressions vs functions.** A generator expression is shorthand for a simple generator and avoids building an intermediate list the way a list comprehension would. Ramalho's rule of thumb: if the expression runs past a couple of lines, write a generator function instead. [FP ch17 §When to Use Generator Expressions]

**`yield from`.** Added in Python 3.3, `yield from sub()` lets a generator delegate to a subgenerator: values pass straight through to the caller, and the subgenerator's `return` value becomes the value of the `yield from` expression. It is the direct ancestor of `await`. [FP ch17 §Subgenerators with yield from, §Chapter Summary]

**Why it matters in data engineering:** a generator pipeline processes one record at a time, so a file far larger than memory can be filtered and transformed in a fixed amount of RAM.

```python
def read_lines(lines):
    for line in lines:
        yield line.rstrip("\n")

def parse(rows):
    for row in rows:
        user, amount = row.split(",")
        yield user, int(amount)

def big_spenders(records, threshold):
    yield from (r for r in records if r[1] >= threshold)

source = ["ana,120\n", "bo,15\n", "cy,300\n"]
pipeline = big_spenders(parse(read_lines(source)), 100)

assert iter(pipeline) is pipeline            # a generator is its own iterator
assert next(pipeline) == ("ana", 120)        # nothing ran until we asked
assert list(pipeline) == [("cy", 300)]       # resumes where it stopped
assert list(pipeline) == []                  # exhausted: iterators are one-shot

def gen():
    result = yield from sub()
    yield f"sub returned {result}"

def sub():
    yield 1
    return "done"

assert list(gen()) == [1, "sub returned done"]
```

## 1.2 Context managers (`with` and `contextlib`)

**Purpose.** Context managers drive the `with` statement the way iterators drive `for`. `with` packages the common `try/finally` pattern: cleanup runs even if the block exits by `return`, an exception or `sys.exit()`. Standard-library uses include sqlite3 transactions, locks and semaphores, `decimal.localcontext` and `unittest.mock.patch`. [FP ch18 §Context Managers and with Blocks]

**Protocol.** Python calls `__enter__` at the top of the block and `__exit__` when it ends for any reason. The `as` target receives what `__enter__` *returns*, which need not be the context manager itself (a file's `__enter__` happens to return `self`). `__exit__` is always called on the context manager object. A `with` block does not create a new scope. If `__exit__` returns a truthy value, the exception is treated as handled and suppressed. [FP ch18 §Context Managers and with Blocks, §Using @contextmanager]

**`contextlib` toolbox.** [FP ch18 §The contextlib Utilities]
- `closing`: wraps an object that has `close()` but no `__enter__/__exit__`.
- `suppress`: ignores the listed exceptions inside the block.
- `nullcontext`: a do-nothing stand-in when a context manager is optional (3.7+).
- `redirect_stdout` / `redirect_stderr`.
- `@contextmanager`: build a context manager from a generator with one `yield`.
- `ContextDecorator`: a class-based context manager that also works as a function decorator.
- `ExitStack`: enter a number of context managers not known in advance (for example, every file in a list); exits them in LIFO order.
- Async versions: `@asynccontextmanager`, `AsyncExitStack`, `AbstractAsyncContextManager` (3.7+).

**How `@contextmanager` works.** Code before `yield` runs as `__enter__`; the yielded value is bound by `as`; code after `yield` runs as `__exit__`. If the block raised, the exception is re-raised *at the `yield` line*, so cleanup must sit in `try/finally` or it is skipped. [FP ch18 §Using @contextmanager]

```python
import contextlib

events = []

@contextlib.contextmanager
def load_batch(name):
    events.append(f"open {name}")
    try:
        yield name.upper()
    finally:                      # without try/finally, an error skips cleanup
        events.append(f"close {name}")

with load_batch("orders") as tag:
    assert tag == "ORDERS"

try:
    with load_batch("bad"):
        raise ValueError("boom")
except ValueError:
    pass

assert events == ["open orders", "close orders", "open bad", "close bad"]

with contextlib.suppress(KeyError):
    {}["missing"]                 # swallowed

with contextlib.ExitStack() as stack:
    names = [stack.enter_context(load_batch(n)) for n in ("a", "b")]
assert events[-2:] == ["close b", "close a"]   # LIFO exit order
```

## 1.3 Decorators and closures

**Decorator.** A decorator is a callable that takes a function and returns it or a replacement. `@deco` above `def f` is exactly `f = deco(f)`. [FP ch9 §Decorators 101]

**Import time vs runtime.** Decorators run immediately after the decorated function is defined, which is usually when the module is imported; the decorated function itself runs only when called. Registration decorators (adding a function to a registry at import time) rely on this. [FP ch9 §When Python Executes Decorators]

**Closure.** A closure is a function that keeps access to *free variables*: names from an enclosing function's local scope that are neither global nor local to itself. These bindings survive after the outer function returns. [FP ch9 §Closures]

**`nonlocal`.** Assigning to a name inside a function (`count += 1`) makes it local, so the closure would raise `UnboundLocalError`. Declaring `nonlocal count` keeps it a free variable whose binding can be rebound. Mutating a mutable free variable (`series.append`) never needed this. [FP ch9 §The nonlocal Declaration]

**`functools.wraps`.** A naive wrapper hides the original `__name__` and `__doc__`; `@functools.wraps(func)` copies them onto the wrapper. Accept `*args, **kwargs` so keyword arguments pass through. [FP ch9 §How It Works]

**Parameterized decorators.** To give a decorator arguments, write a *decorator factory* that takes the arguments and returns the actual decorator; this usually means two levels of nested functions. For complex cases a class-based decorator can be easier to read. [FP ch9 §Parameterized Decorators, §Chapter Summary]

```python
import functools, time

def retry(times, exceptions=(Exception,)):          # decorator factory
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except exceptions:
                    if attempt == times:
                        raise
        return wrapper
    return decorator

calls = []

@retry(times=3, exceptions=(ConnectionError,))
def flaky_fetch(url):
    """Fetch a URL."""
    calls.append(url)
    if len(calls) < 3:
        raise ConnectionError
    return "ok"

assert flaky_fetch("s3://bucket/key") == "ok" and len(calls) == 3
assert flaky_fetch.__name__ == "flaky_fetch"         # preserved by wraps
assert flaky_fetch.__doc__ == "Fetch a URL."

def make_counter():
    count = 0
    def counter():
        nonlocal count                                # without this: UnboundLocalError
        count += 1
        return count
    return counter

c = make_counter()
c(); c()
assert c() == 3
assert c.__code__.co_freevars == ("count",)          # the closure's free variable
```

## 1.4 asyncio, `asyncio.gather` and TaskGroup

**Concurrency vs parallelism.** Concurrency means handling many pending tasks and making progress on them one at a time or in parallel. Parallelism means executing several computations at the same instant, which needs multiple cores, CPUs, a GPU or machines. [FP ch19 §A Bit of Jargon]

**Coroutines are cooperative.** A coroutine is a function that can suspend itself and resume later. Native coroutines are defined with `async def`. They usually all run in one thread under an event loop, and each must hand control back explicitly with `await`. So any blocking call inside a coroutine (a `time.sleep`, a synchronous HTTP or database call, a CPU-heavy loop) freezes the event loop *and every other coroutine*. Threads and processes, by contrast, are preempted by the OS. [FP ch19 §A Bit of Jargon, §3. Answer for asyncio]

**Awaitables.** `await` works on awaitables. In daily use they are coroutine objects (from calling an `async def` function) and `asyncio.Task` objects (from `asyncio.create_task(coro)`). `create_task` schedules the coroutine to run concurrently without waiting; `await coro()` runs it now and waits for the result. [FP ch21 §New Concept: Awaitable]

**All-or-nothing.** To benefit from asyncio, every I/O call on the path must be asynchronous. A blocking function that can't be rewritten should be pushed to a thread with `asyncio.to_thread(...)` (3.9+) or `loop.run_in_executor(...)`. CPU-bound work should go to a `ProcessPoolExecutor`, created once and reused because processes are slow to start. [FP ch21 §The All-or-Nothing Problem, §Delegating Tasks to Executors]

**Throttling.** An `asyncio.Semaphore(n)` used as `async with sem:` caps how many coroutines run a section at once, for example to avoid hammering an API. [FP ch21 §Throttling Requests with a Semaphore]

**`asyncio.gather(*aws, return_exceptions=False)`.** Runs awaitables concurrently and returns results *in input order*. With the default `return_exceptions=False`, the first exception propagates to the caller, **but the other awaitables are not cancelled and keep running**. With `return_exceptions=True`, exceptions are returned in the result list. [PYDOC-TASKS §Running tasks concurrently]

**`asyncio.TaskGroup` (3.11+).** An async context manager: tasks created with `tg.create_task()` are all awaited when the block exits. When any task fails with an exception other than `CancelledError`, the remaining tasks are cancelled, and all failures are raised together as an `ExceptionGroup` (catch with `except*`). The docs recommend it over `gather` because of this stronger cleanup guarantee. Python 3.15 adds `tg.cancel()` for an early, non-error exit. [PYDOC-TASKS §Task groups, §Running tasks concurrently]

```python
import asyncio

async def fetch(name, delay, fail=False):
    await asyncio.sleep(delay)
    if fail:
        raise RuntimeError(f"{name} failed")
    return name

async def main():
    # gather: results in input order, not completion order
    assert await asyncio.gather(fetch("a", 0.02), fetch("b", 0.01)) == ["a", "b"]

    # gather with return_exceptions=True: failures become values
    res = await asyncio.gather(fetch("a", 0), fetch("b", 0, fail=True),
                               return_exceptions=True)
    assert res[0] == "a" and isinstance(res[1], RuntimeError)

    # gather default: first error propagates, siblings are NOT cancelled
    slow = asyncio.create_task(fetch("slow", 0.05))
    try:
        await asyncio.gather(slow, fetch("bad", 0, fail=True))
    except RuntimeError:
        pass
    assert not slow.cancelled()
    assert await slow == "slow"                       # it kept running

    # TaskGroup: one failure cancels the siblings, errors arrive as ExceptionGroup
    async with asyncio.TaskGroup() as tg:
        t1 = tg.create_task(fetch("x", 0.01))
        t2 = tg.create_task(fetch("y", 0.01))
    assert (t1.result(), t2.result()) == ("x", "y")

    try:
        async with asyncio.TaskGroup() as tg:
            long = tg.create_task(fetch("long", 1))
            tg.create_task(fetch("bad", 0, fail=True))
    except* RuntimeError as eg:
        assert len(eg.exceptions) == 1
    assert long.cancelled()                           # sibling was cancelled

    # Semaphore caps concurrency
    sem, active, peak = asyncio.Semaphore(2), 0, 0
    async def limited():
        nonlocal active, peak
        async with sem:
            active += 1; peak = max(peak, active)
            await asyncio.sleep(0.01)
            active -= 1
    await asyncio.gather(*(limited() for _ in range(6)))
    assert peak == 2

    # blocking call moved off the event loop
    import time
    assert await asyncio.to_thread(lambda: (time.sleep(0.01), "done")[1]) == "done"

asyncio.run(main())
```

## 1.5 multiprocessing, threading and concurrent.futures

**Python's execution units.** Each Python interpreter is a process; you start more with `multiprocessing` or `concurrent.futures`. Processes have separate memory, so data passed between them must be serialized (pickled) to bytes, which costs time and fails for some objects. Threads share one process's memory: data sharing is easy, but simultaneous updates can corrupt it, so they need locks. [FP ch19 §A Bit of Jargon, §Processes, Threads, and Python's Infamous GIL]

**The GIL (standard CPython build).** A Global Interpreter Lock guards interpreter internals, so only one thread runs Python bytecode at a time, whatever the core count. The interpreter makes the running thread release it every 5 ms by default. Every standard-library call that makes a system call (disk and network I/O, `time.sleep`) releases the GIL, as do many NumPy/SciPy routines and zlib/bz2 compression. Consequences:
- **I/O-bound work:** threads work well, because threads waiting on I/O don't hold the GIL.
- **CPU-bound pure-Python work:** threads are *slower* than sequential code (GIL contention plus context-switch cost). Use processes to use more than one core.
- **asyncio:** coroutines share one thread, so the GIL doesn't affect them, but CPU work blocks the loop.
[FP ch19 §Processes, Threads, and Python's Infamous GIL, §Thread-Based Nonsolution, §Chapter Summary]

**Free-threaded CPython (3.13+).** *Fluent Python* 2e predates this. Starting with Python 3.13, CPython offers a separate *free-threaded* build with the GIL disabled, so threads can run Python code on several cores in parallel. Code must be designed for threading to benefit. Some third-party packages with C extensions aren't ready and will turn the GIL back on, and the build has known costs in single-threaded speed and memory. [PYDOC-FT §Python support for free threading, table of contents]

**concurrent.futures.** `ThreadPoolExecutor` and `ProcessPoolExecutor` share the same `Executor` interface, so you can switch between threads and processes by changing one line. [FP ch20 §Downloading with concurrent.futures, §Launching Processes with concurrent.futures]
- `executor.map(fn, items)` returns results *in input order*. An exception from a worker is re-raised when you reach that result.
- `executor.submit(fn, *args)` returns a `Future`. `as_completed(futures)` yields futures *as they finish*. A common pattern stores `{future: item}` in a dict so you know which input failed.
- `future.result(timeout=...)` blocks until the value is ready, and re-raises the worker's exception.
- Using the executor as a context manager calls `shutdown(wait=True)` on exit.
- Default `max_workers`: threads use `min(32, os.cpu_count() + 4)` (since 3.8); processes use `os.cpu_count()`.
- Only the framework should create Futures; application code shouldn't build or change them.
[FP ch20 §Downloading with concurrent.futures, §Where Are the Futures?, §Using futures.as_completed]

**When you hit a CPU bottleneck:** use a process pool, use an external task queue, rewrite the hot spot in a compiled language that releases the GIL, or accept the cost and record that decision. [FP ch21 §Avoiding CPU-Bound Traps]

```python
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed
import time

def io_task(n):
    time.sleep(0.05)                      # releases the GIL, like network I/O
    if n == 3:
        raise ValueError(f"bad record {n}")
    return n * 10

def cpu_task(n):
    return sum(i * i for i in range(n))

if __name__ == "__main__":
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=8) as ex:
        futures = {ex.submit(io_task, n): n for n in range(8)}
        ok, failed = {}, []
        for fut in as_completed(futures):           # completion order
            n = futures[fut]
            try:
                ok[n] = fut.result()
            except ValueError:
                failed.append(n)
    elapsed = time.perf_counter() - t0
    assert failed == [3] and ok[7] == 70
    assert elapsed < 0.3                            # 8 x 50 ms overlapped, not 400 ms

    with ProcessPoolExecutor(max_workers=2) as ex:  # CPU work: separate processes
        assert list(ex.map(cpu_task, [10, 100])) == [cpu_task(10), cpu_task(100)]
```

## 1.6 Type hints, `typing`, `Protocol`, dataclasses and NamedTuple

**Type hints do nothing at runtime.** CPython doesn't enforce annotations: a `NamedTuple` declared with `lat: float` will happily store a string. Hints are for static checkers (Mypy, IDEs), which read source code that isn't running. PEP 484's *gradual* typing is optional: un-annotated code is treated as `Any` and produces no warnings, hints don't catch errors at runtime, and they don't make code faster. [FP ch5 §No Runtime Effect; ch8 §About Gradual Typing]

**Types are defined by supported operations.** A checker only accepts what the declared type explicitly supports. For example, `x: abc.Sequence` rejects `x * 2` because `Sequence` declares no `__mul__`, even though a `list` would work at runtime. [FP ch8 §Types Are Defined by Supported Operations]

**`typing.Protocol` = static duck typing.** A Protocol declares the methods a type must have. Any class with matching methods satisfies it with no inheritance. Design advice: keep protocols *narrow* (often a single method), and define them next to the code that uses them. That keeps coupling low and makes test doubles easy (Interface Segregation). Typeshed naming: plain names for clear concepts (`Iterator`), `SupportsX` for callable methods (`SupportsRead`), `HasX` for attributes. [FP ch13 §Best Practices for Protocol Design]

**`@runtime_checkable` caveat.** `isinstance(obj, SomeProtocol)` only checks that the methods *exist*. It doesn't check their signatures or return types, so a runtime check can say yes to an object that will still fail when used. [FP ch13 §Limitations of Runtime Protocol Checks]

**Three data class builders.** [FP ch5 §Main Features, §More About @dataclass, §Field Options, §Post-init Processing]

| | `collections.namedtuple` | `typing.NamedTuple` | `@dataclass` |
|---|---|---|---|
| Mutable instances | no (tuple subclass) | no (tuple subclass) | yes (unless `frozen=True`) |
| Class syntax with types | no | yes | yes |
| To dict | `x._asdict()` | `x._asdict()` | `dataclasses.asdict(x)` |
| Copy with changes | `x._replace(...)` | `x._replace(...)` | `dataclasses.replace(x, ...)` |

- `@dataclass` options: `init`, `repr` and `eq` default to True; `order` and `frozen` default to False. `frozen=True` makes setting or deleting a field raise `FrozenInstanceError` (protection against accidents, not true immutability). With `eq=True` and `frozen=True`, instances are hashable. With the default `frozen=False`, `__hash__` is set to `None`, so instances can't go in sets or be dict keys.
- A mutable default (`tags: list = []`) raises `ValueError` at class definition. Use `field(default_factory=list)`. This check only covers `list`, `dict` and `set`; other mutable defaults slip through.
- `__post_init__` runs at the end of the generated `__init__`. Use it for validation and derived fields.
- Read annotations with `inspect.get_annotations()` or `typing.get_type_hints()` rather than `__annotations__`, because they resolve forward references.

**`TypedDict` is a placebo at runtime.** It types a dict with fixed keys for the checker only: the constructor builds a plain `dict`, and it can't have methods or defaults. Ramalho specifically warns that validating JSON needs a *runtime* tool such as pydantic (see 1.10). [FP ch15 §TypedDict]

```python
import dataclasses
from dataclasses import dataclass, field
from typing import NamedTuple, Protocol, TypedDict, runtime_checkable

class Point(NamedTuple):
    lat: float
    lon: float

p = Point("not-a-float", None)          # no runtime enforcement
assert p.lat == "not-a-float"
assert p._replace(lat=1.0) == (1.0, None)

@dataclass(frozen=True)
class Batch:
    source: str
    rows: int
    tags: tuple = ()

    def __post_init__(self):
        if self.rows < 0:
            raise ValueError("rows must be >= 0")

b = Batch("s3://raw/orders", 10)
try:
    b.rows = 99
except dataclasses.FrozenInstanceError:
    pass
assert {b, Batch("s3://raw/orders", 10)} == {b}     # frozen + eq -> hashable
assert dataclasses.replace(b, rows=11).rows == 11
try:
    Batch("x", -1)
except ValueError:
    pass

try:
    @dataclass
    class Bad:
        items: list = []
except ValueError as e:
    assert "default_factory" in str(e)

@dataclass
class Good:
    items: list = field(default_factory=list)
assert Good().items is not Good().items              # fresh list per instance

@dataclass
class Mutable:
    x: int
assert Mutable.__hash__ is None                      # unhashable by default

@runtime_checkable
class SupportsRead(Protocol):
    def read(self, n: int = -1) -> bytes: ...

class FakeS3Body:                                    # no inheritance needed
    def read(self, n=-1):
        return b"data"

class Liar:
    def read(self):                                  # wrong signature
        return 42

assert isinstance(FakeS3Body(), SupportsRead)
assert isinstance(Liar(), SupportsRead)              # runtime check only sees the name

class Row(TypedDict):
    id: int
    name: str

r = Row(id="oops", name="x")                         # placebo: a plain dict
assert type(r) is dict and r["id"] == "oops"
```

## 1.7 `functools` and `itertools`

**`functools`** [FP ch7 §Modern Replacements for map, filter, and reduce, §Freezing Arguments with functools.partial; ch9 §Memoization with functools.cache, §Using lru_cache]
- `partial(func, *args, **kwargs)` returns a new callable with some arguments fixed in advance. It's handy for adapting a function to an API that expects fewer arguments, such as a callback or `executor.map`.
- `reduce` moved from the builtins into `functools` in Python 3. For the common cases, `sum`, `all`, `any`, `min` and `max` are clearer and faster.
- `lru_cache(maxsize=128, typed=False)` keeps a bounded cache and evicts the least recently used entry. `maxsize=None` makes it unbounded, which is what `@cache` (3.9+) is. With `typed=False`, `f(1)` and `f(1.0)` share one cache entry. Arguments must be hashable (verified in the code below).
- Decorators stack: `@cache` over `@clock` caches the clocked function.
- In Python 3, `map` and `filter` return iterators, so their direct replacement is a generator expression.

**`itertools`: lazy building blocks** [FP ch17 §Generator Functions in the Standard Library]
- Filtering: `islice` (slices any iterable lazily), `takewhile`, `dropwhile`, `filterfalse`, `compress`.
- Mapping: `accumulate` (running totals, or running min/max with a function), `starmap`.
- Merging: `chain`, `chain.from_iterable`, `product`, `zip_longest`; `pairwise` (3.10+).
- Infinite: `count`, `cycle`, `repeat`.
- **`groupby` only groups *consecutive* items.** It starts a new group whenever the key changes, so sort by the same key first. Unlike SQL `GROUP BY`, it doesn't gather equal keys from all over the input. [FP ch17 §Generator Functions in the Standard Library; PYDOC-ITERTOOLS §groupby]
- `batched(iterable, n)` (3.12+) yields tuples of length `n` (the last may be shorter) and reads the input lazily. `strict=True` (3.13+) raises if the last batch is short. It's the standard way to chunk rows for bulk API or database writes. [PYDOC-ITERTOOLS §batched]

```python
import functools, itertools, operator

calls = []

@functools.lru_cache(maxsize=2)
def lookup(key):
    calls.append(key)
    return key.upper()

lookup("a"); lookup("b"); lookup("a")      # "a" served from cache
lookup("c")                                 # evicts least recently used: "b"
lookup("b")                                 # recomputed
assert calls == ["a", "b", "c", "b"]
assert lookup.cache_info().maxsize == 2
try:
    lookup(["unhashable"])
except TypeError:
    pass

load = functools.partial(dict, source="s3", fmt="parquet")
assert load(table="orders") == {"source": "s3", "fmt": "parquet", "table": "orders"}

assert functools.reduce(operator.add, range(100)) == sum(range(100)) == 4950

events = [("eu", 1), ("us", 2), ("eu", 3)]
unsorted = [(k, len(list(g))) for k, g in itertools.groupby(events, key=operator.itemgetter(0))]
assert unsorted == [("eu", 1), ("us", 1), ("eu", 1)]          # NOT grouped globally
ordered = sorted(events, key=operator.itemgetter(0))
grouped = [(k, len(list(g))) for k, g in itertools.groupby(ordered, key=operator.itemgetter(0))]
assert grouped == [("eu", 2), ("us", 1)]

assert list(itertools.batched(range(7), 3)) == [(0, 1, 2), (3, 4, 5), (6,)]
try:
    list(itertools.batched(range(7), 3, strict=True))
except ValueError:
    pass

assert list(itertools.accumulate([5, 4, 2, 8])) == [5, 9, 11, 19]
assert list(itertools.accumulate([5, 4, 2, 8], max)) == [5, 5, 5, 8]
assert list(itertools.pairwise("abc")) == [("a", "b"), ("b", "c")]
assert list(itertools.islice(itertools.count(10, 5), 3)) == [10, 15, 20]
assert list(itertools.chain.from_iterable([[1], [2, 3]])) == [1, 2, 3]
```

## 1.8 Exception hierarchies, custom exceptions and retry patterns

**Propagation.** A raised exception unwinds the call stack until a matching `except` is found; with no handler, the program ends with a traceback. [PYNUT ch6 §Exception Propagation]

**Handling rules**
- Put specific `except` clauses before general ones, and never use a bare `except:` that doesn't re-raise. [PYNUT ch6 §Specific Before General, §Avoid a "Bare Except" That Doesn't Re-Raise]
- Keep `try` blocks as small as possible and catch the narrowest exception types, so you don't hide unrelated bugs. [PYNUT ch6 §Keep Your try/except Constructs Narrow; EFFPY Item 83]
- `try / except / else / finally`: `else` runs only when no exception was raised; `finally` always runs. [EFFPY Item 80]
- **EAFP over LBYL.** Python prefers trying the operation and handling the error ("easier to ask forgiveness than permission") to checking first ("look before you leap"). Pre-checks clutter the main path, repeat work, are easy to forget, and can go stale between the check and the action, which is a race condition. [PYNUT ch6 §LBYL Versus EAFP]
- `except Exception` doesn't catch `BaseException` subclasses such as `KeyboardInterrupt` and `SystemExit`, which is usually what you want. `finally` and `with` still run for them. A broad handler must log what it caught. [EFFPY Items 85, 86]

**Chaining.** An exception raised inside an `except` block automatically records the original in `__context__`. `raise New(...) from original` sets `__cause__` explicitly, so the traceback says the second was *caused by* the first. `raise ... from None` hides the context. [PYNUT ch6 §Exceptions "wrapping" other exceptions; EFFPY Item 88]

**Custom hierarchies.** Give a module or package one root exception and raise only its subclasses. Callers can then catch everything from your API with one clause, and you can add more specific subclasses later without breaking them. A custom class can also inherit from a built-in (`class SchemaError(PipelineError, ValueError)`), so callers catching either one still work. [EFFPY Item 121; PYNUT ch6 §Custom Exceptions and Multiple Inheritance]

**`ExceptionGroup` and `except*` (3.11+).** These raise and handle several exceptions at once, for example every validation failure in a batch. Unlike `except`, `except*` keeps matching: each clause handles its part of the group. This is also how `TaskGroup` reports failures (1.4). [PYNUT ch6 §ExceptionGroup and except*]

**Retry patterns for pipelines** [CEDP ch4 §Idempotency, §Automatic Retries, §Retry Considerations, §Retry Levels in Data Pipelines]
- A retry is four steps: try, get a *retryable* error, wait, repeat a limited number of times.
- **Idempotency comes first.** Retrying a step that is half-written (a loop inserting rows one at a time) can duplicate data. Make the step safe to repeat before adding retries.
- **Tell retryable errors apart.** A connectivity blip or HTTP 429 may pass; a SQL error on a missing table won't, so fail fast on it.
- **Wait without blocking a worker.** Use async code or threads, or let a scheduler such as Airflow or Celery requeue the task.
- **Levels:** low (one API call or DB write: seconds to minutes, exponential backoff), task (one pipeline step: longer windows, helped by checkpointing so the step can restart from saved data), pipeline (infrastructure failures such as reclaimed spot instances).
- Log every retry. Constant retrying is a sign the system is under-resourced.
- Cloud client libraries have their own retry logic, but it may cover only one service (for example storage, not the credentials service it depends on), so you may still need an outer retry (the author used `tenacity`).

**Backoff with jitter** [AWS-BACKOFF §Retries and backoff, §Jitter]
- Retries are "selfish": they spend server capacity to raise one client's odds. When the failure is caused by overload, they make it worse.
- Use *capped* exponential backoff and limit the number of attempts.
- **Retry at a single layer.** If 5 stacked layers each try 3 times, the bottom layer sees 3⁵ = 243 times the load.
- Add **jitter** (randomness) to backoff delays so failed clients don't all retry at the same moment.

```python
import random, time

class PipelineError(Exception):
    """Root of this package's errors: callers can catch just this."""

class RetryableError(PipelineError):
    """Transient: worth retrying (timeouts, throttling)."""

class SchemaError(PipelineError, ValueError):
    """Permanent, and also a ValueError for generic callers."""

def backoff_delays(attempts, base=0.01, cap=0.08, rng=random.Random(42)):
    """Capped exponential backoff with 'full jitter'."""
    for n in range(attempts):
        yield rng.uniform(0, min(cap, base * 2 ** n))

def with_retry(fn, attempts=4, log=print):
    for n, delay in enumerate(backoff_delays(attempts), start=1):
        try:
            return fn()
        except RetryableError as exc:
            if n == attempts:
                raise PipelineError(f"gave up after {n} attempts") from exc
            log(f"attempt {n} failed ({exc}); retrying in {delay:.3f}s")
            time.sleep(delay)
        # SchemaError is not caught here: permanent errors fail fast

state = {"calls": 0}
def flaky():
    state["calls"] += 1
    if state["calls"] < 3:
        raise RetryableError("429 Too Many Requests")
    return "loaded"

logs = []
assert with_retry(flaky, log=logs.append) == "loaded" and len(logs) == 2

def always_throttled():
    raise RetryableError("503")
try:
    with_retry(always_throttled, log=lambda m: None)
except PipelineError as exc:
    assert isinstance(exc.__cause__, RetryableError)      # explicit chaining

def bad_schema():
    raise SchemaError("column 'amount' missing")
try:
    with_retry(bad_schema)
except ValueError:                                         # caught via ValueError
    pass

delays = list(backoff_delays(6))
assert all(0 <= d <= 0.08 for d in delays)                 # capped

errors = []
rows = [{"id": 1}, {"id": None}, {}]
for i, r in enumerate(rows):
    if "id" not in r:
        errors.append(KeyError(f"row {i}: id missing"))
    elif r["id"] is None:
        errors.append(ValueError(f"row {i}: id is null"))
try:
    if errors:
        raise ExceptionGroup("batch validation failed", errors)
except* KeyError as eg:
    assert len(eg.exceptions) == 1
except* ValueError as eg:                                  # both clauses run
    assert len(eg.exceptions) == 1
```

## 1.9 `pathlib`, `io` streams and file-like objects

**`open` and `io`.** The built-in `open` is `io.open`. It returns `io.TextIOWrapper` in text mode and `BufferedReader`, `BufferedWriter` or `BufferedRandom` in binary mode. Always use it as a context manager. I/O failures raise `OSError` and its subclasses (`FileNotFoundError`, `PermissionError`, ...). [PYNUT ch11 §The io Module, §Opening a File Pythonically, §I/O Errors Raise OSError]

**Text vs binary.** Mode `'r'` means `'rt'`. Text mode reads and writes `str`, translating through `encoding` and `errors`; binary mode (`'rb'`) reads and writes `bytes`. Pass the encoding explicitly: "explicit is better than implicit". [PYNUT ch11 §Binary and text modes]

**Buffering.** `buffering=0` means unbuffered (binary only), `1` means line-buffered (text only), `>1` sets a buffer of about that many bytes, and the default uses `io.DEFAULT_BUFFER_SIZE` for regular files. [PYNUT ch11 §Buffering]

**Iterating a file.** A file opened for reading is an iterator over its lines, and `for line in f` is fast and memory-safe even for huge files thanks to internal buffering. After breaking out of that loop early, the file position is undefined, so call `seek` before using other read methods. [PYNUT ch11 §Iteration on File Objects]

**File-like objects.** Code that only calls `.read()` works with *any* object that has `.read()`: a file, `io.BytesIO`, a socket wrapper, an S3 streaming body. "File-like" is relative to what the calling code actually uses. Don't break this with `isinstance` checks. [PYNUT ch11 §File-Like Objects and Polymorphism] The idea pairs with `Protocol` (1.6).

**In-memory files.** `io.StringIO` (text) and `io.BytesIO` (binary) behave like files backed by memory, which is useful in tests and for building upload payloads. `getvalue()` returns the whole buffer and fails after `close()`. [PYNUT ch11 §In-Memory Files]

**`tempfile`.** Creates temporary files and directories securely, for data too big for memory or handed to another process. Call it with keyword arguments, because the parameter order is confusing. [PYNUT ch11 §The tempfile Module]

**`pathlib`.** An object-oriented alternative to `os.path` strings. `Path` methods return `Path` objects, not `str`. On Windows you get `WindowsPath`, on Unix `PosixPath`. [PYNUT ch11 §The pathlib Module, §pathlib Methods Return Path Objects, Not Strings]

```python
import csv, gzip, io, tempfile
from pathlib import Path

def count_rows(stream):
    """Works with any text file-like object: real file, StringIO, decoded stream."""
    return sum(1 for _ in csv.DictReader(stream))

assert count_rows(io.StringIO("id,amt\n1,10\n2,20\n")) == 2

with tempfile.TemporaryDirectory(prefix="landing_") as tmp:
    root = Path(tmp)
    part = root / "dt=2026-12-21" / "part-000.csv.gz"
    part.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(part, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "amt"])
        w.writerows([[i, i * 10] for i in range(1000)])

    assert isinstance(part, Path) and part.suffixes == [".csv", ".gz"]
    assert part.stem == "part-000.csv" and part.parent.name == "dt=2026-12-21"
    assert [p.name for p in root.rglob("*.gz")] == ["part-000.csv.gz"]

    with gzip.open(part, "rt", encoding="utf-8", newline="") as f:  # streamed, not loaded
        assert count_rows(f) == 1000

    raw = part.read_bytes()
    assert raw[:2] == b"\x1f\x8b"                       # gzip magic bytes
    buf = io.BytesIO(raw)                                # e.g. an upload payload
    with gzip.open(buf, "rt", encoding="utf-8") as f:
        assert next(f).strip() == "id,amt"

    try:
        (root / "missing.csv").read_text()
    except FileNotFoundError as e:
        assert isinstance(e, OSError)

b = io.BytesIO(b"abc")
b.close()
try:
    b.getvalue()
except ValueError:
    pass                                                  # buffer freed on close
```

## 1.10 pydantic and schema validation patterns

**Why runtime validation.** Type hints and checkers can't see data that arrives at runtime from config files, APIs, databases or queues. The goal is to catch bad data *when it enters the system*, not at first use, which may happen in some distant component. Hand-written `if` checks quickly become unreadable. pydantic keeps the constraints in the type definition. [ROBUST ch14 §Runtime Checking With pydantic (intro), §Dynamic Configuration, §Closing Thoughts] Ramalho makes the same point: `TypedDict` can't validate JSON, so use pydantic (1.6). [FP ch15 §TypedDict]

**Parsing, not validating.** pydantic guarantees the types and constraints of the *output*, not the input. By default ("lax mode") it coerces where it safely can, so `'123'` becomes `123` for an `int` field, and raises `ValidationError` when it can't. *Strict mode* (`strict=True` per call, per field, or in the model config) rejects wrong input types instead. [PYDANTIC §Validation — a deliberate misnomer, §Strict Mode; ROBUST ch14 §Validation Versus Parsing]

**Version note.** *Robust Python* (2021) uses pydantic v1 APIs (`pydantic.error_wrappers`, `StrictInt`). The current API is v2: `BaseModel`, `model_validate`, `model_validate_json`, `model_dump`, `model_dump_json`, `field_validator`, `model_validator`, `ConfigDict`. Behaviour changed too: the book shows `5.5` silently truncated to `5` for an `int` field, but v2 rejects it (tested below, pydantic 2.14). [PYDANTIC §Basic model usage; ROBUST ch14 §Validation Versus Parsing]

**Key v2 features** [PYDANTIC §Models, §Validators, §Strict Mode]
- Extra keys are **ignored by default**. `ConfigDict(extra='forbid')` rejects them (good for data contracts), and `'allow'` keeps them in `__pydantic_extra__`.
- Field validators come in *after* (runs after pydantic's own parsing, so it's type-safe), *before*, *plain* and *wrap* kinds, written as `Annotated[..., AfterValidator(fn)]` or with `@field_validator`. A validator must **return** the value.
- Model validators (`@model_validator`) check rules across fields.
- Models are mutable by default.
- Strict mode depends on the input format. From a Python dict, an ISO string is rejected for a `datetime` field. From JSON (`model_validate_json`), the same string is accepted, because JSON has no date type. The docs say this and the code below confirms it. So validate raw payloads with `model_validate_json` rather than `json.loads` followed by `model_validate`. [PYDANTIC §Strict Mode]

```python
from datetime import datetime, timezone
from typing import Annotated, Literal
from pydantic import (AfterValidator, BaseModel, ConfigDict, Field,
                      ValidationError, model_validator)

def non_blank(v: str) -> str:
    if not v.strip():
        raise ValueError("must not be blank")
    return v.strip()                                 # validators must return the value

class OrderEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")        # data contract: no surprise columns
    order_id: Annotated[str, AfterValidator(non_blank)]
    amount: float = Field(ge=0)
    currency: Literal["USD", "EUR", "INR"]
    ts: datetime
    refund_of: str | None = None
    status: Literal["paid", "refunded"] = "paid"

    @model_validator(mode="after")
    def refund_needs_parent(self):
        if self.status == "refunded" and not self.refund_of:
            raise ValueError("refunded events need refund_of")
        return self

e = OrderEvent.model_validate_json(
    '{"order_id":" A1 ","amount":"19.5","currency":"INR","ts":"2026-12-21T10:00:00Z"}')
assert e.order_id == "A1" and e.amount == 19.5                # lax mode coerced "19.5"
assert e.ts == datetime(2026, 12, 21, 10, tzinfo=timezone.utc)
assert e.model_dump()["status"] == "paid"

def errors_of(data, **kw):
    try:
        OrderEvent.model_validate(data, **kw)
    except ValidationError as exc:
        return sorted(err["loc"][0] if err["loc"] else "__root__" for err in exc.errors())
    return []

base = {"order_id": "A1", "amount": 1, "currency": "USD", "ts": "2026-12-21T10:00:00Z"}
assert errors_of({**base, "amount": -1}) == ["amount"]
assert errors_of({**base, "currency": "GBP"}) == ["currency"]
assert errors_of({**base, "order_id": "  "}) == ["order_id"]
assert errors_of({**base, "surprise": 1}) == ["surprise"]          # extra='forbid'
assert errors_of({**base, "status": "refunded"}) == ["__root__"]   # cross-field rule
assert errors_of({**base, "amount": "1"}, strict=True) == ["amount", "ts"]  # strict, Python input: str rejected even for datetime
strict_json = '{"order_id":"A1","amount":1,"currency":"USD","ts":"2026-12-21T10:00:00Z"}'
assert OrderEvent.model_validate_json(strict_json, strict=True).amount == 1.0  # JSON input: ISO datetime string allowed
assert errors_of({**base, "amount": "x", "currency": "GBP"}) == ["amount", "currency"]  # all errors at once

class Count(BaseModel):
    n: int
assert Count(n="123").n == 123                      # lax coercion of a numeric string
try:
    Count(n=5.5)                                     # v2: fractional float rejected
except ValidationError:
    pass
else:
    raise AssertionError("expected rejection")

class Loose(BaseModel):
    x: int
assert Loose(x=1, y=2).model_dump() == {"x": 1}     # default: extras silently ignored
```
