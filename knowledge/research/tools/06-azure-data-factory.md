---
topic: "Azure Data Factory (ADF)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. ADF is a managed Azure service, so nothing here was
  run against ADF. The ```python blocks are small models of rules the book
  states (pipeline outcome from leaf activities, '@' escaping), checked against
  the book's own worked examples. They illustrate the stated rule; they are
  not ADF. ADF JSON/YAML is shown in ```text blocks and is not executed.
sources:
  ADFX: "Richard Swinbank, Azure Data Factory by Example: Practical Implementation for Data Engineers (Apress, 2024). https://learning.oreilly.com/library/view/-/9798868802188/"
  ADFC: "Dmitry Foshin & Tonya Chernyshova, Azure Data Factory Cookbook, 2nd ed. (Packt, 2024). https://learning.oreilly.com/library/view/-/9781803246598/"
---

# Azure Data Factory

Azure Data Factory is a managed integration service: pipelines of activities, expressions and parameters, control flow, integration runtimes, triggers and CI/CD.

## 1. Building blocks

**Core resources** [ADFX ch3 Key Concepts; ch5 Key Concepts; ch8 Key Concepts]
- **Pipelines** contain **activities**.
- **Datasets** describe data, and they point at **linked services**, which hold connections.
- **Integration runtimes (IRs)** provide the compute.
- **Triggers** start pipeline runs.

**Copy activity**
- Moves data between stores. "Sink" is ADF's word for a destination.
- Values go source type → **interim ADF type** → sink type, which decouples the two type systems.
- **Collection reference** chooses which nested JSON array becomes rows.
- Power is allocated in **Data Integration Units (DIUs)**. Cost is DIUs × duration.
- The **degree of parallelism** can be set by hand, but the book advises against it.

**Data flows** [ADFX ch7 Key Concepts]
- ADF's visual transformations, **run on Spark**. Their expression language differs from pipeline expressions.
- **Debug clusters** have a default **1-hour TTL**.
- Transformations include source, filter, lookup, derived column (with locals), select, aggregate, exists and sink.

## 2. Expressions, variables, parameters

**Pipeline expressions** [ADFX ch4 Key Concepts]
- Evaluated at run time. Types: string, integer, float, boolean, array, dictionary.
- System variables, user variables (Set/Append variable), and string interpolation are available.
- **A literal string starting with `@` must be escaped as `@@`.**

**Copy-only additional columns.** `$$FILEPATH` and `$$COLUMN` add lineage columns in Copy, but **can't be used in pipeline expressions**.

**Lookup activity.** Returns rows for later activities to use.

**Breakpoints** run up to an activity in debug mode only. Execution can't be resumed from them.

**Parameters** [ADFX ch5 Key Concepts]

| Scope | Syntax | When the value is set |
|---|---|---|
| Pipeline | `pipeline().parameters.X` | At run time |
| Dataset | `dataset().X` | At run time |
| Linked service | `linkedService().X` | At run time |
| Global | `pipeline().globalParameters.X` | Development time (a constant) |

**Reuse.** A default value makes a parameter optional. Parameterized datasets and linked services can be reused across many sources.

**Child pipelines.** **Execute Pipeline** runs a child pipeline. The child can **return values**, set with Set variable and read from the activity's output.

**Secrets.** Keep them in **Azure Key Vault**. ADF reads them with its **managed identity**.

```python
# Model of the escaping rule stated in [ADFX ch4 Key Concepts]: a string value that
# starts with '@' is an expression; to mean a literal '@...', write '@@...'.
def classify(value: str):
    if value.startswith("@@"):
        return ("literal", value[1:])          # '@@' -> one literal '@'
    if value.startswith("@"):
        return ("expression", value[1:])
    return ("literal", value)

assert classify("@pipeline().parameters.Folder") == ("expression", "pipeline().parameters.Folder")
assert classify("@@handle") == ("literal", "@handle")
assert classify("plain text") == ("literal", "plain text")
```

## 3. Control flow and how a pipeline's outcome is decided

**Dependency conditions** [ADFX ch6 Key Concepts, §Understand Pipeline Outcome, §Ensure Parallelizability]
- Succeeded, Failed, Skipped, Completed.
- With several predecessors, **each** must meet one of its conditions.
- Several conditions on the **same** predecessor are OR'd.

**Pipeline outcome**
- Look at the **leaf** activities, those with no successors.
- A **skipped leaf is replaced by its predecessor**.
- If any leaf (after that replacement) failed, the **pipeline failed**.
- Consequence: a classic "on success → log OK / on failure → log error" pair still reports a *failed* pipeline when the main activity fails, because one logger is always skipped. Without the skipped branch, a handled failure can report *success*.

**Branching and looping**
- **If Condition**: true or false branch.
- **Switch**: up to 25 cases plus a default.
- **ForEach** runs iterations **in parallel by default**, but **sequentially in debug mode**, so race conditions can stay hidden during development.
- **Until** runs at least once and never in parallel.
- **Nesting:** loops can't contain loops, and conditionals can't contain conditionals. The workaround is Execute Pipeline.

**Parallel safety.** A ForEach only scales if iterations are isolated. The book's example: a pre-copy `TRUNCATE` on a shared staging table breaks parallel runs. Each run should clean up **only its own rows**.

**Errors**
- **Fail activity** raises an error on purpose.
- Copy **fault tolerance** sends bad rows to a log file without aborting the whole load.

