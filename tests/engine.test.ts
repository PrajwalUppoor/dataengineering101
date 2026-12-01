/**
 * The hands-on engine and digital twin. Results are checked against direct computation on the
 * sample data; plans and jobs are checked against the rules in the course notes.
 */
import { describe, expect, it } from 'vitest'
import { datasets } from '../src/lib/engine/data'
import { runScript } from '../src/lib/engine/runner'
import { DEFAULT_CLUSTER } from '../src/lib/engine/twin'
import { isGrounded } from './corpus'

const orders = datasets().find((d) => d.name === 'orders')!.rows
const rowsOf = (r: ReturnType<typeof runScript>, name?: string) => {
  const df = name ? r.frames[name] : r.lastResult!
  const res = df.plan.run()
  return res.rows.map((row) => Object.fromEntries(res.fields.map((f) => [f.name, row[f.key]])))
}
const showJobs = (r: ReturnType<typeof runScript>) => r.report.jobs.filter((j) => j.action !== 'inferSchema')

describe('results match direct computation', () => {
  it('top states by delivered sales (the RDD demo goal, written with DataFrames)', () => {
    const r = runScript(`
from pyspark.sql.functions import *
df = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
res = (df.filter(col("order_status") == "DELIVERED")
         .withColumn("sales", col("unit_price") * col("quantity"))
         .groupBy("state").agg(sum("sales").alias("total"))
         .orderBy(col("total").desc()))
res.show(5)
`)
    expect(r.error).toBeUndefined()
    const exp = new Map<string, number>()
    orders.filter((o) => o.order_status === 'DELIVERED').forEach((o) => exp.set(String(o.state), (exp.get(String(o.state)) ?? 0) + Number(o.unit_price) * Number(o.quantity)))
    const want = [...exp.entries()].sort((a, b) => b[1] - a[1])
    const got = rowsOf(r)
    expect(got.map((x) => x.state)).toEqual(want.map((w) => w[0]))
    got.forEach((x, i) => expect(Number(x.total)).toBeCloseTo(want[i][1], 2))
    expect(r.output.some((o) => o.kind === 'table' && o.text.includes('only showing top 5 rows'))).toBe(true)
  })

  it('join types on employee/dept from the notes', () => {
    const counts = Object.fromEntries(
      ['inner', 'left', 'right', 'full', 'left_semi', 'left_anti'].map((how) => {
        const r = runScript(`emp = spark.table("employee")\ndept = spark.table("dept")\nemp.join(dept, "dept_id", "${how}").count()`)
        expect(r.error).toBeUndefined()
        return [how, Number(r.output.find((o) => o.kind === 'info')!.text)]
      }),
    )
    expect(counts).toEqual({ inner: 9, left: 10, right: 10, full: 11, left_semi: 9, left_anti: 1 })
  })

  it('window dense_rank ranks salaries per department', () => {
    const r = runScript(`
from pyspark.sql.window import Window
w = Window.partitionBy("dept_id").orderBy(col("salary").desc())
ranked = spark.table("employee").withColumn("rnk", dense_rank().over(w)).filter(col("dept_id") == 100).orderBy("rnk", "emp_id")
ranked.show()
`)
    expect(r.error).toBeUndefined()
    expect(rowsOf(r).map((x) => [x.emp_name, x.rnk])).toEqual([['Mohit', 1], ['Ankit', 2], ['Vikas', 2], ['Rohit', 3]])
  })

  it('createDataFrame + union keeps duplicates, distinct removes them (data from the notes)', () => {
    const r = runScript(`
data1 = [(1, "PLACED", 100), (2, "SHIPPED", 200), (3, "DELIVERED", 300)]
data2 = [(3, "DELIVERED", 300), (4, "PLACED", 150)]
schema = "order_id int, order_status string, amount int"
df1 = spark.createDataFrame(data1, schema)
df2 = spark.createDataFrame(data2, schema)
u = df1.union(df2)
d = u.distinct()
i = df1.intersect(df2)
u.count()
d.count()
i.count()
`)
    expect(r.error).toBeUndefined()
    expect(r.output.filter((o) => o.kind === 'info').map((o) => o.text)).toEqual(['5', '4', '1'])
  })

  it('when/otherwise, cast, withColumnRenamed and drop', () => {
    const r = runScript(`
df = spark.table("orders").withColumn("qty_group", when(col("quantity") == 1, "Single").when(col("quantity") <= 3, "Few").otherwise("Many"))
df = df.withColumnRenamed("order_status", "status").drop("order_date")
df.select("order_id", "quantity", "qty_group", "status").limit(5).show()
`)
    expect(r.error).toBeUndefined()
    for (const x of rowsOf(r)) expect(x.qty_group).toBe(Number(x.quantity) === 1 ? 'Single' : Number(x.quantity) <= 3 ? 'Few' : 'Many')
    expect(Object.keys(rowsOf(r)[0])).toEqual(['order_id', 'quantity', 'qty_group', 'status'])
  })

  it('SQL-string filters work like column filters', () => {
    const a = runScript(`spark.table("orders").filter("order_status = 'PLACED' and state = 'Punjab'").count()`)
    const b = runScript(`spark.table("orders").filter((col("order_status") == "PLACED") & (col("state") == "Punjab")).count()`)
    expect(a.output[0].text).toBe(b.output[0].text)
    expect(Number(a.output[0].text)).toBe(orders.filter((o) => o.order_status === 'PLACED' && o.state === 'Punjab').length)
  })
})

