---
topic: "dbt (data build tool)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Code blocks build REAL dbt projects with dbt-core
  1.12.8 + dbt-duckdb 1.12.0 (`# research-venv: dbt`, see
  requirements-dbt.txt): seeds, views/tables, an incremental model, generic
  tests, a unit test, a timestamp snapshot, a contract and test-failure
  skipping all run for real. dbt platform (Cloud) features, Mesh cross-project
  refs and the Semantic Layer are cited, not run.
sources:
  AESD: "Rui Machado & Helder Russa, Analytics Engineering with SQL and dbt (O'Reilly, 2023). https://learning.oreilly.com/library/view/-/9781098142377/"
  UDBT: "Dustin Dorsey & Cameron Cyr, Unlocking dbt: Design and Deploy Transformations in Your Cloud Data Warehouse (Apress, 2025). https://learning.oreilly.com/library/view/-/9798868818448/"
correction_note: >
  AESD ch4 §dbt build describes `dbt build` as a compile step. That does not
  match what we observed: `dbt build` ran seeds, models, snapshots, data tests
  and unit tests in DAG order, and skipped models downstream of a failed test
  (block 2). We document the observed behaviour.
---

# dbt

dbt turns SELECT statements into a tested, ordered graph of warehouse models: materializations, tests, snapshots, contracts and CI.

## 1. What dbt does

**dbt's role** [AESD ch4 §dbt Design Philosophy, §Structure of a dbt Project, §dbt Commands and Selection Syntax]
- dbt is the **T in ELT**. You write `SELECT` statements as **models**, and dbt builds the dependency graph from `ref()` and `source()`, then creates views and tables in the warehouse.

**Project files**
- `dbt_project.yml` and `profiles.yml` (connection settings).
- `models/`, `seeds/` (CSV reference data), `snapshots/`, `tests/`, `macros/`, `analyses/`.
- YAML files hold descriptions, tests and configs.

**Commands**
- `dbt run`, `dbt test`, `dbt seed`, `dbt snapshot`, `dbt docs`, `dbt build`.
- Node selection: by name, `tag:`, `+` for dependencies, wildcards, and several selectors combined. [UDBT ch5 §Node Selection]

**Selection, checked with `dbt ls`** [UDBT ch5 §Node Selection; observed in the block below]
- A leading `+` adds a model's ancestors, e.g. `+fct_orders` selects raw_orders, stg_orders and fct_orders.
- A trailing `+` adds its descendants, e.g. `stg_orders+` selects stg_orders, fct_orders and customer_revenue.
- `tag:finance` picks models by tag, `*_orders` is a wildcard, and selectors separated by spaces are combined.

```python
# research-venv: dbt
import os, tempfile, textwrap
from pathlib import Path
from dbt.cli.main import dbtRunner

proj = Path(tempfile.mkdtemp())
def write(rel, text):
    p = proj / rel; p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(textwrap.dedent(text).lstrip(), encoding="utf-8")
db = (proj / "wh.duckdb").as_posix()
write("dbt_project.yml", "name: shop\nversion: '1.0'\nprofile: shop\n")
write("profiles.yml", f"shop:\n  target: dev\n  outputs:\n    dev: {{type: duckdb, path: '{db}', threads: 1}}\n")
write("seeds/raw_orders.csv", "order_id,status\n1,placed\n")
write("models/stg_orders.sql", "select * from {{ ref('raw_orders') }}\n")
write("models/fct_orders.sql", "{{ config(tags=['finance']) }}\nselect * from {{ ref('stg_orders') }}\n")
write("models/customer_revenue.sql", "select * from {{ ref('stg_orders') }}\n")
os.chdir(proj)
def ls(sel):
    res = dbtRunner().invoke(["ls", "--profiles-dir", str(proj), "--quiet", "--resource-type", "model",
                              "--resource-type", "seed", "--output", "name", "--select", *sel.split()])
    return sorted(res.result)

assert ls("stg_orders") == ["stg_orders"]                                  # by name
assert ls("+fct_orders") == ["fct_orders", "raw_orders", "stg_orders"]     # leading + adds ancestors
assert ls("stg_orders+") == ["customer_revenue", "fct_orders", "stg_orders"]  # trailing + adds descendants
assert ls("tag:finance") == ["fct_orders"]                                 # by tag
assert ls("*_orders") == ["fct_orders", "raw_orders", "stg_orders"]        # wildcard
assert ls("fct_orders customer_revenue") == ["customer_revenue", "fct_orders"]  # space = union
```