```python
# Model of the outcome rule in [ADFX ch6 §Understand Pipeline Outcome], checked on the
# book's two examples (Figures 6-9 and 6-10).
def pipeline_outcome(edges, status):
    """edges: {activity: [successors]}; status: {activity: Succeeded|Failed|Skipped}"""
    preds = {a: [p for p, succ in edges.items() if a in succ] for a in status}
    leaves = [a for a in status if not edges.get(a)]
    effective = set()
    def resolve(a):
        if status[a] == "Skipped":
            for p in preds[a]:
                resolve(p)                     # skipped leaf -> its predecessor counts as leaf
        else:
            effective.add(a)
    for leaf in leaves:
        resolve(leaf)
    return "Failed" if any(status[a] == "Failed" for a in effective) else "Succeeded"

# Fig 6-9: A1 fails; A2 runs (on-failure path) and succeeds; A3 (on-success path) is skipped
assert pipeline_outcome({"A1": ["A2", "A3"]},
                        {"A1": "Failed", "A2": "Succeeded", "A3": "Skipped"}) == "Failed"
# Fig 6-10: same pipeline without the success-path activity
assert pipeline_outcome({"A1": ["A2"]}, {"A1": "Failed", "A2": "Succeeded"}) == "Succeeded"
```

## 4. Integration runtimes and networking

**Integration runtime types** [ADFX ch8 Key Concepts]
- **Azure IR**: serverless. Runs Copy and Data flow, and dispatches external activities.
  - **AutoResolveIntegrationRuntime** exists in every factory. Its region is chosen at run time, and its data-flow clusters have **TTL 0**.
  - **Custom Azure IRs** let you fix the region, managed VNet and data-flow cluster settings. VNet must be **decided when the IR is created**.
- **Managed private endpoints**: reach storage that has public access turned off.
- **Self-hosted IR**: installed on your own servers to reach private or on-prem sources. It belongs to **one** factory; other factories use it through **shared → linked** IRs.
- **Azure-SSIS IR**: runs SSIS packages on a managed VM cluster.
- **Airflow IR**: a managed Airflow environment inside ADF.

## 5. Triggers

**Trigger types** [ADFX ch11 Key Concepts, §Advanced Features, §Managing Triggers in Automated Deployments]
- **Schedule trigger**: wall-clock recurrence. **Reusable** by many pipelines.
- **Tumbling window trigger**
  - Fixed windows from a start date. It also runs **past windows**, giving backfills.
  - Pass `@triggerOutputs().windowStartTime` and `windowEndTime` into the pipeline for time-sliced loads.
  - Supports delay, retries, dependencies and concurrency.
  - **One pipeline only.**
  - Prevent overlapping runs with a **self-dependency and concurrency 1**.
- **Storage event trigger**: fires on blob created or deleted, via Event Grid.
- **Custom event trigger**: fires on an Event Grid custom topic.

**Triggers need publishing.** They **don't run in debug**. They must be **published**. Internally they're implemented with Logic Apps.

```text
-- Tumbling-window parameters passed to a pipeline [ADFX ch11 §Advanced Features]
"parameters": {
  "WindowStart": "@triggerOutputs().windowStartTime",
  "WindowEnd":   "@triggerOutputs().windowEndTime"
}
```

## 6. Git, publishing and CI/CD

**Git and publishing** [ADFX ch10 §Publish Factory Resources, §Understand Deployment Parameters, §Feature Branch Workflow, §Azure Data Factory Utilities; ADFC ch9]
- A Git-enabled factory saves each resource as a **JSON file** in a collaboration branch (usually `main`). Feature branches give isolation.
- **Publishing** produces an **ARM template**.
- **Deployment parameters**, chosen by the factory's **parameterization template**, carry environment-specific values such as Key Vault, storage and SQL endpoints into test and prod.

**Automated CI/CD**
1. A pull request is merged to `main`.
2. An Azure DevOps pipeline installs Node.js and the **`@microsoft/azure-data-factory-utilities`** npm package.
3. It **validates** the factory and **generates the ARM template** without opening ADF Studio.
4. It deploys to the target factory.

**Active triggers can break a deployment.** Stop them first and restart them afterwards: `Get-/Stop-/Start-AzDataFactoryV2Trigger` in an `AzurePowerShell@5` task. Trigger JSON lives in the repo's `trigger` folder.

**Cookbook ch9 setup.** Configure Azure DevOps Git, publish, merge features to master, and build an Azure Pipeline for continuous deployment. [ADFC ch9 §Setting up Azure DevOps … §Creating an Azure pipeline for CD]

## 7. Monitoring and operations

**Monitoring** [ADFX ch12 Key Concepts; ADFC ch10 §Monitoring pipeline runs…, §Rerunning activities, §Configuring alerts]
- Pipeline **annotations** and activity **user properties** show up in run logs, for filtering.
- **Diagnostic settings** send logs and metrics to a **Log Analytics workspace** (queried with **KQL**), to storage, or to Event Hubs.
- Alerts can be metric-based or log-based.

**Recovering.** Failed activities can be **rerun** from the failure point, and debug mode helps investigate.

## 8. Best practices (Cookbook ch12)

**Practices** [ADFC ch12 §Setting up roles and permissions…, §Setting up Meta ETL with ADF, §Leveraging ADF scalability…, §Change Data Capture, §Managing Data Factory costs with FinOps]
- **Least-privilege roles.**
- **Metadata-driven ("meta") ETL**: a control table lists sources and targets, and one parameterized pipeline loops over it.
- **Performance**: parallelize with ForEach, tune source and sink, and scale compute.
- The **CDC** resource continuously syncs only changed data.
- Use **FinOps** practices for cost.
