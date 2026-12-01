/**
 * Case studies for the hands-on lab. Each one is a realistic problem built on the examples the
 * course itself uses (Amazon orders and clickstream, payment fraud velocity, the notes' own skew
 * and driver-OOM demos) or on the column layout of a public dataset (NYC TLC taxi trips).
 * Rows are synthetic and no claims are made about any company's internal systems.
 *
 * Learners put their answer in a DataFrame named `result`. Checks compare it with the reference
 * solution and read performance facts from the digital twin.
 */
import type { RunResult } from './runner'
import { runScript } from './runner'
import { DEFAULT_CLUSTER, fmtMB, type ClusterConfig } from './twin'

export interface Check {
  label: string
  lesson?: number
  run: (mine: RunResult, ref: RunResult) => true | string
}
export interface CaseStudy {
  id: string
  title: string
  inspiredBy: string
  context: string
  tasks: string[]
  datasets: string[]
  lessons: number[]
  hints: { text: string; lesson: number }[]
  cluster?: Partial<ClusterConfig>
  starter: string
  solution: string
  checks: Check[]
  orderMatters?: boolean
}

/* ---------- reusable checks ---------- */
const table = (r: RunResult) => {
  const df = r.frames.result
  if (!df) return null
  const res = df.plan.run()
  return { cols: res.fields.map((f) => f.name.toLowerCase()), rows: res.rows.map((row) => res.fields.map((f) => row[f.key])) }
}
const same = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-4) : String(a) === String(b))

export const resultMatches = (orderMatters = false): Check => ({
  label: 'result has the right columns and rows',
  run: (mine, ref) => {
    if (mine.error) return `The script stopped with ${mine.error.kind} on line ${mine.error.line}.`
    const m = table(mine)
    const r = table(ref)!
    if (!m) return 'Create a DataFrame named result that holds your answer.'
    const missing = r.cols.filter((c) => !m.cols.includes(c))
    if (missing.length) return `result is missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. It has: ${m.cols.join(', ')}.`
    const idx = r.cols.map((c) => m.cols.indexOf(c))
    const proj = m.rows.map((row) => idx.map((i) => row[i]))
    if (proj.length !== r.rows.length) return `result has ${proj.length} rows; the expected answer has ${r.rows.length}.`
    const key = (row: unknown[]) => row.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : String(v))).join('|')
    if (orderMatters) {
      for (let i = 0; i < r.rows.length; i++) if (!r.rows[i].every((v, j) => same(proj[i][j], v))) return `Row ${i + 1} differs: expected (${r.rows[i].join(', ')}), got (${proj[i].join(', ')}). Check the filter, the aggregation and the sort order.`
      return true
    }
    const a = proj.map(key).sort()
    const b = r.rows.map(key).sort()
    const bad = b.findIndex((x, i) => x !== a[i])
    return bad < 0 ? true : `The rows don't match the expected answer (first difference: expected ${b[bad].replace(/\|/g, ', ')}). Check the filter and the aggregation.`
  },
})
const noError: Check = { label: 'script runs without errors', run: (m) => (m.error ? `${m.error.kind} on line ${m.error.line}: ${m.error.message}` : true) }
const joinIs = (strategy: string, lesson = 15): Check => ({
  label: `join runs as ${strategy}`,
  lesson,
  run: (m) => (m.report.joins.some((j) => j.strategy === strategy) ? true : `The twin planned ${m.report.joins.map((j) => j.strategy).join(', ') || 'no join'}. ${m.report.joins[0]?.reason ?? ''}`),
})
const noWarning = (lesson: number, what: string, match?: RegExp): Check => ({
  label: `no ${what}`,
  lesson,
  run: (m) => {
    const w = m.report.warnings.find((x) => x.lesson === lesson && (!match || match.test(x.text)))
    return w ? w.text : true
  },
})
const noSpill: Check = { label: 'no disk spill', lesson: 25, run: (m) => (m.report.totals.spillMB > 1 ? `Spilled ${fmtMB(m.report.totals.spillMB)} to disk.` : true) }
const fasterThan = (factor: number): Check => ({
  label: `finishes within ${factor}x of the reference time`,
  run: (m, r) => (m.report.totals.time <= r.report.totals.time * factor + 0.5 ? true : `Simulated time ${m.report.totals.time.toFixed(1)} s; aim for about ${(r.report.totals.time * factor).toFixed(1)} s or less.`),
})