describe('reading data like the course demos', () => {
  it('header=false names columns _c0, _c1 ...', () => {
    const r = runScript(`df = spark.read.format("csv").option("header", "false").load("/data/orders_300mb.csv")\nprint(df.columns)`)
    expect(r.output[0].text).toContain("'_c0'")
  })
  it('a wrong datatype in the schema gives nulls, not a failure', () => {
    const r = runScript(`schema = 'order_id int, customer_id int, product_id int, unit_price int, order_date int, order_status string, state string, quantity int'\ndf = spark.read.csv("/data/orders_300mb.csv", header=True, schema=schema)\ndf.filter(col("order_date").isNull()).count()`)
    expect(r.error).toBeUndefined()
    expect(Number(r.output[0].text)).toBe(orders.length)
    expect(isGrounded("note -> if you give wrong datatype it wont fail, just have null values", 8)).toBe(true)
  })
  it('inferSchema costs an extra job (lesson 8 demo)', () => {
    const withInfer = runScript(`spark.read.csv("/data/orders_300mb.csv", header=True, inferSchema=True).count()`)
    const withSchema = runScript(`spark.read.csv("/data/orders_300mb.csv", header=True, schema="order_id int").count()`)
    expect(withInfer.report.jobs.length).toBe(2)
    expect(withSchema.report.jobs.length).toBe(1)
  })
})

