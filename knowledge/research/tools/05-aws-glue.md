---
topic: "AWS Glue"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the source below; every claim carries a
  [GLUE §section] tag. The Glue ETL runtime (awsglue, DynamicFrame, job
  bookmarks) only runs on AWS or in the official Glue Docker image, which we
  could not run here (no Docker). Glue snippets for that runtime are quoted
  from the book in non-executed ```text blocks. The ```python blocks exercise
  the Glue *control-plane API* (Data Catalog, partitions, jobs, crawlers,
  triggers) against moto, which checks request shapes and catalog-side
  partition filtering. moto does not run jobs: a "SUCCEEDED" job run there
  proves nothing about your script.
sources:
  GLUE: "Noritaka Sekiyama & Albert Quiroga, Serverless ETL and Analytics with AWS Glue, 2nd ed. (Packt, 2026). https://learning.oreilly.com/library/view/-/9781835464847/"
---

# AWS Glue

AWS Glue is serverless ETL on AWS: a Hive-compatible Data Catalog, crawlers, Spark jobs with bookmarks, partition pruning, tuning and cost control.

## 1. What Glue is made of

**Components** [GLUE ch2 §Features of AWS Glue, §AWS Glue Data Catalog, §AWS Glue crawlers, §AWS Glue Schema Registry, §AWS Glue ETL jobs, §Triggers, §Zero-ETL Integrations]
- **Data Catalog**: Hive-compatible metadata (databases, tables, partitions, connections). Spark on EMR and Hive can use it through AWS integrations. [GLUE ch7 §Apache Spark]
- **Crawlers**: infer schemas and partitions from S3, JDBC, DynamoDB and DocumentDB, and write them to the catalog.
- **ETL jobs**: Spark, Spark Streaming or Python shell, plus **interactive sessions** for development.
- **Triggers and workflows**: orchestration.
- **Schema Registry**: for streaming schemas.
- **Zero-ETL integrations**: managed replication that removes the need for hand-built ingestion pipelines.

## 2. GlueContext and DynamicFrame

**DynamicFrame** [GLUE ch2 §DynamicFrame, §GlueParquet]
- A distributed collection of **self-describing DynamicRecords**. Unlike a Spark DataFrame, it doesn't need a fixed schema up front.
- **Schema conflicts** (the same field as int in one file and string in another) become **choice types**. You resolve them later with the `ResolveChoice` transform. [GLUE ch3 §Schema flexibility]
- Spark's own schema inference instead makes a separate pass over the data first.

**`glueparquet`.** This writer computes the schema while writing, so no separate schema pass is needed.

**Converting.** Convert to and from Spark DataFrames (`toDF()` / `DynamicFrame.fromDF(df, glueContext, "ctx")`) to use the full Spark API. [GLUE ch3]

## 3. Incremental processing: job bookmarks, grouping, bounded execution

**Job bookmarks** [GLUE ch2 §Job bookmarks; ch3 §Job bookmarks]
- Remember what a job has processed, so the next run reads **only new data**.
- State is keyed by each source's **`transformation_ctx`**. Without it, that source isn't bookmarked.

**For S3**
- Tracks object **last-modified** timestamps.
- A **new version** of an already processed object counts as new.
- DynamicFrame writes support only **append** mode, so reprocessing a rewritten object can **duplicate** data. Your script must deduplicate (see the Python notes, [[07-system-design]] 7.1).

**For JDBC**
- Tracks the **`jobBookmarkKeys`** columns, combined into a composite key if there are several.
- The fallback is the table's primary key, but only if it increases or decreases **sequentially** with no gaps. User-specified keys may have gaps.

**Grouping (small files)** [GLUE ch3 §Grouping]
- `groupFiles`/`groupSize` packs many small files into one task. Glue turns it on **automatically above 50,000 input files**.
- Supported for CSV, JSON, XML, Ion and grokLog. **Not** for Parquet, ORC or Avro.

**Bounded execution** [GLUE ch3 §Workload partitioning with bounded execution]
- Caps the files or bytes one run processes, e.g. 1,000 of 4,000 files over four runs.
- Use it **with** bookmarks, or every run reprocesses the same slice.

```text
# From GLUE ch3 §Grouping, Glue runtime only (not executed here)
dy_frame = glueContext.create_dynamic_frame.from_options(
    connection_type="s3",
    connection_options={"paths": ["s3://s3path/"], "recurse": True,
                        "groupFiles": "inPartition", "groupSize": "1048576"},
    format="json")
```

## 4. Data layout and partition pruning

**Layout basics** [GLUE ch5 §Selecting the right file format, §Partitioning, §Partition pruning with AWS Glue, §Running queries faster with partition indexes, §What is compaction?]
- Use columnar formats (Parquet, ORC).
- Choose compression with splittability in mind.
- Partition by the columns you filter on, and **compact** small files.