## 2. Materializations

**Types** [UDBT ch5 §View (Plus, Model Basics), §Incremental, §Limiting Data Retrieval, §Incremental Strategies, §Ephemeral, §Materialized Views, §Python Models; AESD ch5 §Model Materializations, §Incremental Models]
- **view** and **table**.
- **ephemeral**: not built at all. Its SQL is **injected as a CTE** into models that reference it.
- **materialized view**.
- **incremental**: on later runs only new or changed rows are processed. `is_incremental()` and `{{ this }}` let you **limit data retrieval**. Without that filter, an incremental model can be *slower* than a full rebuild, because of the extra scans of source and target.

**Incremental strategies** (adapter support varies)

| Strategy | Complexity | Behaviour |
|---|---|---|
| `merge` | Low | Insert and update, unique key. The default on Snowflake. |
| `append` | Low | Insert only. Uniqueness doesn't matter. |
| `delete+insert` | Medium | Insert and update, unique key. |
| `insert_overwrite` | High | Replaces whole **partitions**. |

**Python models.** Supported on some warehouses.

## 3. Tests

**Data tests** [UDBT ch9 §Singular Tests, §Generic Tests, §Out-of-the-Box Tests, §Configuring Test Severity, §Unit Tests, §The AAA (Arrange, Act, Assert) Pattern in dbt Unit Tests; AESD ch4 §Tests]
- **Singular tests** are SQL files that return failing rows.
- **Generic tests** are reusable: built-in `unique`, `not_null`, `accepted_values` and `relationships`, plus packages such as dbt-utils and dbt-expectations.
- A test **fails if it returns any rows**. Tune with `severity` (`error` by default, or `warn`), `error_if` and `warn_if` (thresholds that default to "!= 0").

**Unit tests**
- They check **model logic on mocked inputs**: `given` rows (Arrange), run the model (Act), compare to `expect` rows (Assert).
- They test SQL logic, not the data.

**Source freshness.** `dbt source freshness` checks how recent source data is. [AESD ch4 §Source freshness]

## 4. Snapshots (SCD Type 2)

**How snapshots work** [UDBT ch6 §Snapshot Meta Fields, §Timestamp Strategy, §Check Strategy, §Hard Deletes, §Query for the Active Record; AESD ch5 §Snapshots]
- Snapshots keep row history: Type-2 slowly changing dimensions.
- dbt adds **`dbt_scd_id`, `dbt_updated_at`, `dbt_valid_from` and `dbt_valid_to`**. The current version has `dbt_valid_to` **null**.

**Change detection**
- **timestamp** strategy: uses an `updated_at` column.
- **check** strategy: compares listed columns, all columns, or a hash column.

**Hard deletes.** `hard_deletes` is one of:
- `ignore`
- `invalidate`: close out the row.
- `new_record`: add a row flagged deleted.

Soft deletes must be handled in a downstream model.

**Not idempotent.** Snapshots record whatever state they saw when they ran. [AESD ch5 §Model Materializations]

