/** DataFrame operations, column functions and Spark-style output. */
import { describe, expect, it } from 'vitest'
import { runScript } from '../../src/lib/engine/runner'

const ok = (src: string) => {
  const r = runScript(src)
  if (r.error) throw new Error(`${r.error.kind} (line ${r.error.line}): ${r.error.message}`)
  return r
}
/** rows of the DataFrame bound to `res`, as plain objects keyed by column name */
const rows = (src: string) => {
  const r = ok(src)
  const res = r.frames.res.plan.run()
  return res.rows.map((row) => Object.fromEntries(res.fields.map((f) => [f.name, row[f.key]])))
}
const one = (expr: string, data = `[("Asha  ", 2.345, "2025-03-15", None)]`, schema = '"s string, x double, d string, n int"') =>
  rows(`df = spark.createDataFrame(${data}, ${schema})\nres = df.select((${expr}).alias("v"))`)[0].v
const err = (src: string) => runScript(src).error!

describe('column functions', () => {
  it.each([
    ['upper(col("s"))', 'ASHA  '],
    ['lower(lit("AbC"))', 'abc'],
    ['initcap(lit("hello world"))', 'Hello World'],
    ['trim(col("s"))', 'Asha'],
    ['length(col("s"))', 6],
    ['round(col("x"), 2)', 2.35],
    ['abs(lit(-3))', 3],
    ['concat(trim(col("s")), lit("-"), lit("x"))', 'Asha-x'],
    ['substring(col("s"), 1, 3)', 'Ash'],
    ['coalesce(col("n"), lit(7))', 7],
    ['year(col("d"))', 2025],
    ['month(col("d"))', 3],
    ['dayofmonth(col("d"))', 15],
    ['to_date(col("d"))', '2025-03-15'],
    ['date_add(col("d"), 20)', '2025-04-04'],
    ['date_sub(col("d"), 15)', '2025-02-28'],
    ['datediff(lit("2025-03-20"), col("d"))', 5],
    ['floor(col("x"))', 2],
    ['ceil(col("x"))', 3],
    ['col("x").cast("int")', 2],
    ['col("x").cast("string")', '2.345'],
    ['col("n").isNull()', true],
    ['col("n").isNotNull()', false],
    ['col("x").between(2, 3)', true],
    ['col("s").isin("Asha  ", "Ravi")', true],
    ['col("s").like("As%")', true],
    ['col("s").contains("sh")', true],
    ['col("s").startswith("A")', true],
    ['col("s").endswith("z")', false],
    ['when(col("x") > 3, "big").when(col("x") > 2, "mid").otherwise("small")', 'mid'],
    ['when(col("x") > 3, "big")', null],
    ['~(col("x") > 3)', true],
    ['-col("x")', -2.345],
    ['col("x") * 2 + 1', 5.69],
    ['col("x") / 0', null],
    ['col("n") + 1', null],
    ['expr("x * 10")', 23.45],
  ])('%s', (expr, want) => {
    const v = one(expr)
    if (typeof want === 'number') expect(Number(v)).toBeCloseTo(want, 4)
    else expect(v).toBe(want)
  })

  it('hash() is deterministic', () => {
    expect(one('hash(col("s"))')).toBe(one('hash(col("s"))'))
  })
  it('rand() gives values in [0, 1)', () => {
    const v = Number(one('rand()'))
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(1)
  })
  it('unsupported functions say so', () => {
    expect(err('spark.table("dept").select(expr("soundex(dept_name)")).show()').message).toMatch(/not supported/)
  })
})