**Two kinds of partition filtering for DynamicFrames**
1. **`push_down_predicate`** filters on the **job side**. The job first fetches *all* partitions from the catalog.
2. **`catalogPartitionPredicate`** filters on the **catalog side**. It requires **partition indexes**: the catalog returns only matching partitions, which cuts time and catalog requests on tables with many partitions.

**S3 storage helpers**
- `excludeStorageClasses` skips Glacier-class objects.
- `transition_s3_path`/`transition_table` and `purge_s3_path`/`purge_table` manage storage classes and deletion. [GLUE ch5 §Excluding S3 storage classes…]

```python
import boto3, warnings
warnings.filterwarnings("ignore")
from moto import mock_aws

with mock_aws():
    glue = boto3.client("glue", region_name="us-east-1")
    glue.create_database(DatabaseInput={"Name": "raw"})
    glue.create_table(DatabaseName="raw", TableInput={
        "Name": "orders",
        "PartitionKeys": [{"Name": "dt", "Type": "string"}],
        "StorageDescriptor": {"Columns": [{"Name": "id", "Type": "bigint"}],
                              "Location": "s3://lake/raw/orders/"}})
    days = ["2025-01-01", "2025-01-02", "2025-01-03"]
    glue.batch_create_partition(DatabaseName="raw", TableName="orders", PartitionInputList=[
        {"Values": [d], "StorageDescriptor": {"Location": f"s3://lake/raw/orders/dt={d}/"}} for d in days])

    # server-side filtering: the catalog returns only matching partitions (same Expression
    # syntax a job's catalogPartitionPredicate uses)
    got = glue.get_partitions(DatabaseName="raw", TableName="orders", Expression="dt >= '2025-01-02'")
    assert [p["Values"] for p in got["Partitions"]] == [["2025-01-02"], ["2025-01-03"]]
    assert len(glue.get_partitions(DatabaseName="raw", TableName="orders")["Partitions"]) == 3
```

## 5. Crawlers and metadata hygiene

**Crawler behaviour** [GLUE ch7 §Crawler behavior, §Catalog update behavior, §Incremental crawling, §S3 event-based crawling, §Avoiding accidental table metadata rewrites, §Versioning and rollback, §Partition management using indexes]
- Crawlers group files into tables by schema and file similarity.
- **Recrawl policy** `CRAWL_NEW_FOLDERS_ONLY` gives incremental crawls.
- **S3 event-based crawling** acts on S3 event notifications (delivered through SNS, SQS or Lambda) instead of listing everything.
- Compaction rewrites files with new modification times, so it can make "incremental" crawls revisit data.

**Protecting a curated schema**
- Set the schema-change policy to **log/ignore** instead of updating the table, or rely on catalog **table versions** to roll back.
- ETL jobs can update the catalog directly, for schema and new partitions, without a crawler.

```python
import boto3, warnings
warnings.filterwarnings("ignore")
from moto import mock_aws

with mock_aws():
    glue = boto3.client("glue", region_name="us-east-1")
    glue.create_database(DatabaseInput={"Name": "raw"})
    glue.create_crawler(
        Name="orders-crawler", Role="arn:aws:iam::123456789012:role/glue", DatabaseName="raw",
        Targets={"S3Targets": [{"Path": "s3://lake/raw/orders/"}]},
        RecrawlPolicy={"RecrawlBehavior": "CRAWL_NEW_FOLDERS_ONLY"},          # incremental crawl
        SchemaChangePolicy={"UpdateBehavior": "LOG", "DeleteBehavior": "LOG"})  # never rewrite schema
    glue.create_job(
        Name="orders_etl", Role="arn:aws:iam::123456789012:role/glue",
        Command={"Name": "glueetl", "ScriptLocation": "s3://code/orders_etl.py", "PythonVersion": "3"},
        DefaultArguments={"--job-bookmark-option": "job-bookmark-enable"},     # bookmarks on
        GlueVersion="5.0", WorkerType="G.1X", NumberOfWorkers=10,
        ExecutionClass="FLEX",            # spare capacity: cheaper, may start late / be interrupted
        Timeout=60)                       # minutes; default is 48 h (2880)
    glue.create_trigger(                 # run the job when the crawler succeeds
        Name="after-crawl", Type="CONDITIONAL", Actions=[{"JobName": "orders_etl"}],
        Predicate={"Logical": "AND", "Conditions": [
            {"LogicalOperator": "EQUALS", "CrawlerName": "orders-crawler", "CrawlState": "SUCCEEDED"}]})

    job = glue.get_job(JobName="orders_etl")["Job"]
    assert job["DefaultArguments"]["--job-bookmark-option"] == "job-bookmark-enable"
    assert (job["ExecutionClass"], job["Timeout"]) == ("FLEX", 60)
    assert glue.get_crawler(Name="orders-crawler")["Crawler"]["RecrawlPolicy"]["RecrawlBehavior"] == "CRAWL_NEW_FOLDERS_ONLY"
    assert glue.get_trigger(Name="after-crawl")["Trigger"]["Type"] == "CONDITIONAL"
```

