---
topic: "Apache Airflow (3.x)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. The book describes Airflow 3.0/3.1; the code blocks
  were run against apache-airflow 3.4.1 (installed with the official
  constraints file) in .venv-research-airflow. Airflow doesn't run on native
  Windows (its DAG processor imports the POSIX-only fcntl module), so the
  blocks check DAG *definitions* through the Task SDK: structure, timetables,
  defaults, cycle detection, mapping. Nothing here starts a scheduler or
  executes a task.
sources:
  DPAA2: "Julian de Ruiter, Ismael Cabral, Kris Geusebroek, Daniel van der Ende & Bas Harenslak, Data Pipelines with Apache Airflow, 2nd ed. (Manning, 2026). https://learning.oreilly.com/library/view/-/9781633436374/"
---

# Apache Airflow (3.x)

Airflow schedules and orchestrates batch pipelines written as Python DAGs: architecture, timetables, assets, mapping, sensors and production practice.

## 1. What Airflow is, and when not to use it

**What it does.** Airflow orchestrates batch pipelines defined as **DAGs in Python code**. It schedules them, runs tasks on workers, retries failures, keeps history, and supports **incremental loads and backfills**. [DPAA2 §1.2]

**When not to choose it** [DPAA2 §1.3.2]
- **Streaming.** It's built for recurring batch runs, not per-event processing.
- **Teams with little programming experience.** A GUI tool such as Azure Data Factory may fit better.
- **Very large DAG code bases** without engineering discipline (reuse, small single-purpose tasks).
- Airflow orchestrates. It doesn't process heavy data itself; offload that work (see §8).

## 2. Architecture and executors (Airflow 3)

**Components** [DPAA2 §15.1]
- **API server**: the UI, and the hub other components talk to. New in Airflow 3: tasks no longer access the metastore directly.
- **DAG processor**: parses DAG files and stores the results in the metastore.
- **Scheduler**: decides what to run and queues it.
- **Triggerer**: runs deferred tasks asynchronously. Only needed for deferrable operators.
- **Workers**: run the tasks, under the chosen **executor**.
- **Metastore**: the database.

**Executors** [DPAA2 §15.2.2, Table 15.1]

| Executor | Distributed? | Notes |
|---|---|---|
| **Local** | No | Single machine, up to 32 parallel processes by default. |
| **Celery** | Yes | Scales out over several machines. |
| **Kubernetes** | Yes | Containerized; a pod per task. |
| **Edge** | Yes | Runs tasks outside Airflow's own environment, e.g. on-prem while Airflow is in the cloud. |

**Concurrency limits** [DPAA2 §15.4.4, Table 15.2]
- `core.parallelism` = **32**: task instances running at once, globally.
- `core.max_active_tasks_per_dag` = **16**.
- `core.max_active_runs_per_dag` = **16**.
- `celery.worker_concurrency` = 16.
- All tasks share `default_pool`, which has **128** slots.
- Budget **at least about 200 MB RAM per worker process** as a baseline.

**DAG versioning (new in Airflow 3).** Structure changes are recorded in the metastore and visible in the UI. In 3.0 a rerun always uses the latest version. [DPAA2 §2.6]

```python
# research-venv: airflow
import os, tempfile, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()            # never touch ~/airflow
warnings.filterwarnings("ignore")
from airflow.configuration import conf

assert conf.getint("core", "parallelism") == 32
assert conf.getint("core", "max_active_tasks_per_dag") == 16
assert conf.getint("core", "max_active_runs_per_dag") == 16
assert conf.getint("core", "default_pool_task_slot_count") == 128
assert conf.getboolean("scheduler", "catchup_by_default") is False      # Airflow 3 default
```

## 3. DAGs, tasks, TaskFlow, dependencies and trigger rules

**Operators vs tasks.** An operator is a unit of work, like `BashOperator` or `PythonOperator`. A task is an operator placed in a DAG, managed by Airflow. [DPAA2 §2.2.1]

