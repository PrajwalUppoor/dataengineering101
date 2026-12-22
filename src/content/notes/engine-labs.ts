import type { PyLab } from '../types'

/**
 * Kafka, Iceberg and Spark cannot run in a browser, so these labs model one behaviour each in
 * plain Python. Each behaviour is the one described in the lesson's research note.
 */
export const KAFKA_OFFSETS: PyLab = {
  title: 'Commit after processing',
  task: 'A small Python model of a consumer. It commits each offset before processing the record, so a crash loses one. Move the commit so that a crash leads to reprocessing instead of loss.',
  setup: `records = ['order-1', 'order-2', 'order-3', 'order-4']`,
  start: `processed = []
committed = 0

def run(crash_at=None):
    global committed
    for offset in range(committed, len(records)):
        committed = offset + 1          # commit
        if offset == crash_at:
            return                      # crash
        processed.append(records[offset])

run(crash_at=2)   # first consumer crashes on the third record
run()             # its replacement resumes from the committed offset
print(processed)`,
  solution: `processed = []
committed = 0

def run(crash_at=None):
    global committed
    for offset in range(committed, len(records)):
        processed.append(records[offset])
        if offset == crash_at:
            return                      # crash before the commit
        committed = offset + 1          # commit

run(crash_at=2)
run()
print(processed)`,
  expect: "['order-1', 'order-2', 'order-3', 'order-3', 'order-4']",
}

export const KAFKA_COMPACTION: PyLab = {
  title: 'Log compaction and tombstones',
  task: 'A small Python model of compaction. Keep the latest value for each key, and let a record with a null value delete its key. Show the state once the tombstone itself has been removed too.',
  setup: `log = [('u1', 'ann'), ('u2', 'bo'), ('u1', 'anna'), ('u3', 'cy'), ('u2', None)]`,
  start: `def compact(log):
    state = {}
    for key, value in log:
        state.setdefault(key, value)   # keeps the FIRST value
    return state

print(compact(log))`,
  solution: `def compact(log):
    state = {}
    for key, value in log:
        if value is None:
            state.pop(key, None)       # tombstone
        else:
            state[key] = value
    return state

print(compact(log))`,
  expect: "{'u1': 'anna', 'u3': 'cy'}",
}

export const ICEBERG_COMMIT: PyLab = {
  title: 'Retry a lost commit',
  task: 'A small Python model of an Iceberg commit. Another writer commits first, so the pointer swap fails and this writer\'s file silently disappears. Retry on the new state until the swap succeeds.',
  setup: `catalog = {'version': 1, 'files': ['a.parquet']}

def swap(expected, files):
    "Atomically move the pointer, only if nobody committed since version \`expected\`."
    if catalog['version'] != expected:
        return False
    catalog.update(version=expected + 1, files=files)
    return True

def other_writer():
    swap(1, ['a.parquet', 'other.parquet'])`,
  start: `def commit(new_file, before_swap):
    version, files = catalog['version'], catalog['files']
    before_swap()                        # another writer may commit here
    swap(version, files + [new_file])    # the result is ignored

commit('b.parquet', before_swap=other_writer)
print(catalog['version'], catalog['files'])`,
  solution: `def commit(new_file, before_swap):
    while True:
        version, files = catalog['version'], catalog['files']
        before_swap()
        if swap(version, files + [new_file]):
            return

commit('b.parquet', before_swap=other_writer)
print(catalog['version'], catalog['files'])`,
  expect: "3 ['a.parquet', 'other.parquet', 'b.parquet']",
}

export const ICEBERG_EXPIRY: PyLab = {
  title: 'Expire snapshots safely',
  task: 'A small Python model of snapshot expiration. Return the files that can be deleted: only those no retained snapshot still needs. The starting code would delete a live file.',
  setup: `snapshots = {1: ['a', 'b'], 2: ['a', 'b', 'c'], 3: ['c', 'd']}`,
  start: `def deletable(snapshots, keep):
    expired = [s for s in snapshots if s not in keep]
    return sorted({f for s in expired for f in snapshots[s]})

print(deletable(snapshots, keep={3}))`,
  solution: `def deletable(snapshots, keep):
    expired = [s for s in snapshots if s not in keep]
    old = {f for s in expired for f in snapshots[s]}
    live = {f for s in keep for f in snapshots[s]}
    return sorted(old - live)

print(deletable(snapshots, keep={3}))`,
  expect: "['a', 'b']",
}

export const SPARK_STAGES: PyLab = {
  title: 'Count the stages',
  task: 'A simplified Python model of one straight chain of operations, where every join shuffles and coalesce only reduces partitions. Each shuffle boundary starts a new stage. Fix which operations are wide, and the count.',
  setup: `plans = {
    'daily_report': ['filter', 'select', 'groupBy', 'coalesce'],
    'enrich': ['filter', 'join', 'select', 'repartition'],
    'cleanup': ['select', 'filter', 'coalesce'],
}`,
  start: `WIDE = {'groupBy', 'join', 'repartition', 'coalesce'}

def stages(ops):
    return sum(op in WIDE for op in ops)

for name, ops in plans.items():
    print(name, stages(ops))`,
  solution: `WIDE = {'groupBy', 'join', 'repartition'}   # reducing coalesce is narrow

def stages(ops):
    return 1 + sum(op in WIDE for op in ops)

for name, ops in plans.items():
    print(name, stages(ops))`,
  expect: 'daily_report 2\nenrich 3\ncleanup 1',
}

export const SPARK_PIPELINE: PyLab = {
  title: 'Work out the pipeline order',
  task: 'A small Python model of declarative pipelines: you declare each step and what it reads, and the order is worked out for you. Return the steps so that each one comes after everything it reads.',
  setup: `steps = {
    'daily_revenue': ['clean_orders'],
    'clean_orders': ['raw_orders'],
    'raw_orders': [],
    'top_customers': ['clean_orders', 'raw_customers'],
    'raw_customers': [],
}`,
  start: `def run_order(steps):
    return list(steps)   # the order they were written in

print(run_order(steps))`,
  solution: `def run_order(steps):
    done = []
    def visit(name):
        if name not in done:
            for dependency in steps[name]:
                visit(dependency)
            done.append(name)
    for name in steps:
        visit(name)
    return done

print(run_order(steps))`,
  expect: "['raw_orders', 'clean_orders', 'daily_revenue', 'raw_customers', 'top_customers']",
}
