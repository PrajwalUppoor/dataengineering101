import type { Module } from '../types'

export const airflow: Module = {
  num: 32,
  slug: 'apache-airflow',
  title: 'Apache Airflow',
  file: 'research/tools/01-airflow.md',
  books: ['Julian de Ruiter, Ismael Cabral, Kris Geusebroek, Daniel van der Ende & Bas Harenslak, Data Pipelines with Apache Airflow, 2nd ed. (Manning, 2026)'],
  summary: 'Airflow schedules and orchestrates batch pipelines written as Python DAGs: architecture, timetables, assets, mapping, sensors and production practice.',
  minutes: 17,
  sections: [
    {
      heading: 'What Airflow is, and when not to use it',
      cite: 'DPAA2 §1.2',
      points: [
        'Airflow orchestrates batch pipelines defined as DAGs in Python code.',
        'It schedules them, runs tasks on workers, retries failures, keeps history, and supports incremental loads and backfills.',
        "Streaming. It's built for recurring batch runs, not per-event processing.",
        'Teams with little programming experience. A GUI tool such as Azure Data Factory may fit better.',
        "Airflow orchestrates. It doesn't process heavy data itself; offload that work",
      ],
    },
    {
      heading: 'Architecture and executors',
      cite: 'DPAA2 §15.1',
      points: [
        'API server: the UI, and the hub other components talk to. New in Airflow 3: tasks no longer access the metastore directly.',
        'core.parallelism = 32: task instances running at once, globally.',
        'All tasks share default_pool, which has 128 slots.',
        'Budget at least about 200 MB RAM per worker process as a baseline.',
        'Structure changes are recorded in the metastore and visible in the UI. In 3.0 a rerun always uses the latest version.',
      ],
      table: {
        head: ['Executor', 'Distributed?', 'Notes'],
        rows: [
          ['Local', 'No', 'Single machine, up to 32 parallel processes by default.'],
          ['Celery', 'Yes', 'Scales out over several machines.'],
          ['Kubernetes', 'Yes', 'Containerized; a pod per task.'],
          ['Edge', 'Yes', "Runs tasks outside Airflow's own environment, e.g. on-prem while Airflow is in the cloud."],
        ],
      },
      exercise: {
        kind: 'match',
        prompt: 'Match each Airflow component to its job.',
        pairs: [
          { left: 'DAG processor', right: 'parses DAG files and stores the results in the metastore.' },
          { left: 'Scheduler', right: 'decides what to run and queues it.' },
          { left: 'Triggerer', right: 'runs deferred tasks asynchronously. Only needed for deferrable operators.' },
          { left: 'Workers', right: 'run the tasks, under the chosen executor.' },
        ],
      },
    },
    {
      heading: 'DAGs, TaskFlow and trigger rules',
      cite: 'DPAA2 §6.4',
      viz: 'af-trigger-rules',
      points: [
        'An operator is a unit of work, like BashOperator or PythonOperator. A task is an operator placed in a DAG, managed by Airflow.',
        'Use >> / <<, including lists for fan-out and fan-in.',
        'Airflow rejects cycles when it loads the DAG',
        '@task turns a Python function into a task.',
        "Passing one task's return value into another creates both the XCom and the dependency.",
      ],
      table: {
        head: ['Trigger rule', 'Behaviour'],
        rows: [
          ['all_success', 'Default all_success: every upstream task must succeed. Failures and skips propagate downstream.'],
          ['none_failed', 'tolerates skips but not failures. Use it to join after a branch.'],
          ['all_done', 'runs regardless of upstream outcome. Use it for cleanup.'],
          ['one_failed / one_success', 'eager rules that fire as soon as one upstream task matches.'],
        ],
      },
    },
    {
      heading: 'Scheduling: trigger vs interval timetables',
      cite: 'DPAA2 §3.3–3.4',
      viz: 'af-timetable',
      points: [
        'Trigger-based (CronTriggerTimetable) runs at the scheduled time. Use it for "run at midnight" jobs.',
        'Interval-based (CronDataIntervalTimetable, DeltaDataIntervalTimetable',
        'splits time into data intervals and runs after the interval ends.',
        'The run for 2025‑01‑01 starts on 2025‑01‑02 00:00 and receives data_interval_start / data_interval_end for incremental loads.',
        'A cron string or preset like "@daily" now means a trigger schedule. In Airflow 2 it meant an interval schedule.',
        'catchup is off by default in Airflow 3. It was on in Airflow 2. Set it explicitly per DAG.',
        'With catchup on, Airflow runs every past interval since start_date.',
        "You're limited by how much history the source keeps; the book's API kept only 7 days.",
      ],
      pylab: {
        title: 'Daily data intervals',
        task: 'For a daily interval timetable starting 2025-01-01, print the first three runs as "data_interval_start -> data_interval_end, runs at run_after". The starting code runs each interval at its start, the way a trigger timetable would. Fix it so each run starts after its interval ends.',
        setup: `from datetime import date, timedelta`,
        start: `start = date(2025, 1, 1)
for i in range(3):
    s = start + timedelta(days=i)
    e = s + timedelta(days=1)
    print(f"{s} -> {e}, runs at {s}")`,
        solution: `start = date(2025, 1, 1)
for i in range(3):
    s = start + timedelta(days=i)
    e = s + timedelta(days=1)
    print(f"{s} -> {e}, runs at {e}")`,
        expect: `2025-01-01 -> 2025-01-02, runs at 2025-01-02
2025-01-02 -> 2025-01-03, runs at 2025-01-03
2025-01-03 -> 2025-01-04, runs at 2025-01-04`,
      },
    },
    {
      heading: 'Asset-aware scheduling',
      cite: 'DPAA2 §4.1–4.8',
      points: [
        "An Asset is a logical reference identified by a URI-like string (s3://bucket/key, file:///data/x). Airflow doesn't check the location.",
        'A task lists the asset in outlets. When it succeeds, it emits an asset event.',
        'A consumer DAG with schedule=[asset] runs when the event arrives.',
        'This replaces fragile time offsets between DAGs.',
        'A consumer can wait on several assets. Logical & / | expressions are supported.',
        'AssetOrTimeSchedule runs on either a cron timetable or new data.',
      ],
    },
    {
      heading: 'XCom, dynamic task mapping and pools',
      cite: 'DPAA2 §6.5.2–6.5.4',
      points: [
        "An XCom creates a hidden dependency that the scheduler doesn't see.",
        'It can break atomicity. The book\'s example: a task passed an API token by XCom; the token expired, so reruns of the next task failed.',
        'For larger data, write to storage and pass the path, or use a custom XCom backend.',
        '.expand() creates one task instance per input item at run time, e.g. one per file that arrived today.',
        "Each instance retries independently. A factory loop can't do this, because it fixes the DAG shape at parse time.",
        'A pool has a fixed number of slots. Tasks assigned to it must take a slot before running.',
      ],
      table: {
        head: ['Metastore', 'XCom size limit'],
        rows: [
          ['SQLite', 'SQLite BLOB 2 GB'],
          ['PostgreSQL', 'PostgreSQL BYTEA 1 GB'],
          ['MySQL', 'MySQL BLOB 64 KB'],
        ],
      },
    },
    {
      heading: 'Sensors and deferrable operators',
      cite: 'DPAA2 §7.1–7.1.2',
      viz: 'af-sensors',
      points: [
        'The default timeout is 7 days, then the sensor fails.',
        'In the default poke mode, a waiting sensor holds a worker slot the whole time.',
        'mode="reschedule" frees the slot between pokes.',
        'Deferrable operators hand the waiting to the triggerer and free the worker slot.',
        'Runs can also start from the REST API / CLI or from messages.',
      ],
    },
    {
      heading: 'Production DAGs, testing and deployment',
      cite: 'DPAA2 §12.1',
      points: [
        'Keep credentials in connections or a secrets backend, never hard-coded.',
        'Do no heavy computation at the top level of a DAG file. It runs on every parse and blocks the DAG processor.',
        'Idempotent: overwrite outputs on rerun, and watch side effects such as notifications.',
        "Don't rely on a worker's local disk: the next task may run on another machine.",
        'Start with a DAG integrity test that loads every DAG in CI.',
        'It catches import errors, cycles and duplicate task IDs; a common bug is a fixed task_id inside a loop.',
        'Managed: Astronomer, Google Cloud Composer, Amazon MWAA.',
      ],
      exercise: {
        kind: 'sort',
        prompt: 'Good practice or a trap?',
        buckets: ['Good practice', 'Trap'],
        items: [
          { text: 'Load incrementally by data interval.', bucket: 0 },
          { text: 'Specify schedules explicitly.', bucket: 0 },
          { text: 'Offload work to the source or target system (SQL, Spark)', bucket: 0 },
          { text: 'a fixed task_id inside a loop', bucket: 1 },
          { text: 'heavy computation at the top level of a DAG file', bucket: 1 },
          { text: "rely on a worker's local disk", bucket: 1 },
        ],
      },
    },
  ],
  flashcards: [
    { front: 'When does an interval-based run for 2025-01-01 start?', back: 'The run for 2025‑01‑01 starts on 2025‑01‑02 00:00' },
    { front: 'What does "@daily" mean in Airflow 3?', back: 'A cron string or preset like "@daily" now means a trigger schedule.' },
    { front: 'Which trigger rule joins after a branch?', back: 'none_failed: tolerates skips but not failures. Use it to join after a branch.' },
    { front: 'Why keep XComs small?', back: 'For larger data, write to storage and pass the path, or use a custom XCom backend.' },
    { front: 'What does .expand() do?', back: '.expand() creates one task instance per input item at run time' },
    { front: 'Why can poke-mode sensors deadlock a DAG?', back: 'In the default poke mode, a waiting sensor holds a worker slot the whole time.' },
    { front: 'What should the first test of a DAG repo be?', back: 'Start with a DAG integrity test that loads every DAG in CI.' },
  ],
  quiz: [
    {
      q: 'A DAG uses a branch, then a join task with the default trigger rule. One branch is skipped. What happens to the join?',
      options: ['It runs', 'It fails', 'Failures and skips propagate downstream.', 'Airflow picks a branch again'],
      answer: 2,
      evidence: 'Default all_success: every upstream task must succeed. Failures and skips propagate downstream.',
    },
    {
      q: 'You upgrade from Airflow 2 to 3 and a DAG no longer backfills. Why?',
      options: ['catchup is off by default in Airflow 3.', 'start_date was removed', 'Backfills need the Celery executor', 'Assets replaced schedules'],
      answer: 0,
      evidence: 'catchup is off by default in Airflow 3. It was on in Airflow 2. Set it explicitly per DAG.',
    },
    {
      q: 'Which component runs deferred tasks?',
      options: ['Scheduler', 'DAG processor', 'API server', 'Triggerer: runs deferred tasks asynchronously.'],
      answer: 3,
      evidence: 'Triggerer: runs deferred tasks asynchronously. Only needed for deferrable operators.',
    },
    {
      q: 'You must load one table per file that arrived today. What fits?',
      options: ['A for loop at parse time', '.expand() creates one task instance per input item at run time', 'One XCom per file', 'A sensor per file'],
      answer: 1,
      evidence: '.expand() creates one task instance per input item at run time, e.g. one per file that arrived today.',
    },
  ],
  reels: [
    { hook: 'Interval or trigger?', lines: ['Trigger-based (CronTriggerTimetable) runs at the scheduled time.', 'splits time into data intervals and runs after the interval ends.', 'A cron string or preset like "@daily" now means a trigger schedule.'] },
    { hook: 'Sensors that block everything', lines: ['In the default poke mode, a waiting sensor holds a worker slot the whole time.', 'mode="reschedule" frees the slot between pokes.', 'Deferrable operators hand the waiting to the triggerer and free the worker slot.'] },
  ],
}