**Dependencies.** Use `>>` / `<<`, including lists for fan-out and fan-in. Airflow **rejects cycles** when it loads the DAG; in 3.4.1 the check is `DAG.check_cycle()`, not the end of the `with` block (verified). [DPAA2 §6.1; §10.1.1]

**TaskFlow API** [DPAA2 §6.6]
- `@task` turns a Python function into a task.
- Passing one task's return value into another **creates both the XCom and the dependency**. That avoids the separate push/pull functions of the classic API.

**Trigger rules** [DPAA2 §6.4]
- Default **`all_success`**: every upstream task must succeed. Failures *and skips* propagate downstream.
- **`none_failed`**: tolerates skips but not failures. Use it to join after a **branch**.
- **`all_done`**: runs regardless of upstream outcome. Use it for cleanup.
- **`one_failed`** / **`one_success`**: eager rules that fire as soon as one upstream task matches.

```python
# research-venv: airflow
import os, tempfile, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()
warnings.filterwarnings("ignore")
import pendulum
from airflow.sdk import DAG, task
from airflow.exceptions import AirflowDagCycleException
from airflow.providers.standard.operators.empty import EmptyOperator
from airflow.utils.trigger_rule import TriggerRule

with DAG(dag_id="orders_daily", start_date=pendulum.datetime(2025, 1, 1, tz="UTC"),
         schedule=None) as dag:
    @task
    def extract() -> list[int]:
        return [1, 2, 3]

    @task
    def load(rows: list[int]) -> int:
        return len(rows)

    @task.branch
    def choose(n: int) -> str:
        return "full_refresh" if n > 1000 else "incremental"

    n = load(extract())                       # TaskFlow: data flow defines the dependency
    full, inc = EmptyOperator(task_id="full_refresh"), EmptyOperator(task_id="incremental")
    join = EmptyOperator(task_id="join", trigger_rule=TriggerRule.NONE_FAILED)   # join after branch
    cleanup = EmptyOperator(task_id="cleanup", trigger_rule=TriggerRule.ALL_DONE)
    choose(n) >> [full, inc] >> join >> cleanup

tasks = {t.task_id: t for t in dag.tasks}
assert tasks["load"].upstream_task_ids == {"extract"}
assert tasks["join"].upstream_task_ids == {"full_refresh", "incremental"}
assert tasks["extract"].trigger_rule == TriggerRule.ALL_SUCCESS          # default
assert tasks["join"].trigger_rule == TriggerRule.NONE_FAILED
assert tasks["cleanup"].trigger_rule == TriggerRule.ALL_DONE

try:
    with DAG(dag_id="cyclic", schedule=None) as bad:
        a, b, c = (EmptyOperator(task_id=x) for x in "abc")
        a >> b >> c >> a
    bad.check_cycle()                         # what the DAG processor runs when it loads the file
except AirflowDagCycleException:
    pass
else:
    raise AssertionError("cycle should be rejected")
```

## 4. Scheduling: trigger vs interval timetables, catchup and backfills