/* ---------- the case studies ---------- */
export const CASES: CaseStudy[] = [
  {
    id: 'top-states',
    title: 'Which states bring in the most delivered revenue?',
    inspiredBy: 'Amazon orders example (lesson 1) and the RDD demo goal (lesson 7)',
    context: 'An e-commerce team wants a daily leaderboard of states by revenue from delivered orders. The orders file is about 1 GB. They only care about DELIVERED orders, and revenue is unit_price × quantity.',
    tasks: ['Read /data/orders_1gb.csv with a header.', 'Keep only DELIVERED orders.', 'Compute total revenue per state as total_sales.', 'Sort from highest to lowest and keep the top 5.', 'Store the answer in result with columns state, total_sales and call result.show().'],
    datasets: ['orders'],
    lessons: [7, 8, 9],
    hints: [
      { text: 'filter() is narrow; groupBy() is wide and adds a stage.', lesson: 8 },
      { text: 'withColumn("sales", col("unit_price") * col("quantity")) before you aggregate.', lesson: 9 },
      { text: 'orderBy(col("total_sales").desc()) then limit(5).', lesson: 9 },
    ],
    starter: `from pyspark.sql.functions import *

orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)

# TODO: keep DELIVERED orders, compute unit_price * quantity,
#       total it per state as total_sales, sort descending, take 5
result = orders

result.show()
`,
    solution: `from pyspark.sql.functions import *
orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
result = (orders.filter(col("order_status") == "DELIVERED")
          .withColumn("sales", col("unit_price") * col("quantity"))
          .groupBy("state").agg(sum("sales").alias("total_sales"))
          .orderBy(col("total_sales").desc())
          .limit(5))
result.show()
`,
    orderMatters: true,
    checks: [noError, resultMatches(true)],
  },
  {
    id: 'margin-broadcast',
    title: 'Gross margin by category without shuffling 1 GB',
    inspiredBy: 'orders ⋈ products demo (lesson 15)',
    context: 'Finance wants gross margin per product category for delivered orders: (unit_price - cost_price) × quantity. Orders is ~1 GB; products is ~12 MB, just above Spark\'s automatic broadcast limit, so a plain join shuffles both tables.',
    tasks: ['Join DELIVERED orders with /data/products_12mb.csv on product_id.', 'Compute margin per category as total_margin, rounded to 2 decimals.', 'Make the join a broadcast hash join so the 1 GB side is not shuffled.', 'Store the answer in result (category, total_margin).'],
    datasets: ['orders', 'products'],
    lessons: [15, 9],
    hints: [
      { text: 'broadcast(df_products) sends the small table to every executor: no shuffle of orders.', lesson: 15 },
      { text: 'round(sum(...), 2).alias("total_margin")', lesson: 9 },
    ],
    starter: `from pyspark.sql.functions import *

orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)

joined = orders.filter(col("order_status") == "DELIVERED").join(products, "product_id", "inner")

# TODO: margin = (unit_price - cost_price) * quantity, summed per category
result = joined

result.show()
`,
    solution: `from pyspark.sql.functions import *
orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)
joined = orders.filter(col("order_status") == "DELIVERED").join(broadcast(products), "product_id", "inner")
result = joined.groupBy("category").agg(round(sum((col("unit_price") - col("cost_price")) * col("quantity")), 2).alias("total_margin"))
result.show()
`,
    checks: [noError, resultMatches(), joinIs('BroadcastHashJoin')],
  },
  {
    id: 'skew-fix',
    title: 'One hot product is stalling the nightly join',
    inspiredBy: 'the skew demo in lesson 18',
    context: 'A promotion pushed most orders onto product_id 1 (the notes simulate it with when(col("product_id") <= 90, 1)). The products dimension in production is too big to broadcast, so broadcasting is disabled. One join task now runs far longer than the rest.',
    tasks: ['Run the starter and look at the stage timeline: one task is much longer.', 'Fix the skew without broadcasting (keep autoBroadcastJoinThreshold = -1).', 'Keep the answer: number of joined rows per category in result (category, orders).'],
    datasets: ['orders', 'products'],
    lessons: [18, 15],
    hints: [
      { text: 'AQE can split skewed partitions at runtime: spark.conf.set("spark.sql.adaptive.enabled", True).', lesson: 18 },
      { text: 'Salting spreads a hot key over several partitions; AQE does it for you.', lesson: 18 },
    ],
    cluster: { executors: 4, executorCores: 4 },
    starter: `from pyspark.sql.functions import *

spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)   # products is too big to broadcast in prod

df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)
df_skewed = df_orders.withColumn("product_id", when(col("product_id") <= 90, 1).otherwise(col("product_id")))

result = df_skewed.join(df_products, "product_id", "inner").groupBy("category").agg(count("*").alias("orders"))
result.show()
`,
    solution: `from pyspark.sql.functions import *
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)
spark.conf.set("spark.sql.adaptive.enabled", True)
df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)
df_skewed = df_orders.withColumn("product_id", when(col("product_id") <= 90, 1).otherwise(col("product_id")))
result = df_skewed.join(df_products, "product_id", "inner").groupBy("category").agg(count("*").alias("orders"))
result.show()
`,
    checks: [noError, resultMatches(), { label: 'broadcast stays disabled', lesson: 15, run: (m) => (m.report.joins.every((j) => j.strategy !== 'BroadcastHashJoin') ? true : 'The brief says products cannot be broadcast; keep the threshold at -1.') }, noWarning(18, 'skewed stage', /skewed/)],
  },
  {
    id: 'nyc-taxi',
    title: 'NYC taxi: rush-hour hotspots and a tidy daily lake',
    inspiredBy: 'the column layout of the public NYC TLC trip record data',
    context: 'A city mobility team receives taxi trips as hundreds of small daily files (~2.4 GB). They want the busiest evening pickup zones and a cleaned copy of the data laid out by day so dashboards only read the days they need.',
    tasks: [
      'From /data/nyc_taxi_trips keep trips with pickup_hour between 17 and 20 and fare_amount > 0.',
      'Per pickup_zone compute trips (count) and avg_tip_pct = average of tip_amount / fare_amount × 100, rounded to 2.',
      'Keep the 5 zones with the most trips, highest first, in result (pickup_zone, trips, avg_tip_pct).',
      'Also write all trips to /lake/trips partitioned by pickup_date, producing at most 100 files.',
    ],
    datasets: ['trips'],
    lessons: [12, 13, 22, 9],
    hints: [
      { text: 'partitionBy("pickup_date") creates one folder per day; filters on the day then skip the other folders.', lesson: 12 },
      { text: 'Each task writes one file per folder. repartition("pickup_date") or coalesce() before writing avoids a flood of small files.', lesson: 12 },
      { text: 'between(17, 20) works on columns.', lesson: 9 },
    ],
    starter: `from pyspark.sql.functions import *

trips = spark.read.parquet("/data/nyc_taxi_trips")

# TODO 1: evening hotspots -> result (pickup_zone, trips, avg_tip_pct)
result = trips
result.show()

# TODO 2: write a day-partitioned copy with at most 100 files
trips.write.mode("overwrite").parquet("/lake/trips")
`,
    solution: `from pyspark.sql.functions import *
trips = spark.read.parquet("/data/nyc_taxi_trips")
evening = trips.filter(col("pickup_hour").between(17, 20) & (col("fare_amount") > 0))
result = (evening.groupBy("pickup_zone")
          .agg(count("*").alias("trips"), round(avg(col("tip_amount") / col("fare_amount") * 100), 2).alias("avg_tip_pct"))
          .orderBy(col("trips").desc(), col("pickup_zone"))
          .limit(5))
result.show()
trips.repartition("pickup_date").write.mode("overwrite").partitionBy("pickup_date").parquet("/lake/trips")
`,
    orderMatters: true,
    checks: [
      noError,
      resultMatches(true),
      { label: 'lake written to /lake/trips partitioned by pickup_date', lesson: 12, run: (m) => { const w = m.report.writes.find((x) => x.path === '/lake/trips'); return !w ? 'Nothing was written to /lake/trips.' : w.partitionBy.includes('pickup_date') ? true : 'Use .partitionBy("pickup_date") when writing.' } },
      { label: 'at most 100 output files', lesson: 12, run: (m) => { const w = m.report.writes.find((x) => x.path === '/lake/trips'); return !w ? 'Nothing was written to /lake/trips.' : w.files <= 100 ? true : `The write creates about ${w.files} files.` } },
    ],
  },
  {
    id: 'fraud-velocity',
    title: 'Flag cards with a burst of payments',
    inspiredBy: 'the payment fraud detection example of Velocity (lesson 1)',
    context: 'Risk analysts want a list of cards that made 5 or more payments within the same hour today, with how much they spent. These alerts feed a manual review queue.',
    tasks: ['From /data/card_transactions count payments per card_id and txn_hour as txn_count, and total amount as total_amount (rounded to 2).', 'Keep groups with txn_count >= 5.', 'Store in result (card_id, txn_hour, txn_count, total_amount), highest txn_count first.', 'Do not collect() the whole table to the driver.'],
    datasets: ['transactions'],
    lessons: [9, 25],
    hints: [
      { text: 'groupBy("card_id", "txn_hour").agg(...) then filter on the aggregate, like SQL HAVING.', lesson: 9 },
      { text: 'Most driver crashes come from pulling too much data to the driver.', lesson: 25 },
    ],
    starter: `from pyspark.sql.functions import *

txns = spark.read.parquet("/data/card_transactions")

# TODO: payments per card per hour, keep bursts of 5 or more
result = txns

result.show()
`,
    solution: `from pyspark.sql.functions import *
txns = spark.read.parquet("/data/card_transactions")
result = (txns.groupBy("card_id", "txn_hour")
          .agg(count("*").alias("txn_count"), round(sum("amount"), 2).alias("total_amount"))
          .filter(col("txn_count") >= 5)
          .orderBy(col("txn_count").desc(), col("card_id")))
result.show()
`,
    checks: [noError, resultMatches(), { label: 'nothing collected to the driver', lesson: 25, run: (m) => (m.session.actions.some((a) => a.kind === 'collect') ? 'collect() pulls rows into the driver; use show() for a look.' : true) }],
  },
  {
    id: 'clickstream-dedupe',
    title: 'Clean the clickstream before counting',
    inspiredBy: 'the website clickstream JSON example (lesson 1)',
    context: 'Client retries sometimes send the same event twice, inflating page-view numbers. The analytics team needs deduplicated events per page for the funnel dashboard.',
    tasks: ['Read /data/clickstream (JSON).', 'Remove duplicate events (same event_id).', 'Count events per page as events and distinct users as users.', 'Store in result (page, events, users).'],
    datasets: ['clickstream'],
    lessons: [9, 21],
    hints: [
      { text: 'dropDuplicates(["event_id"]) removes rows with the same event_id.', lesson: 9 },
      { text: 'countDistinct("user_id") counts each user once.', lesson: 9 },
    ],
    starter: `from pyspark.sql.functions import *

events = spark.read.json("/data/clickstream")

# TODO: dedupe on event_id, then events and distinct users per page
result = events

result.show()
`,
    solution: `from pyspark.sql.functions import *
events = spark.read.json("/data/clickstream")
result = events.dropDuplicates(["event_id"]).groupBy("page").agg(count("*").alias("events"), countDistinct("user_id").alias("users"))
result.show()
`,
    checks: [noError, resultMatches()],
  },
  {
    id: 'top-earners',
    title: 'Top two salaries in every department',
    inspiredBy: 'employee_df and dept_df from lesson 9',
    context: 'HR wants the two highest salary levels in each department, keeping ties (two people on the same salary share a rank), with the department name.',
    tasks: ['Rank employees by salary within dept_id, highest first, without gaps for ties.', 'Keep ranks 1 and 2.', 'Bring in dept_name (keep employees whose department is missing).', 'Store in result (emp_name, dept_id, dept_name, salary, rnk).'],
    datasets: ['employee', 'dept'],
    lessons: [9],
    hints: [
      { text: 'dense_rank has no gaps; rank leaves gaps after ties.', lesson: 9 },
      { text: 'Window.partitionBy("dept_id").orderBy(col("salary").desc())', lesson: 9 },
      { text: 'A left join keeps employees whose dept_id is not in dept.', lesson: 9 },
    ],
    starter: `from pyspark.sql.functions import *
from pyspark.sql.window import Window

employee_df = spark.table("employee")
dept_df = spark.table("dept")

# TODO: dense_rank salaries per department, keep the top 2, add dept_name
result = employee_df

result.show()
`,
    solution: `from pyspark.sql.functions import *
from pyspark.sql.window import Window
employee_df = spark.table("employee")
dept_df = spark.table("dept")
w = Window.partitionBy("dept_id").orderBy(col("salary").desc())
ranked = employee_df.withColumn("rnk", dense_rank().over(w)).filter(col("rnk") <= 2)
result = ranked.join(dept_df, "dept_id", "left").select("emp_name", "dept_id", "dept_name", "salary", "rnk")
result.show()
`,
    checks: [noError, resultMatches()],
  },
  {
    id: 'driver-oom',
    title: 'Postmortem: the report job that crashed the driver',
    inspiredBy: 'the driver OOM demo in lesson 25',
    context: 'A reporting job runs with spark.driver.memory = 500 MB. It collects all orders to the driver and counts them in Python. Last night it died with java.lang.OutOfMemoryError. Produce the same numbers without crashing.',
    tasks: ['Run the starter and read the error.', 'Compute the number of orders per order_status as orders, on the cluster.', 'Store in result (order_status, orders) and show it. No collect() of the raw data.'],
    datasets: ['orders'],
    lessons: [25, 8],
    hints: [
      { text: 'Driver memory is mainly consumed by query planning and collected results.', lesson: 25 },
      { text: 'Let the executors aggregate: groupBy("order_status").count().', lesson: 8 },
    ],
    starter: `spark = SparkSession.builder.config("spark.driver.memory", "500mb").getOrCreate()

df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
rows = df_orders.collect()   # pulls ~1 GB into the driver

# TODO: compute orders per order_status on the executors instead
result = df_orders
result.show()
`,
    solution: `spark = SparkSession.builder.config("spark.driver.memory", "500mb").getOrCreate()
df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
result = df_orders.groupBy("order_status").agg(count("*").alias("orders"))
result.show()
`,
    checks: [noError, resultMatches(), { label: 'driver stays healthy', lesson: 25, run: (m) => (m.report.jobs.some((j) => j.failed) ? 'The driver still runs out of memory.' : true) }],
  },
  {
    id: 'tune-small-cluster',
    title: 'Speed up a daily job on a tiny cluster',
    inspiredBy: 'shuffle partitions and AQE (lessons 8 and 18)',
    context: 'A daily customer report runs on a small 2-executor, 2-core cluster. The data is small, yet the job is slow: the twin shows hundreds of nearly empty shuffle tasks running in many waves.',
    tasks: ['Keep the answer: orders per customer_id as orders, in result (customer_id, orders).', 'Make the job finish at least 3x faster in the simulation, without changing the cluster size.'],
    datasets: ['orders'],
    lessons: [8, 18, 4],
    hints: [
      { text: 'After a wide transformation Spark creates 200 partitions by default (spark.sql.shuffle.partitions).', lesson: 8 },
      { text: 'Number of tasks that can run in parallel = number of cores: 200 tasks on 4 cores is 50 waves.', lesson: 4 },
      { text: 'AQE coalesces small shuffle partitions automatically.', lesson: 18 },
    ],
    cluster: { executors: 2, executorCores: 2 },
    starter: `from pyspark.sql.functions import *

orders = spark.read.csv("/data/orders_40mb.csv", header=True, inferSchema=True)

result = orders.groupBy("customer_id").agg(count("*").alias("orders"))
result.write.mode("overwrite").format("noop").save()
result.show()
`,
    solution: `from pyspark.sql.functions import *
spark.conf.set("spark.sql.shuffle.partitions", 4)
orders = spark.read.csv("/data/orders_40mb.csv", header=True, inferSchema=True)
result = orders.groupBy("customer_id").agg(count("*").alias("orders"))
result.write.mode("overwrite").format("noop").save()
result.show()
`,
    checks: [
      noError,
      resultMatches(),
      { label: 'at least 3x faster than the starter', lesson: 8, run: (m) => { const base = runScript(CASES.find((c) => c.id === 'tune-small-cluster')!.starter, clusterFor(CASES.find((c) => c.id === 'tune-small-cluster')!)); return m.report.totals.time * 3 <= base.report.totals.time + 0.01 ? true : `Simulated ${m.report.totals.time.toFixed(2)} s vs ${base.report.totals.time.toFixed(2)} s for the starter.` } },
      noWarning(18, 'warning about empty shuffle partitions', /shuffle tasks/),
    ],
  },
]

export const clusterFor = (c: CaseStudy): ClusterConfig => ({ ...DEFAULT_CLUSTER, ...c.cluster })

export interface CheckOutcome {
  label: string
  lesson?: number
  ok: boolean
  detail?: string
}
export function grade(c: CaseStudy, mine: RunResult): CheckOutcome[] {
  const ref = runScript(c.solution, clusterFor(c))
  return c.checks.map((ch) => {
    let out: true | string
    try {
      out = ch.run(mine, ref)
    } catch (e) {
      out = String((e as Error).message ?? e)
    }
    return { label: ch.label, lesson: ch.lesson, ok: out === true, detail: out === true ? undefined : out }
  })
}
void noSpill
void fasterThan