describe('aggregations', () => {
  const data = `[("a", 1), ("a", 3), ("b", None), ("b", 5), ("b", 5)]`
  const base = `df = spark.createDataFrame(${data}, "k string, v int")\n`
  it('all aggregate functions per group', () => {
    const r = rows(base + 'res = df.groupBy("k").agg(count("*").alias("n"), count("v").alias("nv"), sum("v").alias("s"), avg("v").alias("a"), min("v").alias("mn"), max("v").alias("mx"), countDistinct("v").alias("d"), first("v").alias("f"), last("v").alias("l"), collect_list("v").alias("c")).orderBy("k")')
    expect(r).toEqual([
      { k: 'a', n: 2, nv: 2, s: 4, a: 2, mn: 1, mx: 3, d: 2, f: 1, l: 3, c: '[1, 3]' },
      { k: 'b', n: 3, nv: 2, s: 10, a: 5, mn: 5, mx: 5, d: 1, f: 5, l: 5, c: '[5, 5]' },
    ])
  })
  it('GroupedData shortcuts name columns like Spark', () => {
    const r = ok(base + 'res = df.groupBy("k").sum("v")\nres2 = df.groupBy("k").count()')
    expect(r.frames.res.fields.map((f) => f.name)).toEqual(['k', 'sum(v)'])
    expect(r.frames.res2.fields.map((f) => f.name)).toEqual(['k', 'count'])
    for (const m of ['avg', 'mean', 'min', 'max']) expect(ok(base + `res = df.groupBy("k").${m}("v")`).frames.res.fields).toHaveLength(2)
  })
  it('expressions over aggregates and a global select(sum(...))', () => {
    expect(rows(base + 'res = df.groupBy("k").agg((sum("v") / count("*")).alias("r")).orderBy("k")').map((x) => x.r)).toEqual([2, 10 / 3])
    expect(rows(base + 'res = df.select(sum("v").alias("t"), count("*").alias("n"))')).toEqual([{ t: 14, n: 5 }])
  })
  it('agg() over an empty DataFrame gives one row of nulls/zero', () => {
    expect(rows(base + 'res = df.filter(col("v") > 100).agg(sum("v").alias("s"), count("*").alias("n"))')).toEqual([{ s: null, n: 0 }])
  })
  it('a non-aggregate in agg() is an error', () => {
    expect(err(base + 'df.groupBy("k").agg(col("v"))').message).toMatch(/MISSING_AGGREGATION/)
  })
  it('filtering on an aggregate works like HAVING', () => {
    expect(rows(base + 'res = df.groupBy("k").agg(sum("v").alias("s")).filter(col("s") > 5)')).toEqual([{ k: 'b', s: 10 }])
  })
})

describe('window functions', () => {
  const base = 'df = spark.table("employee")\n'
  it('lag and lead within a partition', () => {
    const r = rows(base + 'w = Window.partitionBy("dept_id").orderBy("salary")\nres = df.withColumn("prev", lag("salary", 1).over(w)).withColumn("next", lead("salary").over(w)).filter(col("dept_id") == 200).orderBy("salary", "emp_id").select("salary", "prev", "next")')
    expect(r).toEqual([
      { salary: 5000, prev: null, next: 9000 },
      { salary: 9000, prev: 5000, next: 12000 },
      { salary: 12000, prev: 9000, next: 12000 },
      { salary: 12000, prev: 12000, next: null },
    ])
  })
  it('aggregate over a whole partition (no orderBy) vs a running frame', () => {
    const r = rows(base + 'w = Window.partitionBy("dept_id")\nw2 = Window.partitionBy("dept_id").orderBy("emp_id").rowsBetween(Window.unboundedPreceding, Window.currentRow)\nres = df.withColumn("total", sum("salary").over(w)).withColumn("running", sum("salary").over(w2)).filter(col("dept_id") == 100).orderBy("emp_id").select("total", "running")')
    expect(r.map((x) => x.total)).toEqual([40000, 40000, 40000, 40000])
    expect(r.map((x) => x.running)).toEqual([10000, 25000, 35000, 40000])
  })
  it('window functions can be used inside select()', () => {
    const r = rows(base + 'w = Window.partitionBy("dept_id").orderBy(col("salary").desc())\nres = df.select("emp_name", row_number().over(w).alias("rn")).filter(col("rn") == 1)')
    expect(r.map((x) => x.emp_name).sort()).toEqual(['Mohit', 'Mudit', 'Mukesh', 'Rakesh'])
  })
  it('over() needs a Window and a window-capable function', () => {
    expect(err(base + 'df.withColumn("x", col("salary").over(Window.partitionBy("dept_id")))').message).toMatch(/Only ranking/)
    expect(err(base + 'df.withColumn("x", rank().over(5))').message).toMatch(/expects a Window/)
  })
})