```python
# research-venv: dbt
import os, tempfile, textwrap
from pathlib import Path
import duckdb
from dbt.cli.main import dbtRunner

proj = Path(tempfile.mkdtemp())
def write(rel, text):
    p = proj / rel; p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(textwrap.dedent(text).lstrip(), encoding="utf-8")
db = (proj / "warehouse.duckdb").as_posix()

write("dbt_project.yml", """
    name: shop
    version: "1.0"
    profile: shop
    models:
      shop:
        staging: {+materialized: view}
        marts: {+materialized: table}
    snapshots:
      shop:
        +target_schema: snapshots
""")
write("profiles.yml", f"""
    shop:
      target: dev
      outputs:
        dev: {{type: duckdb, path: "{db}", threads: 1}}
""")
write("seeds/raw_orders.csv", "order_id,customer_id,status,amount,updated_at\n"
      "1,10,placed,20,2025-01-01\n2,11,shipped,35,2025-01-01\n3,10,returned,5,2025-01-02\n")
write("models/staging/stg_orders.sql", """
    select order_id, customer_id, status, amount, cast(updated_at as timestamp) as updated_at
    from {{ ref('raw_orders') }}
""")
write("models/marts/fct_orders.sql", """
    {{ config(materialized='incremental', unique_key='order_id', incremental_strategy='delete+insert') }}
    select * from {{ ref('stg_orders') }}
    {% if is_incremental() %}
    where updated_at > (select max(updated_at) from {{ this }})   -- limit data retrieval
    {% endif %}
""")
write("models/marts/customer_revenue.sql", """
    select customer_id, sum(case when status <> 'returned' then amount else 0 end) as revenue
    from {{ ref('stg_orders') }} group by 1
""")
write("models/schema.yml", """
    version: 2
    models:
      - name: stg_orders
        columns:
          - name: order_id
            data_tests: [unique, not_null]
          - name: status
            data_tests:
              - accepted_values:
                  arguments:
                    values: [placed, shipped, returned]
    unit_tests:
      - name: returned_orders_excluded
        model: customer_revenue
        given:
          - input: ref('stg_orders')
            rows:
              - {order_id: 1, customer_id: 7, status: placed, amount: 10}
              - {order_id: 2, customer_id: 7, status: returned, amount: 99}
        expect:
          rows:
            - {customer_id: 7, revenue: 10}
""")
write("snapshots/orders_snapshot.yml", """
    snapshots:
      - name: orders_snapshot
        relation: ref('stg_orders')
        config: {unique_key: order_id, strategy: timestamp, updated_at: updated_at}
""")
os.chdir(proj)
dbt = dbtRunner()
build = lambda *extra: dbt.invoke(["build", "--profiles-dir", str(proj), "--quiet", *extra])

assert build().success                         # seeds, models, tests, unit test, snapshot
with duckdb.connect(db) as con:
    assert con.execute("select * from customer_revenue order by 1").fetchall() == [(10, 20), (11, 35)]
    cols = [r[0] for r in con.execute("describe snapshots.orders_snapshot").fetchall()]
    assert {"dbt_scd_id", "dbt_updated_at", "dbt_valid_from", "dbt_valid_to"} <= set(cols)

# source changes: order 2 shipped -> returned, order 4 is new
write("seeds/raw_orders.csv", "order_id,customer_id,status,amount,updated_at\n"
      "1,10,placed,20,2025-01-01\n2,11,returned,35,2025-01-03\n3,10,returned,5,2025-01-02\n4,12,placed,8,2025-01-03\n")
assert build().success
with duckdb.connect(db) as con:
    assert con.execute("select order_id, status from fct_orders order by 1").fetchall() == \
        [(1, "placed"), (2, "returned"), (3, "returned"), (4, "placed")]          # incremental upsert
    history = con.execute("select order_id, status, dbt_valid_to is null from snapshots.orders_snapshot "
                          "where order_id = 2 order by dbt_valid_from").fetchall()
    assert history == [(2, "shipped", False), (2, "returned", True)]             # SCD2: old row closed
```

## 5. Contracts, failures and what `build` skips

**Model contracts** [UDBT ch12 §Contracts, §Groups and Access Modifiers, §Model Versions]
- A contract declares column names, **data types**, nullability and constraints.
- With `contract: {enforced: true}`, dbt **errors if the model's output doesn't match**.
- Contracts are the safe interface between teams in **dbt Mesh**.

