import type { Module } from '../types'

export const pyNative: Module = {
  num: 42,
  slug: 'python-native-features',
  title: 'Python native features',
  file: 'research/python/01-native-features.md',
  books: [
    "Luciano Ramalho, Fluent Python, 2nd Edition (O'Reilly, 2022)",
    "Alex Martelli, Anna Martelli Ravenscroft, Steve Holden, Paul McGuire, Python in a Nutshell, 4th Edition (O'Reilly, 2023)",
    'Brett Slatkin, Effective Python, 3rd Edition (Addison-Wesley, 2024)',
    "Sev Leonard, Cost-Effective Data Pipelines (O'Reilly, 2023)",
    "Patrick Viafore, Robust Python (O'Reilly, 2021)",
  ],
  summary: 'Python features a data engineer leans on: generators, context managers, decorators, asyncio, threads and processes, typing and dataclasses, functools and itertools, exceptions and retries, file I/O and pydantic.',
  minutes: 18,
  sections: [
    {
      heading: 'Iterators and generators',
      cite: 'FP ch17 §How a Generator Works',
      points: [
        'An iterator has __next__ (returns the next item or raises StopIteration) and an __iter__ that returns itself.',
        'A for loop calls iter() on the iterable, then calls next() until StopIteration, which the loop swallows.',
        'Any function with yield in its body is a generator function: calling it does not run the body; it returns a generator object, which is an iterator.',
        'Each next() runs the body up to the next yield and suspends there.',
        'a generator pipeline processes one record at a time, so a file far larger than memory can be filtered and transformed in a fixed amount of RAM.',
      ],
      code: `def parse(rows):
    for row in rows:
        user, amount = row.split(",")
        yield user, int(amount)`,
    },
    {
      heading: 'Context managers',
      cite: 'FP ch18 §Context Managers and with Blocks, §Using @contextmanager',
      points: [
        'with packages the common try/finally pattern: cleanup runs even if the block exits by return, an exception or sys.exit().',
        'The as target receives what __enter__ returns, which need not be the context manager itself',
        'If __exit__ returns a truthy value, the exception is treated as handled and suppressed.',
        'If the block raised, the exception is re-raised at the yield line, so cleanup must sit in try/finally or it is skipped.',
        'ExitStack: enter a number of context managers not known in advance (for example, every file in a list); exits them in LIFO order.',
      ],
    },
    {
      heading: 'Decorators and closures',
      cite: 'FP ch9 §Decorators 101',
      points: [
        '@deco above def f is exactly f = deco(f).',
        'Decorators run immediately after the decorated function is defined, which is usually when the module is imported; the decorated function itself runs only when called.',
        "A closure is a function that keeps access to free variables: names from an enclosing function's local scope that are neither global nor local to itself.",
        'Declaring nonlocal count keeps it a free variable whose binding can be rebound.',
        'A naive wrapper hides the original __name__ and __doc__; @functools.wraps(func) copies them onto the wrapper.',
        'To give a decorator arguments, write a decorator factory that takes the arguments and returns the actual decorator',
      ],
      pylab: {
        title: 'A retry decorator that keeps its name',
        task: 'Finish the retry(times) decorator factory: call the function up to times attempts, re-raise on the last failure, and keep the original __name__ with functools.wraps. flaky_fetch fails twice, then succeeds.',
        setup: `import functools
calls = []`,
        start: `def retry(times):
    def decorator(func):
        def wrapper(*args, **kwargs):
            return func(*args, **kwargs)
        return wrapper
    return decorator

@retry(times=3)
def flaky_fetch(url):
    calls.append(url)
    if len(calls) < 3:
        raise ConnectionError
    return "ok"

print(flaky_fetch("s3://bucket/key"), len(calls), flaky_fetch.__name__)`,
        solution: `def retry(times):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except ConnectionError:
                    if attempt == times:
                        raise
        return wrapper
    return decorator

@retry(times=3)
def flaky_fetch(url):
    calls.append(url)
    if len(calls) < 3:
        raise ConnectionError
    return "ok"

print(flaky_fetch("s3://bucket/key"), len(calls), flaky_fetch.__name__)`,
        expect: 'ok 3 flaky_fetch',
      },
    },
    {
      heading: 'asyncio: gather vs TaskGroup',
      cite: 'PYDOC-TASKS §Task groups, §Running tasks concurrently',
      viz: 'py-gather',
      points: [
        'Concurrency means handling many pending tasks and making progress on them one at a time or in parallel.',
        'So any blocking call inside a coroutine (a time.sleep, a synchronous HTTP or database call, a CPU-heavy loop) freezes the event loop and every other coroutine.',
        "A blocking function that can't be rewritten should be pushed to a thread with asyncio.to_thread(...) (3.9+) or loop.run_in_executor(...).",
        'An asyncio.Semaphore(n) used as async with sem: caps how many coroutines run a section at once',
        'Runs awaitables concurrently and returns results in input order.',
        'With the default return_exceptions=False, the first exception propagates to the caller, but the other awaitables are not cancelled and keep running.',
        'When any task fails with an exception other than CancelledError, the remaining tasks are cancelled, and all failures are raised together as an ExceptionGroup (catch with except*).',
      ],
    },
    {
      heading: 'Threads, processes and the GIL',
      cite: "FP ch19 §Processes, Threads, and Python's Infamous GIL, §Thread-Based Nonsolution, §Chapter Summary",
      viz: 'py-gil',
      points: [
        'Processes have separate memory, so data passed between them must be serialized (pickled) to bytes, which costs time and fails for some objects.',
        'A Global Interpreter Lock guards interpreter internals, so only one thread runs Python bytecode at a time, whatever the core count.',
        "I/O-bound work: threads work well, because threads waiting on I/O don't hold the GIL.",
        'CPU-bound pure-Python work: threads are slower than sequential code (GIL contention plus context-switch cost). Use processes to use more than one core.',
        'Starting with Python 3.13, CPython offers a separate free-threaded build with the GIL disabled, so threads can run Python code on several cores in parallel.',
        'ThreadPoolExecutor and ProcessPoolExecutor share the same Executor interface, so you can switch between threads and processes by changing one line.',
        'as_completed(futures) yields futures as they finish.',
      ],
    },
    {
      heading: 'Type hints, Protocols and dataclasses',
      cite: 'FP ch5 §Main Features, §More About @dataclass, §Field Options, §Post-init Processing',
      points: [
        "CPython doesn't enforce annotations: a NamedTuple declared with lat: float will happily store a string.",
        'Any class with matching methods satisfies it with no inheritance.',
        "isinstance(obj, SomeProtocol) only checks that the methods exist. It doesn't check their signatures or return types",
        'A mutable default (tags: list = []) raises ValueError at class definition. Use field(default_factory=list).',
        'With eq=True and frozen=True, instances are hashable.',
        '__post_init__ runs at the end of the generated __init__. Use it for validation and derived fields.',
        'It types a dict with fixed keys for the checker only: the constructor builds a plain dict',
      ],
    },
    {
      heading: 'functools and itertools',
      cite: 'FP ch17 §Generator Functions in the Standard Library; PYDOC-ITERTOOLS §groupby',
      points: [
        'lru_cache(maxsize=128, typed=False) keeps a bounded cache and evicts the least recently used entry.',
        'partial(func, *args, **kwargs) returns a new callable with some arguments fixed in advance.',
        "groupby only groups consecutive items. It starts a new group whenever the key changes, so sort by the same key first. Unlike SQL GROUP BY, it doesn't gather equal keys from all over the input.",
        'batched(iterable, n) (3.12+) yields tuples of length n (the last may be shorter) and reads the input lazily.',
      ],
      pylab: {
        title: 'groupby is not GROUP BY',
        task: 'Count events per region. itertools.groupby only groups consecutive items, so the starting code reports eu twice. Fix it so each region appears once.',
        setup: `import itertools, operator
events = [("eu", 1), ("us", 2), ("eu", 3)]`,
        start: `for region, group in itertools.groupby(events, key=operator.itemgetter(0)):
    print(region, len(list(group)))`,
        solution: `ordered = sorted(events, key=operator.itemgetter(0))
for region, group in itertools.groupby(ordered, key=operator.itemgetter(0)):
    print(region, len(list(group)))`,
        expect: `eu 2
us 1`,
      },
    },
    {
      heading: 'Exceptions and retries',
      cite: 'CEDP ch4 §Idempotency, §Automatic Retries, §Retry Considerations, §Retry Levels in Data Pipelines',
      viz: 'py-backoff',
      points: [
        'Keep try blocks as small as possible and catch the narrowest exception types, so you don\'t hide unrelated bugs.',
        'raise New(...) from original sets __cause__ explicitly, so the traceback says the second was caused by the first.',
        'Give a module or package one root exception and raise only its subclasses.',
        'Retrying a step that is half-written (a loop inserting rows one at a time) can duplicate data. Make the step safe to repeat before adding retries.',
        "A connectivity blip or HTTP 429 may pass; a SQL error on a missing table won't, so fail fast on it.",
        'Use capped exponential backoff and limit the number of attempts.',
        'Retry at a single layer. If 5 stacked layers each try 3 times, the bottom layer sees 3⁵ = 243 times the load.',
        "Add jitter (randomness) to backoff delays so failed clients don't all retry at the same moment.",
      ],
    },
    {
      heading: 'Files, streams and pydantic',
      cite: 'PYNUT ch11 §File-Like Objects and Polymorphism',
      points: [
        'A file opened for reading is an iterator over its lines, and for line in f is fast and memory-safe even for huge files thanks to internal buffering.',
        'Code that only calls .read() works with any object that has .read(): a file, io.BytesIO, a socket wrapper, an S3 streaming body.',
        'Pass the encoding explicitly',
        'pydantic guarantees the types and constraints of the output, not the input.',
        "Extra keys are ignored by default. ConfigDict(extra='forbid') rejects them (good for data contracts)",
        'So validate raw payloads with model_validate_json rather than json.loads followed by model_validate.',
      ],
      pylab: {
        title: 'Reject surprise columns',
        task: "Make OrderEvent a data contract: unknown keys must be rejected and amount must be >= 0. Print the field names that failed for each payload (an empty list means it passed).",
        packages: ['pydantic'],
        setup: `from pydantic import BaseModel, ConfigDict, Field, ValidationError
payloads = [
    '{"order_id": "A1", "amount": 19.5}',
    '{"order_id": "A2", "amount": -1}',
    '{"order_id": "A3", "amount": 5, "coupon": "X"}',
]
def failures(model, raw):
    try:
        model.model_validate_json(raw)
        return []
    except ValidationError as exc:
        return [e["loc"][0] for e in exc.errors()]`,
        start: `class OrderEvent(BaseModel):
    order_id: str
    amount: float

for raw in payloads:
    print(failures(OrderEvent, raw))`,
        solution: `class OrderEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    order_id: str
    amount: float = Field(ge=0)

for raw in payloads:
    print(failures(OrderEvent, raw))`,
        expect: `[]
['amount']
['coupon']`,
      },
    },
  ],
  flashcards: [
    { front: 'What does calling a generator function do?', back: 'calling it does not run the body; it returns a generator object, which is an iterator.' },
    { front: 'Where is an exception re-raised inside @contextmanager?', back: 'the exception is re-raised at the yield line, so cleanup must sit in try/finally or it is skipped.' },
    { front: 'When do decorators run?', back: 'Decorators run immediately after the decorated function is defined, which is usually when the module is imported' },
    { front: 'Does gather cancel the other awaitables when one fails?', back: 'the other awaitables are not cancelled and keep running.' },
    { front: 'When are threads slower than sequential code?', back: 'CPU-bound pure-Python work: threads are slower than sequential code (GIL contention plus context-switch cost).' },
    { front: 'How does itertools.groupby differ from SQL GROUP BY?', back: 'groupby only groups consecutive items.' },
    { front: 'Why retry at a single layer?', back: 'If 5 stacked layers each try 3 times, the bottom layer sees 3⁵ = 243 times the load.' },
    { front: 'Do type hints do anything at runtime?', back: "CPython doesn't enforce annotations" },
  ],
  quiz: [
    {
      q: 'Inside an async pipeline you call a synchronous database driver. What happens?',
      options: ['Only that coroutine waits', 'freezes the event loop and every other coroutine', 'The driver becomes async', 'Python starts a thread for it'],
      answer: 1,
      evidence: 'So any blocking call inside a coroutine (a time.sleep, a synchronous HTTP or database call, a CPU-heavy loop) freezes the event loop and every other coroutine.',
    },
    {
      q: 'One task in an asyncio.TaskGroup raises. What happens to its siblings?',
      options: ['the remaining tasks are cancelled', 'They keep running', 'They are retried', 'They are awaited before the error is raised'],
      answer: 0,
      evidence: 'When any task fails with an exception other than CancelledError, the remaining tasks are cancelled, and all failures are raised together as an ExceptionGroup (catch with except*).',
    },
    {
      q: 'You define @dataclass class Batch with tags: list = []. What happens?',
      options: ['Each instance shares one list', 'It works fine', 'The list is copied', 'raises ValueError at class definition'],
      answer: 3,
      evidence: 'A mutable default (tags: list = []) raises ValueError at class definition. Use field(default_factory=list).',
    },
    {
      q: 'A step that inserts rows one at a time fails half-way. What must be true before you add retries?',
      options: ['The step uses threads', 'The step has jitter', 'Make the step safe to repeat', 'The step has 5 layers'],
      answer: 2,
      evidence: 'Retrying a step that is half-written (a loop inserting rows one at a time) can duplicate data. Make the step safe to repeat before adding retries.',
    },
  ],
  reels: [
    { hook: 'gather vs TaskGroup', lines: ['Runs awaitables concurrently and returns results in input order.', 'the other awaitables are not cancelled and keep running.', 'the remaining tasks are cancelled, and all failures are raised together as an ExceptionGroup'] },
    { hook: 'Retries that do not hurt', lines: ['Use capped exponential backoff and limit the number of attempts.', 'Retry at a single layer.', "Add jitter (randomness) to backoff delays so failed clients don't all retry at the same moment."] },
  ],
}