describe('reshaping', () => {
  const base = 'df = spark.table("dept")\n'
  it('select with *, aliases and expressions; columns and dtypes', () => {
    const r = ok(base + 'res = df.select("*", (col("dept_id") + 1).alias("next_id"))\nprint(res.columns)\nprint(res.dtypes)')
    expect(r.output[0].text).toBe("['dept_id', 'dept_name', 'next_id']")
    expect(r.output[1].text).toBe("[['dept_id', 'int'], ['dept_name', 'string'], ['next_id', 'int']]")
  })
  it('df["c"] and df.c reference columns', () => {
    expect(rows(base + 'res = df.select(df["dept_name"], df.dept_id).limit(1)')).toEqual([{ dept_name: 'Analytics', dept_id: 100 }])
  })
  it('withColumn replaces an existing column in place', () => {
    const r = ok(base + 'res = df.withColumn("dept_id", col("dept_id") * 10)')
    expect(r.frames.res.fields.map((f) => f.name)).toEqual(['dept_id', 'dept_name'])
    expect(r.frames.res.plan.run().rows[0].dept_id).toBe(1000)
  })
  it('withColumnRenamed, drop by name and by column', () => {
    expect(ok(base + 'res = df.withColumnRenamed("dept_name", "name").drop("dept_id")').frames.res.fields.map((f) => f.name)).toEqual(['name'])
    expect(ok(base + 'res = df.drop(col("dept_name"))').frames.res.fields.map((f) => f.name)).toEqual(['dept_id'])
  })
  it('orderBy with ascending= and desc(), sort alias, limit', () => {
    expect(rows(base + 'res = df.orderBy("dept_id", ascending=False).limit(2)').map((x) => x.dept_id)).toEqual([400, 300])
    expect(rows(base + 'res = df.sort(desc("dept_name")).limit(1)')[0].dept_name).toBe('Text Analytics')
    expect(rows(base + 'res = df.orderBy(["dept_id"], ascending=[False]).limit(1)')[0].dept_id).toBe(400)
  })
  it('distinct and dropDuplicates on a subset', () => {
    const d = 'df = spark.createDataFrame([(1, "PLACED", 100), (2, "SHIPPED", 200), (3, "DELIVERED", 300), (1, "PLACED", 150), (1, "DELIVERED", 150)], "order_id int, status string, amount int")\n'
    expect(rows(d + 'res = df.dropDuplicates(["order_id", "status"])')).toHaveLength(4)
    expect(rows(d + 'res = df.select("order_id").distinct()')).toHaveLength(3)
    expect(err(d + 'df.dropDuplicates(["nope"])').message).toMatch(/nope/)
  })
  it('header=False + inferSchema=False reads strings named _c0..', () => {
    const r = ok('res = spark.read.option("header", "false").csv("/data/orders_40mb.csv")\nres.printSchema()')
    expect(r.output[0].text).toMatch(/_c0: string/)
  })
  it('header=True without inferSchema keeps names but reads strings', () => {
    expect(ok('res = spark.read.option("header", "true").csv("/data/orders_40mb.csv")').frames.res.fields.every((f) => f.type === 'string')).toBe(true)
  })
  it('StructType schemas apply names and types', () => {
    const r = ok('from pyspark.sql.types import *\nschema = StructType([StructField("a", IntegerType(), True), StructField("b", StringType(), True)])\nres = spark.read.csv("/data/dept.csv", header=True, schema=schema)')
    expect(r.frames.res.fields.map((f) => `${f.name}:${f.type}`)).toEqual(['a:int', 'b:string'])
  })
  it('spark.range and createDataFrame with column names', () => {
    expect(rows('res = spark.range(0, 10, 3)').map((x) => x.id)).toEqual([0, 3, 6, 9])
    expect(rows('res = spark.range(3)').map((x) => x.id)).toEqual([0, 1, 2])
    expect(rows('res = spark.createDataFrame([(1, "a")], ["id", "v"])')).toEqual([{ id: 1, v: 'a' }])
    expect(err('spark.createDataFrame(5)').message).toMatch(/list of tuples/)
  })
  it('json and parquet readers, format/load chains and options', () => {
    expect(ok('res = spark.read.json("/data/clickstream")').frames.res.fields[0].name).toBe('event_id')
    expect(ok('res = spark.read.format("parquet").options(mergeSchema="true").load("/data/card_transactions")').frames.res.fields[0].name).toBe('txn_id')
    expect(ok('res = spark.read.load(path="/data/dept.csv", header=True)').frames.res.fields[0].name).toBe('dept_id')
  })
})