**Groups and access**
- Groups plus `access` (private, protected, public) control **who may `ref` a model**.
- This works at the **metadata layer**. It doesn't grant access to the data.

**Model versions** let you change a public model without breaking its consumers.

```python
# research-venv: dbt
import os, tempfile, textwrap
from pathlib import Path
from dbt.cli.main import dbtRunner

proj = Path(tempfile.mkdtemp())
def write(rel, text):
    p = proj / rel; p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(textwrap.dedent(text).lstrip(), encoding="utf-8")
db = (proj / "wh.duckdb").as_posix()
write("dbt_project.yml", "name: shop\nversion: '1.0'\nprofile: shop\n")
write("profiles.yml", f"shop:\n  target: dev\n  outputs:\n    dev: {{type: duckdb, path: '{db}', threads: 1}}\n")
write("seeds/raw.csv", "id,amount\n1,10\n1,20\n")                       # duplicate id!
write("models/stg.sql", "select id, amount from {{ ref('raw') }}\n")
write("models/mart.sql", "select id, sum(amount) as amount from {{ ref('stg') }} group by 1\n")
write("models/contracted.sql", "select cast(id as varchar) as id from {{ ref('raw') }}\n")
write("models/schema.yml", """
    version: 2
    models:
      - name: stg
        columns:
          - name: id
            data_tests: [unique]
      - name: contracted
        config:
          contract: {enforced: true}
        columns:
          - name: id
            data_type: integer
""")
os.chdir(proj)
res = dbtRunner().invoke(["build", "--profiles-dir", str(proj), "--quiet"])
status = {r.node.name: str(r.status) for r in res.result}
assert not res.success
assert status["unique_stg_id"] == "fail"        # data test caught the duplicate
assert status["mart"] == "skipped"              # build does not build on top of failed tests
assert status["contracted"] == "error"          # varchar output vs declared integer contract
```

## 6. Jinja, macros, packages

**Jinja and macros** [UDBT ch7 §Jinja Basics, §Building Macros, §dbt-Specific Jinja Functions, §Useful dbt Packages; AESD ch5 §Dynamic SQL with Jinja, §Using SQL Macros, §dbt Packages]
- Expressions `{{ }}`, statements `{% %}`, loops and filters. **Macros** are reusable SQL functions.

**dbt-specific functions**
- `target` (the environment), `this` (the current relation), `log`, `adapter`, `var`, `env_var`.

**Packages** go in `packages.yml` and install with `dbt deps`:
- `dbt_utils`, `codegen`
- `dbt_project_evaluator` (best-practice linting)
- `dbt_artifacts`, `dbt_expectations`

## 7. Running dbt in production

**Environments and jobs** [UDBT ch11 §Understanding Environments, §Production Jobs, §Running a CI Job Using State Comparison, §Linting, §Continuous Deployment, §Monitoring and Alerting]
- Use separate **targets and schemas** for dev, CI and prod, tied to the Git workflow.
- Run production jobs on a schedule, through the dbt platform or an orchestrator for open-source dbt (see [[01-airflow]]).

**Slim CI**
- The **`state`** selector compares this run's **`manifest.json`** with production's, so CI builds only what changed instead of the whole project.
- Add **linting**, e.g. SQLFluff.

**Deployment.** Deploy continuously, publish docs, and monitor and alert on failed runs and tests.

## 8. dbt Mesh and the Semantic Layer

**dbt Mesh** [UDBT ch12 §What Is Data Mesh?, §Cross-Project References, §Reasons for Not Using dbt Mesh, §Guidance for Implementation; UDBT ch13; AESD ch5 §dbt Semantic Layer]
- Split large projects **along domain lines**. Expose **public, contracted** models, declare upstream projects in `dependencies.yml`, and `ref` across projects.
- **Adopt it gradually.** It adds overhead for small teams.

**Semantic Layer.** Define metrics once, in dbt, and reuse them across BI tools.