**Two kinds of timetable** [DPAA2 §3.3–3.4]
- **Trigger-based** (`CronTriggerTimetable`) runs **at** the scheduled time. Use it for "run at midnight" jobs.
- **Interval-based** (`CronDataIntervalTimetable`, `DeltaDataIntervalTimetable`; the book's listing spells it `DeltaIntervalTimetable`, but the class in 3.4.1 is `DeltaDataIntervalTimetable`) splits time into **data intervals** and runs **after the interval ends**. The run for 2025‑01‑01 starts on 2025‑01‑02 00:00 and receives `data_interval_start` / `data_interval_end` for **incremental loads**.

**Airflow 2 → 3 traps** [DPAA2 §3.3 "Changes in scheduling behavior between Airflow 2 and 3"]
- **A cron string or preset like `"@daily"` now means a *trigger* schedule.** In Airflow 2 it meant an interval schedule. The book recommends naming the timetable class explicitly.
- **`catchup` is off by default in Airflow 3.** It was on in Airflow 2. Set it explicitly per DAG.

**Backfills** [DPAA2 §3.6]
- With catchup on, Airflow runs every past interval since `start_date`.
- You can also clear past runs to reprocess history after a code fix.
- You're limited by how much history the source keeps; the book's API kept only 7 days.

**Template context** [DPAA2 §5.2–5.3, Table 5.1]
- Operator arguments are Jinja-templated.
- Useful variables: `logical_date`, `ds` (`YYYY-MM-DD`), `ds_nodash`, `data_interval_start` / `data_interval_end`, `prev_data_interval_end_success`, `run_id`, `params`, `triggering_asset_events`.
- Airflow 3 removed variables that were already deprecated in 2.x.

```python
# research-venv: airflow
import os, tempfile, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()
warnings.filterwarnings("ignore")
import pendulum
from airflow.timetables.base import TimeRestriction
from airflow.timetables.interval import CronDataIntervalTimetable, DeltaDataIntervalTimetable
from airflow.timetables.trigger import CronTriggerTimetable

start = pendulum.datetime(2025, 1, 1, tz="UTC")
first = dict(last_automated_data_interval=None, restriction=TimeRestriction(start, None, True))

interval = CronDataIntervalTimetable("0 0 * * *", timezone="UTC").next_dagrun_info(**first)
assert interval.data_interval.start == start
assert interval.data_interval.end == start.add(days=1)
assert interval.run_after == start.add(days=1)          # runs AFTER the interval closes

trigger = CronTriggerTimetable("0 0 * * *", timezone="UTC").next_dagrun_info(**first)
assert trigger.run_after == start                       # runs AT the scheduled time
assert trigger.data_interval.start == trigger.data_interval.end   # no real interval

nxt = CronDataIntervalTimetable("0 0 * * *", timezone="UTC").next_dagrun_info(
    last_automated_data_interval=interval.data_interval, restriction=TimeRestriction(start, None, True))
assert nxt.data_interval.start == interval.data_interval.end      # contiguous, no gaps

two_day = DeltaDataIntervalTimetable(pendulum.duration(days=2)).next_dagrun_info(**first)
assert two_day.data_interval.end - two_day.data_interval.start == pendulum.duration(days=2)
```

## 5. Asset-aware scheduling

**Assets connect DAGs through data** [DPAA2 §4.1–4.8]
- An **Asset** is a logical reference identified by a URI-like string (`s3://bucket/key`, `file:///data/x`). Airflow doesn't check the location.
- A task lists the asset in **`outlets`**. When it succeeds, it emits an **asset event**.
- A consumer DAG with `schedule=[asset]` runs when the event arrives.
- This replaces fragile time offsets between DAGs.

**More options**
- A consumer can wait on several assets. Logical `&` / `|` expressions are supported.
- Events can carry **extra metadata**.
- **`AssetOrTimeSchedule`** runs on either a cron timetable or new data.

**Known issue.** In Airflow 3, the `source_dag_run` attribute of asset events is missing. [DPAA2 §4.4 note]

```python
# research-venv: airflow
import os, tempfile, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()
warnings.filterwarnings("ignore")
import pendulum
from airflow.sdk import DAG, Asset, task
from airflow.timetables.assets import AssetOrTimeSchedule
from airflow.timetables.interval import CronDataIntervalTimetable
from airflow.timetables.trigger import CronTriggerTimetable

events = Asset("s3://lake/raw/events")
customers = Asset("s3://lake/raw/customers")

with DAG(dag_id="producer", start_date=pendulum.datetime(2025, 1, 1, tz="UTC"),
         schedule=CronDataIntervalTimetable("0 0 * * *", timezone="UTC")) as producer:
    @task(outlets=[events])
    def fetch_events(): ...
    fetch_events()

with DAG(dag_id="consumer", start_date=pendulum.datetime(2025, 1, 1, tz="UTC"),
         schedule=(events & customers)) as consumer:          # both must update
    @task
    def build_stats(): ...
    build_stats()

with DAG(dag_id="hybrid", start_date=pendulum.datetime(2025, 1, 1, tz="UTC"),
         schedule=AssetOrTimeSchedule(timetable=CronTriggerTimetable("0 1 * * 3", timezone="UTC"),
                                      assets=[events])) as hybrid:
    @task
    def weekly_or_on_data(): ...
    weekly_or_on_data()

assert producer.tasks[0].outlets == [events]
assert type(consumer.timetable).__name__ == "AssetTriggeredTimetable"
assert type(hybrid.timetable).__name__ == "AssetOrTimeSchedule"
```

## 6. Sharing data (XCom), dynamic task mapping and pools

**XCom: use it for small values only** [DPAA2 §6.5.2–6.5.4]
- An XCom creates a **hidden dependency** that the scheduler doesn't see.
- It can break atomicity. The book's example: a task passed an API token by XCom; the token expired, so reruns of the next task failed.
- Values must be serializable.
- Default storage is the metastore, with size limits per database: SQLite BLOB **2 GB**, PostgreSQL BYTEA **1 GB**, MySQL BLOB **64 KB**.
- For larger data, write to storage and pass the path, or use a **custom XCom backend**.

**Dynamic Task Mapping** [DPAA2 §12.1.8]
- `.expand()` creates one task instance per input item **at run time**, e.g. one per file that arrived today.
- Each instance retries independently. A factory loop can't do this, because it fixes the DAG shape at parse time.

**Pools** [DPAA2 §12.4]
- A pool has a fixed number of slots. Tasks assigned to it must take a slot before running.
- Use pools to protect shared resources: databases, GPUs, Spark clusters.

```python
# research-venv: airflow
import os, tempfile, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()
warnings.filterwarnings("ignore")
import pendulum
from airflow.sdk import DAG, task

with DAG(dag_id="per_file", start_date=pendulum.datetime(2025, 1, 1, tz="UTC"), schedule=None) as dag:
    @task
    def list_new_files() -> list[str]:
        return ["s3://landing/a.csv", "s3://landing/b.csv"]

    @task(pool="warehouse", retries=3)
    def load_file(path: str, table: str) -> int:
        return 1

    loaded = load_file.partial(table="raw.orders").expand(path=list_new_files())

mapped = next(t for t in dag.tasks if t.task_id == "load_file")
from airflow.sdk.definitions.mappedoperator import MappedOperator
assert isinstance(mapped, MappedOperator)                 # instances decided at run time
assert mapped.pool == "warehouse" and mapped.partial_kwargs["retries"] == 3
assert mapped.upstream_task_ids == {"list_new_files"}
```

## 7. Sensors, deferrable operators and external triggers

**Sensor behaviour** [DPAA2 §7.1–7.1.2]
- Sensors poll a condition.
- The **default timeout is 7 days**, then the sensor fails.
- In the default **`poke`** mode, a waiting sensor **holds a worker slot** the whole time.

**Sensor deadlock.** The book's example: a daily DAG whose sensors never succeed piles up 3 sensors a day. By day 6 it fills the 16-task limit and blocks the DAG. At the global limit, it blocks everything.

**Fixes** [DPAA2 §7.1.2]
- `mode="reschedule"` frees the slot between pokes.
- Shorter `timeout`s.
- `max_active_tasks`.
- **Deferrable operators** hand the waiting to the **triggerer** and free the worker slot.

**Other triggers.** Runs can also start from the **REST API / CLI** or from **messages**. [DPAA2 §7.2–7.3]

```python
# research-venv: airflow
import os, tempfile, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()
warnings.filterwarnings("ignore")
import datetime as dt
from airflow.sdk import DAG
from airflow.providers.standard.sensors.filesystem import FileSensor

with DAG(dag_id="wait_for_drop", schedule=None) as dag:
    default = FileSensor(task_id="default", filepath="/data/in.csv")
    safe = FileSensor(task_id="safe", filepath="/data/in.csv", mode="reschedule",
                      poke_interval=300, timeout=dt.timedelta(hours=6).total_seconds())

assert default.mode == "poke"                              # holds a worker slot while waiting
assert default.timeout == dt.timedelta(days=7).total_seconds()   # 7-day default
assert safe.mode == "reschedule" and safe.timeout == 6 * 3600
```

## 8. Best practices for production DAGs

**Write clean DAGs** [DPAA2 §12.1]
- Use style tools (Ruff has Airflow rules).
- Keep **credentials in connections or a secrets backend**, never hard-coded.
- **Do no heavy computation at the top level of a DAG file.** It runs on every parse and blocks the DAG processor.
- Use factories for repeated patterns, and task groups for readability.
- Specify schedules **explicitly**.

**Reproducible tasks** [DPAA2 §12.2]
- **Idempotent**: overwrite outputs on rerun, and watch side effects such as notifications.
- **Deterministic**: same input, same output.
- Functional style.

**Handle data efficiently** [DPAA2 §12.3]
- Limit the data processed.
- Load **incrementally** by data interval.
- Cache intermediate results.
- **Don't rely on a worker's local disk**: the next task may run on another machine.
- **Offload work** to the source or target system (SQL, Spark), since Airflow only orchestrates.

## 9. Testing and deployment

**Testing** [DPAA2 §10.1–10.4]
- Start with a **DAG integrity test** that loads every DAG in CI. It catches import errors, cycles and duplicate task IDs; a common bug is a fixed `task_id` inside a loop.
- Then unit-test operators and functions with pytest.
- `dag.test()` runs a whole DAG in one process. The book notes it was broken in Airflow 3.1.
- Use separate environments: dev, test, acceptance, prod (DTAP).

**Deployment** [DPAA2 §17.1–17.2]
- Managed: **Astronomer**, **Google Cloud Composer**, **Amazon MWAA**.
- Self-managed: **Kubernetes with the official Helm chart**, with an external metadata database. DAGs ship baked into the image, on a volume, or via git-sync.

```python
# research-venv: airflow
# A DAG integrity test in the spirit of DPAA2 §10.1.1, done by importing files through the
# Task SDK (DagBag itself needs POSIX-only fcntl, so it can't run on native Windows).
import importlib.util, os, tempfile, textwrap, warnings
os.environ["AIRFLOW_HOME"] = tempfile.mkdtemp()
warnings.filterwarnings("ignore")
from airflow.sdk import DAG

dags_dir = tempfile.mkdtemp()
open(os.path.join(dags_dir, "good.py"), "w").write(textwrap.dedent("""
    from airflow.sdk import DAG
    from airflow.providers.standard.operators.empty import EmptyOperator
    with DAG(dag_id="good", schedule=None) as dag:
        for i in range(3):
            EmptyOperator(task_id=f"step_{i}")
"""))
open(os.path.join(dags_dir, "dup_ids.py"), "w").write(textwrap.dedent("""
    from airflow.sdk import DAG
    from airflow.providers.standard.operators.empty import EmptyOperator
    with DAG(dag_id="dup", schedule=None) as dag:
        for i in range(3):
            EmptyOperator(task_id="step")           # bug: fixed task_id in a loop
"""))

def load_dags(path):
    found, errors = {}, {}
    for name in sorted(os.listdir(path)):
        spec = importlib.util.spec_from_file_location(name[:-3], os.path.join(path, name))
        mod = importlib.util.module_from_spec(spec)
        try:
            spec.loader.exec_module(mod)
        except Exception as e:
            errors[name] = type(e).__name__
            continue
        found.update({v.dag_id: v for v in vars(mod).values() if isinstance(v, DAG)})
    return found, errors

dags, errors = load_dags(dags_dir)
assert set(dags) == {"good"} and len(dags["good"].tasks) == 3
assert "dup_ids.py" in errors                                  # caught before deployment
```