describe('set operations and joins', () => {
  const two = 'a = spark.createDataFrame([(1, "x"), (2, "y"), (2, "y")], "id int, v string")\nb = spark.createDataFrame([(2, "y"), (3, "z")], "id int, v string")\n'
  it('subtract dedupes, exceptAll keeps duplicates, intersect is distinct', () => {
    expect(rows(two + 'res = a.subtract(b)')).toEqual([{ id: 1, v: 'x' }])
    expect(rows(two + 'res = a.exceptAll(b)')).toEqual([{ id: 1, v: 'x' }, { id: 2, v: 'y' }])
    expect(rows(two + 'res = a.intersect(b)')).toEqual([{ id: 2, v: 'y' }])
    expect(rows(two + 'res = a.unionAll(b)')).toHaveLength(5)
  })
  it('union matches by position, unionByName by name', () => {
    const src = 'a = spark.createDataFrame([(1, "PLACED", 100)], "order_id int, order_status string, amount int")\nb = spark.createDataFrame([(4, 150, "PLACED")], "order_id int, amount int, order_status string")\n'
    expect(rows(src + 'res = a.union(b)')[1]).toEqual({ order_id: 4, order_status: 150, amount: 'PLACED' })
    expect(rows(src + 'res = a.unionByName(b)')[1]).toEqual({ order_id: 4, order_status: 'PLACED', amount: 150 })
  })
  it('column-count and name mismatches are errors', () => {
    expect(err('a = spark.table("dept")\nb = spark.table("employee")\na.union(b)').message).toMatch(/NUM_COLUMNS_MISMATCH/)
    expect(err('a = spark.createDataFrame([(1,)], "x int")\nb = spark.createDataFrame([(1,)], "y int")\na.unionByName(b)').message).toMatch(/x/)
  })
  it('joins on a list of keys, on expressions with aliases (self join), and cross joins', () => {
    expect(rows('e = spark.table("employee")\nd = spark.table("dept")\nres = e.join(d, ["dept_id"], "inner")')).toHaveLength(9)
    const self = rows('e = spark.table("employee")\nres = e.alias("e").join(e.alias("m"), col("e.manager_id") == col("m.emp_id"), "inner").select(col("e.emp_name").alias("emp"), col("m.emp_name").alias("mgr")).orderBy("emp")')
    expect(self[0]).toEqual({ emp: 'Agam', mgr: 'Mohit' }) // Agam's manager_id is 2 (Mohit)
    expect(rows('d = spark.table("dept")\nres = d.crossJoin(d)')).toHaveLength(16)
    expect(rows('d = spark.table("dept")\nres = d.join(d, how="cross")')).toHaveLength(16)
  })
  it('expression joins keep both key columns; using-joins keep one', () => {
    const e = ok('e = spark.table("employee")\nd = spark.table("dept")\nres = e.join(d, e.dept_id == d.dept_id, "left")')
    expect(e.frames.res.fields.filter((f) => f.name === 'dept_id')).toHaveLength(2)
    expect(ok('e = spark.table("employee")\nd = spark.table("dept")\nres = e.join(d, "dept_id")').frames.res.fields.filter((f) => f.name === 'dept_id')).toHaveLength(1)
  })
  it('full outer join fills nulls on both sides and keeps the using key', () => {
    const r = rows('e = spark.table("employee")\nd = spark.table("dept")\nres = e.join(d, "dept_id", "full_outer").filter(col("emp_name").isNull() | col("dept_name").isNull()).select("dept_id", "emp_name", "dept_name").orderBy("dept_id")')
    expect(r).toEqual([{ dept_id: 400, emp_name: null, dept_name: 'Text Analytics' }, { dept_id: 500, emp_name: 'Rakesh', dept_name: null }])
  })
  it('join aliases, hints and bad arguments', () => {
    expect(rows('e = spark.table("employee")\nd = spark.table("dept")\nres = e.join(d.hint("shuffle_hash"), "dept_id", "leftanti")')).toHaveLength(1)
    expect(rows('e = spark.table("employee")\nd = spark.table("dept")\nres = e.join(d, "dept_id", "semi")')).toHaveLength(9)
    expect(err('e = spark.table("employee")\ne.join(5, "dept_id")').message).toMatch(/expects a DataFrame/)
    expect(err('e = spark.table("employee")\nd = spark.table("dept")\ne.join(d, "dept_id", "sideways")').message).toMatch(/Unsupported join type/)
  })
})