describe('digital twin follows the rules in the notes', () => {
  it('initial partitions = max(cores, file size / 128 MB)', () => {
    const run = (file: string, executors: number, cores: number) => Number(runScript(`spark.read.csv("${file}", header=True).rdd.getNumPartitions()`, { ...DEFAULT_CLUSTER, executors, executorCores: cores }).output[0].text)
    expect(run('/data/orders_40mb.csv', 2, 4)).toBe(8)
    expect(run('/data/orders_300mb.csv', 1, 2)).toBe(3)
    expect(run('/data/orders_1gb.csv', 1, 2)).toBe(8)
    expect(isGrounded('Number of partitions will be max(number of cores , filesize/128mb)', 13)).toBe(true)
  })

  it('jobs = actions and stages = 1 + wide transformations', () => {
    const r = runScript(`
df = spark.read.csv("/data/orders_500mb.csv", header=True, schema="order_id int, customer_id int, product_id int, amount double, order_date string, order_status string, state string")
df2 = df.groupBy("state", "customer_id").agg(sum("amount").alias("total_sales"))
df3 = df2.groupBy("state").avg("total_sales")
df3.write.mode("overwrite").format("noop").save()
df3.count()
`)
    expect(r.error).toBeUndefined()
    const jobs = showJobs(r)
    expect(jobs).toHaveLength(2)
    expect(jobs[0].stages).toHaveLength(1 + 2)
  })

  it('a shuffle uses spark.sql.shuffle.partitions (200 by default, or what you set)', () => {
    const q = `spark.table("orders").groupBy("state").count().write.format("noop").save()`
    const r200 = runScript(q)
    const last = (r: ReturnType<typeof runScript>) => showJobs(r)[0].stages.at(-1)!.tasks
    expect(last(r200)).toBe(200)
    const r8 = runScript(`spark.conf.set("spark.sql.shuffle.partitions", 8)\n${q}`)
    expect(last(r8)).toBe(8)
    const aqe = runScript(`spark.conf.set("spark.sql.adaptive.enabled", True)\n${q}`)
    expect(last(aqe)).toBeLessThan(200)
    expect(r200.report.warnings.some((w) => w.lesson === 18)).toBe(true)
  })

  it('orders ⋈ products: sort merge by default, broadcast with broadcast() (lesson 15 demo)', () => {
    const base = `df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)\ndf_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)\n`
    const smj = runScript(base + `df_orders.join(df_products, "product_id", "inner").write.mode("overwrite").format("noop").save()`)
    const bhj = runScript(base + `df_orders.join(broadcast(df_products), "product_id", "inner").write.mode("overwrite").format("noop").save()`)
    expect(smj.report.joins[0].strategy).toBe('SortMergeJoin')
    expect(bhj.report.joins[0].strategy).toBe('BroadcastHashJoin')
    expect(showJobs(smj)[0].stages.length).toBe(3)
    expect(showJobs(bhj)[0].stages.length).toBe(2)
  })

  it('AQE switches a join to broadcast when the filtered side turns out small (lesson 18 demo)', () => {
    const src = (aqe: boolean) => `spark.conf.set("spark.sql.adaptive.enabled", ${aqe ? 'True' : 'False'})
df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)
df_products_filtered = df_products.filter(col("product_id") <= 100)
df_orders.join(df_products_filtered, "product_id", "inner").write.mode("overwrite").format("noop").save()`
    expect(runScript(src(false)).report.joins[0].strategy).toBe('SortMergeJoin')
    expect(runScript(src(true)).report.joins[0].strategy).toBe('BroadcastHashJoin')
  })

  it('a skewed key makes one task much slower; AQE splits it (lesson 18 demo)', () => {
    const src = (aqe: boolean) => `spark.conf.set("spark.sql.adaptive.enabled", ${aqe ? 'True' : 'False'})
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)
df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)
df_skewed = df_orders.withColumn("product_id", when(col("product_id") <= 90, 1).otherwise(col("product_id")))
df_skewed.join(df_products, "product_id", "inner").write.mode("overwrite").format("noop").save()`
    const off = runScript(src(false))
    const on = runScript(src(true))
    const joinStage = (r: ReturnType<typeof runScript>) => showJobs(r)[0].stages.at(-1)!
    expect(off.report.warnings.some((w) => w.lesson === 18 && w.text.includes('skewed'))).toBe(true)
    expect(joinStage(on).maxTask).toBeLessThan(joinStage(off).maxTask / 3)
    expect(joinStage(on).note).toMatch(/AQE split/)
  })

  it('collect() of a 1 GB DataFrame on a 500 MB driver fails with OOM (lesson 25 demo)', () => {
    const r = runScript(`spark = SparkSession.builder.config("spark.driver.memory", "500mb").getOrCreate()\ndf_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)\ndf_orders.collect()`)
    expect(r.error?.kind).toBe('OutOfMemoryError')
    expect(r.error?.line).toBe(3)
  })

  it('cache() makes the second action read from memory (lesson 14)', () => {
    const r = runScript(`df = spark.table("orders").groupBy("state").count()\ndf.cache()\ndf.count()\ndf.filter(col("count") > 10).count()`)
    const jobs = showJobs(r)
    expect(jobs[1].stages.some((s) => s.kind === 'cache')).toBe(true)
    expect(jobs[1].end - jobs[1].start).toBeLessThan(jobs[0].end - jobs[0].start)
  })

  it('small executor memory makes shuffle tasks spill (lesson 25)', () => {
    const q = `spark.conf.set("spark.sql.shuffle.partitions", 2)\nspark.table("orders").orderBy("unit_price").write.format("noop").save()`
    const small = runScript(q, { ...DEFAULT_CLUSTER, executorMemoryGB: 0.5 })
    const big = runScript(q, { ...DEFAULT_CLUSTER, executorMemoryGB: 16 })
    expect(small.report.totals.spillMB).toBeGreaterThan(0)
    expect(big.report.totals.spillMB).toBe(0)
  })

  it('partitionBy on a high-cardinality column is flagged (lesson 12)', () => {
    const r = runScript(`spark.table("orders").write.mode("overwrite").partitionBy("order_id").parquet("/out/orders")`)
    expect(r.report.warnings.some((w) => w.lesson === 12 && w.text.includes('order_id'))).toBe(true)
  })

  it('more tasks than cores run in waves', () => {
    const r = runScript(`spark.conf.set("spark.sql.shuffle.partitions", 16)\nspark.table("orders").groupBy("customer_id").count().write.format("noop").save()`, { ...DEFAULT_CLUSTER, executors: 2, executorCores: 4 })
    const st = showJobs(r)[0].stages.at(-1)!
    const tasks = showJobs(r)[0].tasks.filter((t) => t.stage === st.id)
    expect(new Set(tasks.map((t) => t.slot)).size).toBe(8)
  })
})

describe('errors explain what went wrong', () => {
  it('unknown column is an AnalysisException with the line number (lesson 17)', () => {
    const r = runScript(`df_orders = spark.table("orders")\ndf_orders.select("oort").show()`)
    expect(r.error?.kind).toBe('AnalysisException')
    expect(r.error?.line).toBe(2)
    expect(r.error?.message).toContain('oort')
  })
  it("'and' between columns gives PySpark's hint to use &", () => {
    const r = runScript(`spark.table("orders").filter(col("quantity") > 1 and col("state") == "Goa").count()`)
    expect(r.error?.message).toMatch(/use '&' for 'and'/)
  })
  it('ambiguous column after a join on an expression', () => {
    const r = runScript(`e = spark.table("employee")\nd = spark.table("dept")\ne.join(d, e.dept_id == d.dept_id).select("dept_id").show()`)
    expect(r.error?.message).toMatch(/ambiguous/i)
  })
  it('writing to an existing path in error mode fails', () => {
    const r = runScript(`df = spark.table("dept")\ndf.write.parquet("/out/d")\ndf.write.parquet("/out/d")`)
    expect(r.error?.message).toMatch(/already exists/)
    expect(r.error?.line).toBe(3)
  })
})
