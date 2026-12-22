import type { Module } from '../types'

export const pyOptimize: Module = {
  num: 46,
  slug: 'python-code-optimization',
  title: 'Python: code optimization',
  file: 'research/python/05-code-optimization.md',
  books: ["Micha Gorelick & Ian Ozsvald, High Performance Python, 3rd ed. (O'Reilly, 2025)", "Luciano Ramalho, Fluent Python, 2nd ed. (O'Reilly, 2022)"],
  summary: 'Making Python data code faster: profile first, pick the right data structure, vectorize with NumPy, stream with backpressure, batch I/O and avoid needless copies.',
  minutes: 15,
  sections: [
    {
      heading: 'Profile first',
      cite: 'HPP3 ch2 §Profiling Efficiently, §Using the cProfile Module, §Strategies to Profile Your Code Successfully',
      points: [
        "Form a hypothesis about what's slow, then measure. The authors' blunt warning: your gut feeling will be wrong.",
        'Keep unit tests running so the faster code stays correct.',
        "Compiling or rewriting a block that isn't the bottleneck doesn't improve overall speed.",
        'Profilers add overhead; the book cites 10–100× slowdowns as typical.',
        'Take the min(): higher values come from other processes interfering, not from your code varying.',
        "timeit turns off garbage collection while timing by default. Pass 'gc.enable()' as setup to include GC cost.",
        'The pure-Python profile module is deprecated in 3.15 and will be removed in 3.17.',
      ],
      exercise: {
        kind: 'order',
        prompt: 'Put the profiling tools in the order the book uses them.',
        steps: [
          'A timing decorator or %timeit for a quick look.',
          'cProfile, sorted by cumulative time (-s cumulative), to find the slow functions.',
          'line_profiler on those functions (@profile, then kernprof -l -v) for per-line hit counts and time.',
        ],
      },
    },
    {
      heading: 'Data structures and complexity',
      cite: 'HPP3 ch4 §How Do Dictionaries and Sets Work?, §Resizing, §Hash Functions and Entropy',
      viz: 'opt-complexity',
      points: [
        'The docs suggest collections.deque when you add or remove at both ends.',
        'Every O(1) becomes O(n) if all keys hash alike',
        'maxlen makes a bounded buffer that drops items from the other end.',
        "The book's DE-relevant example: finding unique names with a list is O(n²), with a set it's O(n).",
        'On a sorted list, bisect gives O(log n) search. Sort once and search many times.',
      ],
      table: {
        head: ['Structure', 'Fast operations', 'Slow operations / notes'],
        rows: [
          ['list', 'append, index: O(1)', 'x in l: O(n)'],
          ['dict / set', 'lookup, insert, delete: O(1) average', 'Every O(1) becomes O(n) if all keys hash alike'],
          ['deque', 'Append and pop at either end: about O(1), thread-safe', 'maxlen makes a bounded buffer that drops items from the other end.'],
        ],
      },
      pylab: {
        title: 'Unique names in O(n)',
        task: 'The starting code keeps the names it has seen in a list, so each check scans the list: O(n²). Keep them in a set instead (first-seen order must stay the same for unique).',
        setup: `names = ["ana", "bo", "ana", "cy", "bo", "dee", "ana"]`,
        start: `seen, unique = [], []
for n in names:
    if n not in seen:
        seen.append(n)
        unique.append(n)
print(type(seen).__name__, unique)`,
        solution: `seen, unique = set(), []
for n in names:
    if n not in seen:
        seen.add(n)
        unique.append(n)
print(type(seen).__name__, unique)`,
        expect: `set ['ana', 'bo', 'cy', 'dee']`,
      },
    },
    {
      heading: 'Vectorization and broadcasting',
      cite: "HPP3 ch6 §Aren't Python Lists Good Enough?, §Enter numpy, §Memory Allocations and In-Place Operations",
      viz: 'opt-broadcast',
      points: [
        'Python lists hold pointers to boxed objects scattered in memory. NumPy stores values contiguously and loops in C.',
        'Book measurement for a vector norm: numpy.dot was about 50× faster than a pure-Python loop and 46.7× faster than a list comprehension.',
        "Preallocate and use in-place operations (+=, out=): the array's id() stays the same, so no new buffer was allocated.",
        'Shapes are compared from the trailing dimension backwards.',
        'Two dimensions are compatible if they\'re equal or one of them is 1.',
        'A real vectorized column expression beats all of them.',
        "Don't call concat repeatedly inside a loop. Collect the parts and build the result once.",
        "They don't help code that already calls vectorized NumPy, regex, string or database libraries, or I/O-bound code.",
      ],
      pylab: {
        title: 'Z-score every column, no loop',
        task: 'Standardize each column of X: subtract the column mean and divide by the column standard deviation. Use broadcasting instead of the Python loop, and print the result rounded to 2 places.',
        packages: ['numpy'],
        setup: `import numpy as np
X = np.array([[1.0, 10.0], [2.0, 20.0], [3.0, 30.0]])`,
        start: `Z = np.empty_like(X)
for j in range(X.shape[1]):
    for i in range(X.shape[0]):
        Z[i, j] = X[i, j] - X[:, j].mean()
print(np.round(Z, 2).tolist())`,
        solution: `Z = (X - X.mean(axis=0)) / X.std(axis=0)
print(np.round(Z, 2).tolist())`,
        expect: `[[-1.22, -1.22], [0.0, 0.0], [1.22, 1.22]]`,
      },
    },
    {
      heading: 'Streaming and backpressure',
      cite: 'HPP3 ch5 §Lazy Generator Evaluation, §Wrap-Up',
      viz: 'opt-backpressure',
      points: [
        'A generator holds only the current value. It\'s single-pass ("online").',
        'Backpressure stops a fast producer from swamping a slow consumer.',
        'In pull-based generator pipelines, backpressure is built in: nothing is produced until the consumer asks.',
        'Across threads or async tasks, a bounded queue.Queue(maxsize) / asyncio.Queue(maxsize) blocks the producer when it\'s full, and a semaphore limits work in flight.',
        "On the book's benchmark, more concurrent requests gave diminishing returns after about 250.",
      ],
    },
    {
      heading: 'I/O batching and serialization',
      cite: 'ORJSON',
      points: [
        'Every network call costs a fixed round-trip, so batch requests',
        'orjson.dumps returns bytes, not str.',
        'Non-str dict keys need OPT_NON_STR_KEYS.',
        'Unpacker can read a stream incrementally.',
        'Reading from a zero-copy source returns batches without allocating new memory.',
      ],
    },
    {
      heading: 'Avoiding copies',
      cite: 'PD-MIG; HPP3 ch7 §Pandas\'s Internal Model',
      points: [
        'Selections behave as copies, but data is actually copied only when someone writes, so many defensive .copy() calls are now redundant.',
        'The book suggests expecting 3–5× your data size in peak RAM while manipulating DataFrames, and says pandas suits datasets under about 10 GB.',
        'list(x), x[:] and copy.copy are shallow. Nested mutables are still shared.',
        'Arrow ↔ pandas conversion is zero-copy only for one-chunk integer or float columns with no nulls',
      ],
    },
  ],
  flashcards: [
    { front: 'What is step 1 of optimization?', back: 'Profile first.' },
    { front: 'Why take the min() of timeit.repeat()?', back: 'higher values come from other processes interfering, not from your code varying.' },
    { front: 'When are two broadcast dimensions compatible?', back: "Two dimensions are compatible if they're equal or one of them is 1." },
    { front: 'What does a bounded queue do when full?', back: "blocks the producer when it's full" },
    { front: 'What does orjson.dumps return?', back: 'orjson.dumps returns bytes, not str.' },
    { front: 'How much peak RAM should you expect for pandas work?', back: 'The book suggests expecting 3–5× your data size in peak RAM while manipulating DataFrames' },
    { front: 'Are list(x) and x[:] deep copies?', back: 'list(x), x[:] and copy.copy are shallow.' },
  ],
  quiz: [
    {
      q: 'Your pipeline already calls vectorized NumPy and spends its time in S3 reads. Will Numba or Cython speed it up?',
      options: ["They don't help", 'Yes, by 100×', 'Only Cython', 'Only on PyPy'],
      answer: 0,
      evidence: "They don't help code that already calls vectorized NumPy, regex, string or database libraries, or I/O-bound code.",
    },
    {
      q: 'Can a (3, 4) array be combined with a (3,) array by broadcasting?',
      options: ['Yes, always', 'Yes, the 3s match', 'operands could not be broadcast together', 'Only with out='],
      answer: 2,
      evidence: 'Shapes are compared from the trailing dimension backwards.',
    },
    {
      q: 'You build a DataFrame by calling pd.concat inside a loop over 10,000 parts. What should you do?',
      options: ['Call .copy() first', 'Collect the parts and build the result once.', 'Use iterrows', 'Use apply'],
      answer: 1,
      evidence: "Don't call concat repeatedly inside a loop. Collect the parts and build the result once.",
    },
    {
      q: 'Which pandas row-wise approach was slowest on the authors\' benchmark?',
      options: ['apply(raw=True)', 'apply', 'iterrows', 'iloc in a loop'],
      answer: 3,
      evidence: "On the authors' benchmark, iloc in a loop was slowest, then iterrows, then apply.",
    },
  ],
  reels: [
    { hook: 'Your gut is wrong', lines: ['Profile first.', "The authors' blunt warning: your gut feeling will be wrong.", 'Optimize only the bottleneck.'] },
    { hook: 'Stop the flood', lines: ['Backpressure stops a fast producer from swamping a slow consumer.', 'In pull-based generator pipelines, backpressure is built in', "a bounded queue.Queue(maxsize) / asyncio.Queue(maxsize) blocks the producer when it's full"] },
  ],
}