describe('actions and output', () => {
  it('show() formats like Spark and truncates long values', () => {
    const r = ok('spark.createDataFrame([(1, "a very long string value here")], "id int, s string").show()\nspark.createDataFrame([(1, "a very long string value here")], "id int, s string").show(truncate=False)')
    expect(r.output[0].text.split('\n')).toEqual(['+---+--------------------+', '| id|                   s|', '+---+--------------------+', '|  1|a very long strin...|', '+---+--------------------+'])
    expect(r.output[1].text).toContain('a very long string value here')
  })
  it('show(n) says how many rows it hid', () => {
    expect(ok('spark.table("dept").show(2)').output[0].text).toMatch(/only showing top 2 rows$/)
  })
  it('collect, take, head and first return Rows; Row fields are readable', () => {
    const r = ok('rows = spark.table("dept").orderBy("dept_id").collect()\nprint(rows[0])\nprint(rows[0]["dept_name"], rows[0][0], rows[0].dept_id)\nprint(spark.table("dept").take(1))\nprint(len(spark.table("dept").head(2)))\nprint(spark.table("dept").first().dept_id)')
    expect(r.output.map((o) => o.text)).toEqual(["Row(dept_id=100, dept_name='Analytics')", 'Analytics 100 100', "[Row(dept_id=100, dept_name='Analytics')]", '2', '100'])
  })
  it('printSchema and explain', () => {
    const r = ok('d = spark.table("dept")\nd.printSchema()\nd.groupBy("dept_name").count().explain(True)')
    expect(r.output[0].text).toBe('root\n |-- dept_id: integer (nullable = true)\n |-- dept_name: string (nullable = true)')
    expect(r.output[1].text).toMatch(/== Analyzed Logical Plan ==/)
    expect(r.output[1].text).toMatch(/== Physical Plan ==[\s\S]*HashAggregate[\s\S]*Exchange hashpartitioning/)
  })
  it('count() is an action and returns an int; toPandas prints all rows', () => {
    const r = ok('n = spark.table("dept").count()\nprint(n + 1)\nspark.table("dept").toPandas()')
    expect(r.output[0].text).toBe('5')
    expect(r.session.actions.map((a) => a.kind)).toEqual(['count', 'collect'])
  })
  it('display() shows DataFrames and prints other values', () => {
    const r = ok('display(spark.table("dept"))\ndisplay(5)')
    expect(r.output[0].kind).toBe('table')
    expect(r.output[1].text).toBe('5')
  })
})