## 6. Orchestration choices

**Glue workflows** chain crawlers, jobs and triggers inside Glue. [GLUE ch10 §Using AWS Glue workflows, §Using AWS Step Functions, §Selecting the right data processing services]

**Step Functions** orchestrate across AWS services.

**MWAA** (managed Airflow) is a third option; see [[01-airflow]].

**Pick compute by workload**
- Lambda: small, short tasks.
- Python shell: light single-node work.
- Glue Spark: serverless, distributed.
- EMR: control and long-running clusters.
- Athena: SQL.
- Batch/ECS: containers.

## 7. Tuning and troubleshooting

**Skew and stragglers** [GLUE ch12 §Optimizing ETL jobs with a straggler task, §Optimizing ETL jobs with too many tasks, §Driver OOM, §Executor OOM, §Amazon S3 503 Slow Down errors, §Limit data using predicate expressions with JDBC data stores]
- One task doing most of the work is slow, and can **OOM or run out of disk**.
- Find it with Glue **Observability metrics** and the **Spark UI**.

**Driver OOM causes**
- Huge numbers of input files: metadata is tracked on the driver. Grouping helps.
- Very many DynamicFrames or transformations.
- `collect`-style pulls to the driver.
- Too many tasks.

**S3 `503 Slow Down`.** S3 allows **3,500 PUT/COPY/POST/DELETE and 5,500 GET/HEAD requests per second per prefix**. Spread keys over more prefixes or make fewer, larger requests.

**JDBC sources.** Push filters into the source query rather than reading whole tables.

## 8. Cost

**Pricing** [GLUE ch18 §Introduction to AWS Glue pricing model, §Tuning compute resources, §Optimizing development and testing workflows]
- Crawlers, ETL jobs and interactive sessions bill **per second, by DPU-hour**.
- The Data Catalog bills for storage (per 100,000 objects above the free tier) and requests (per million calls).
- Book example: 10 DPU × 0.5 h × $0.44 = **$2.20**. Rates change; check the pricing page.

**Cost levers from the book**
- Use the **latest Glue version**, i.e. a newer Spark.
- Turn on **Auto Scaling**.
- Use **Flex** for non-urgent jobs. It runs on spare capacity, so start times vary and runs can be interrupted.
- Use **bookmarks** to avoid reprocessing.
- Replace the default **48-hour timeout** with about **2–3× your p95 runtime**. The book's example is a 15-minute job that sometimes takes 30, so set 45–60 minutes.
- Set **idle timeouts** on interactive sessions (`%idle_timeout`).
- Use **G.025X** workers for low-volume streaming.
- Tag resources for cost allocation.

```python
# Book's worked example [GLUE ch18 §Introduction to AWS Glue pricing model], rate is illustrative
dpus, hours, rate = 10, 0.5, 0.44
assert round(dpus * hours * rate, 2) == 2.20

def timeout_minutes(p95_minutes, factor=3):           # book: 2-3x the p95 runtime
    return int(p95_minutes * factor)
assert 45 <= timeout_minutes(15) <= 60 and timeout_minutes(30, factor=2) == 60
assert timeout_minutes(15) < 48 * 60                  # far below the 48 h default
```

## 9. Development lifecycle (DataOps)

**The pipeline approach** [GLUE ch16 §Introduction to DataOps…, §Defining the data contract, §Implementing infrastructure and logic as code, §Developing locally with Docker, §Validating with unit and snapshot tests, §Deploying with CI/CD automation, §Building a multi-account pipeline]
- Treat jobs as code: a **data contract**, infrastructure as code (the book uses AWS CDK), and **separate dev/prod accounts** with cross-account trust.

**Local development**
- Use the official image `public.ecr.aws/glue/aws-glue-libs:5`, mounting the workspace.
- Run `pytest` inside it: **unit tests** for the Spark logic and **snapshot tests** for the synthesized infrastructure.
- Refresh snapshots with `pytest --snapshot-update` only when the diff shows just the intended change.

**Promotion.** Changes reach production through **CodePipeline**.

**"Silent failures."** A job that succeeds but writes wrong data is the risk the testing layers target. Data quality checks fit here; see [[07-system-design]] 7.6.