describe('writing, tables and views', () => {
  it('saveAsTable registers a table that spark.table can read', () => {
    expect(rows('spark.table("dept").write.saveAsTable("d2")\nres = spark.table("d2")')).toHaveLength(4)
  })
  it('temp views work with spark.table', () => {
    expect(rows('spark.table("dept").createOrReplaceTempView("v")\nres = spark.table("v")')).toHaveLength(4)
  })
  it('write modes: ignore skips, append and overwrite succeed, error fails on an existing path', () => {
    const r = ok('d = spark.table("dept")\nd.write.parquet("/o")\nd.write.mode("ignore").parquet("/o")\nd.write.mode("append").parquet("/o")\nd.write.mode("overwrite").option("x", 1).format("csv").save("/o")\nd.write.mode("errorifexists").json("/o2")')
    expect(r.output.some((o) => /Write skipped/.test(o.text))).toBe(true)
    expect(r.report.writes.map((w) => w.mode)).toEqual(['error', 'append', 'overwrite', 'error'])
    expect(err('d = spark.table("dept")\nd.write.csv("/data/dept.csv")').message).toMatch(/PATH_ALREADY_EXISTS/)
  })
  it('bucketBy, insertInto and unknown partition columns', () => {
    const r = ok('d = spark.table("dept")\nd.write.bucketBy(4, "dept_id").sortBy("dept_id").saveAsTable("b")\nd.write.insertInto("b")')
    expect(r.report.writes[0].bucketBy).toEqual({ n: 4, cols: ['dept_id'] })
    expect(r.report.writes[1].mode).toBe('append')
    expect(err('spark.table("dept").write.partitionBy("nope").parquet("/x")').message).toMatch(/nope/)
    expect(err('spark.table("dept").write.save()').message).toMatch(/needs a path/)
  })
  it('cache, persist(level), unpersist and catalog.isCached', () => {
    const r = ok('from pyspark import StorageLevel\nd = spark.table("dept")\nd.persist(StorageLevel.MEMORY_ONLY)\nprint(d.plan if False else 1)\nd.unpersist()\nd.cache()\nd.write.saveAsTable("t")\nprint(spark.catalog.isCached("t"))')
    expect(r.output.at(-1)!.text).toBe('True')
  })
  it('missing paths and tables, and spark.sql, give clear errors', () => {
    expect(err('spark.read.csv("/data/nope.csv")').message).toMatch(/PATH_NOT_FOUND/)
    expect(err('spark.table("nope")').message).toMatch(/TABLE_OR_VIEW_NOT_FOUND/)
    expect(err('spark.sql("select 1")').kind).toBe('NotSupported')
  })
  it('spark.sparkContext.defaultParallelism and conf get/set', () => {
    const r = ok('print(spark.sparkContext.defaultParallelism)\nspark.conf.set("a.b", "c")\nprint(spark.conf.get("a.b"))\nprint(spark.conf.get("missing"))')
    expect(r.output.map((o) => o.text)).toEqual(['8', 'c', 'None'])
  })
})

describe('SQL-string expressions', () => {
  const base = 'df = spark.table("employee")\n'
  it.each([
    ["salary >= 12000 AND dept_id = 200", 2],
    ["dept_id = 100 OR dept_id = 300", 5],
    ["NOT dept_id = 100", 6],
    ["dept_id <> 100", 6],
    ["emp_name = 'Ankit'", 1],
    ["manager_id IS NOT NULL", 10],
    ["manager_id IS NULL", 0],
  ])('filter("%s") keeps %i rows', (cond, n) => {
    expect(rows(base + `res = df.filter("${cond}")`)).toHaveLength(n)
  })
  it('expr() strings can call functions', () => {
    expect(rows(base + 'res = df.select(expr("upper(emp_name)").alias("u")).limit(1)')[0].u).toBe('ANKIT')
  })
})
