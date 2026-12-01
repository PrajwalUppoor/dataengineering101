/** Digital twin internals, datasets, builder code generation and case grading. */
import { describe, expect, it } from 'vitest'
import { CASES, clusterFor, grade, resultMatches, type CaseStudy } from '../../src/lib/engine/cases'
import { PRESETS, STEP_LABEL, generate, newStep, readLine, schemaTrail, sid, sinkCode, stepCode, type Scenario, type Step } from '../../src/lib/engine/builder'
import { datasets, findDataset, rng } from '../../src/lib/engine/data'
import { runScript } from '../../src/lib/engine/runner'
import { DEFAULT_CLUSTER, configFromConf, execMemPerTaskMB, fmtMB, parseSize, physicalPlanText, totalCores } from '../../src/lib/engine/twin'
import { isGrounded } from '../corpus'

describe('twin helpers', () => {
  it('parseSize understands k/m/g/t and plain bytes', () => {
    expect(parseSize('512m')).toBe(512 * 1024 ** 2)
    expect(parseSize('4g')).toBe(4 * 1024 ** 3)
    expect(parseSize('1.5GB')).toBe(1.5 * 1024 ** 3)
    expect(parseSize('2k')).toBe(2048)
    expect(parseSize('1t')).toBe(1024 ** 4)
    expect(parseSize('10485760')).toBe(10485760)
    expect(parseSize('junk')).toBe(0)
  })
  it('fmtMB picks KB, MB or GB', () => {
    expect(fmtMB(0.5)).toBe('512 KB')
    expect(fmtMB(12)).toBe('12 MB')
    expect(fmtMB(1536)).toBe('1.5 GB')
    expect(fmtMB(20480)).toBe('20 GB')
  })
  it('totalCores and execution memory per task follow (mem - 300 MB) x 0.6 / cores', () => {
    expect(totalCores(DEFAULT_CLUSTER)).toBe(8)
    expect(execMemPerTaskMB({ ...DEFAULT_CLUSTER, executorMemoryGB: 4, executorCores: 4 })).toBeCloseTo(((4096 - 300) * 0.6) / 4)
  })
  it('configFromConf applies only settings the script set', () => {
    const conf = new Map([
      ['spark.sql.shuffle.partitions', '16'],
      ['spark.sql.adaptive.enabled', 'true'],
      ['spark.executor.memory', '8g'],
      ['spark.executor.cores', '5'],
      ['spark.executor.instances', '3'],
      ['spark.driver.memory', '2g'],
    ])
    expect(configFromConf(DEFAULT_CLUSTER, conf)).toMatchObject({ shufflePartitions: 16, aqe: false, executorMemoryGB: 8, executorCores: 5, executors: 3, driverMemoryMB: 2048 })
    conf.set('__userset:spark.sql.adaptive.enabled', '1')
    conf.set('spark.sql.autoBroadcastJoinThreshold', '-1')
    conf.set('__userset:spark.sql.autoBroadcastJoinThreshold', '1')
    expect(configFromConf(DEFAULT_CLUSTER, conf)).toMatchObject({ aqe: true, broadcastMB: -1 })
    conf.set('spark.sql.autoBroadcastJoinThreshold', '52428800')
    expect(configFromConf(DEFAULT_CLUSTER, conf).broadcastMB).toBe(50)
  })
})

describe('physical plans (explain)', () => {
  const plan = (src: string, cfg = DEFAULT_CLUSTER) => {
    const r = runScript(src, cfg)
    return physicalPlanText(r.lastResult!.plan, cfg)
  }
  it('aggregates show partial + final HashAggregate around an Exchange with shuffle partitions', () => {
    const p = plan('spark.table("orders").groupBy("state").count().show()')
    expect(p).toMatch(/HashAggregate\(keys=state, functions=\[final\]\)[\s\S]*Exchange hashpartitioning\(state, 200\)[\s\S]*functions=\[partial\]/)
  })
  it('joins show SortMergeJoin with sorts and exchanges, or BroadcastHashJoin with a BroadcastExchange', () => {
    expect(plan('o = spark.table("orders")\np = spark.read.csv("/data/products_12mb.csv", header=True)\no.join(p, "product_id").show()')).toMatch(/SortMergeJoin product_id inner[\s\S]*Sort[\s\S]*Exchange hashpartitioning\(200\)/)
    expect(plan('o = spark.table("orders")\np = spark.read.csv("/data/products_12mb.csv", header=True)\no.join(broadcast(p), "product_id").show()')).toMatch(/BroadcastHashJoin product_id inner, BuildRight[\s\S]*BroadcastExchange/)
  })
  it('sorts use range partitioning, AQE wraps the plan, and narrow operators get codegen markers', () => {
    const p = plan('spark.table("orders").filter(col("quantity") > 1).orderBy("state").show()', { ...DEFAULT_CLUSTER, aqe: true })
    expect(p).toMatch(/^AdaptiveSparkPlan/)
    expect(p).toMatch(/Exchange rangepartitioning/)
    expect(p).toMatch(/\*\(1\) Filter/)
  })
})

describe('twin behaviour', () => {
  it('jobs run one after another and tasks never use more slots than cores', () => {
    const r = runScript('o = spark.table("orders")\no.groupBy("state").count().show()\no.groupBy("customer_id").count().count()', { ...DEFAULT_CLUSTER, executors: 3, executorCores: 2 })
    const jobs = r.report.jobs
    for (let i = 1; i < jobs.length; i++) expect(jobs[i].start).toBeGreaterThanOrEqual(jobs[i - 1].end)
    for (const j of jobs) for (const t of j.tasks) expect(t.slot).toBeLessThan(6)
    expect(r.report.totals.tasks).toBe(jobs.flatMap((j) => j.stages).reduce((a, s) => a + s.tasks, 0))
  })
  it('a stage starts only after its parent stages finish', () => {
    const r = runScript('o = spark.table("orders")\np = spark.read.csv("/data/products_12mb.csv", header=True)\no.join(p, "product_id").groupBy("state").count().write.format("noop").save()')
    const job = r.report.jobs.at(-1)!
    for (const s of job.stages) for (const p of s.parents) expect(s.start).toBeGreaterThanOrEqual(job.stages.find((x) => x.id === p)!.end - 1e-9)
  })
  it('union adds partitions; coalesce reduces them without a shuffle', () => {
    const r = runScript('a = spark.read.csv("/data/orders_1gb.csv", header=True)\nprint(a.union(a).rdd.getNumPartitions())\nprint(a.coalesce(2).rdd.getNumPartitions())\nprint(a.repartition(5).rdd.getNumPartitions())')
    expect(r.output.map((o) => o.text)).toEqual(['16', '2', '5'])
    const j = runScript('spark.read.csv("/data/orders_1gb.csv", header=True).coalesce(2).write.format("noop").save()').report.jobs.at(-1)!
    expect(j.stages).toHaveLength(1)
    expect(j.stages[0].tasks).toBe(2)
  })
  it('warns about many small input files, cross joins, big collects and MEMORY_ONLY caches that do not fit', () => {
    expect(runScript('spark.read.parquet("/data/clickstream").count()').report.warnings.some((w) => w.lesson === 13)).toBe(true)
    expect(runScript('d = spark.table("dept")\nd.crossJoin(d).count()').report.warnings.some((w) => /Cross join/.test(w.text))).toBe(true)
    expect(runScript('spark.read.csv("/data/orders_300mb.csv", header=True).collect()').report.warnings.some((w) => w.lesson === 25 && /collect\(\)/.test(w.text))).toBe(true)
    const mem = runScript('from pyspark import StorageLevel\no = spark.read.parquet("/data/clickstream")\no.persist(StorageLevel.MEMORY_ONLY)\no.count()', { ...DEFAULT_CLUSTER, executors: 1, executorMemoryGB: 1 })
    expect(mem.report.warnings.some((w) => /MEMORY_ONLY/.test(w.text))).toBe(true)
    const disk = runScript('o = spark.read.parquet("/data/clickstream")\no.cache()\no.count()', { ...DEFAULT_CLUSTER, executors: 1, executorMemoryGB: 1 })
    expect(disk.report.warnings.some((w) => /MEMORY_AND_DISK spills/.test(w.text))).toBe(true)
  })
  it('suggests caching when the same expensive DataFrame is used twice', () => {
    const r = runScript('agg = spark.table("orders").groupBy("customer_id").count()\nagg.count()\nagg.show()')
    expect(r.report.warnings.some((w) => w.lesson === 14 && /cache\(\)/.test(w.text))).toBe(true)
  })
  it('flags a sort merge join that could have been broadcast', () => {
    const r = runScript('o = spark.table("orders")\np = spark.read.csv("/data/products_12mb.csv", header=True)\no.join(p, "product_id").count()')
    expect(r.report.warnings.some((w) => w.lesson === 15)).toBe(true)
  })
  it('a full outer join cannot broadcast either side', () => {
    expect(runScript('e = spark.table("employee")\nd = spark.table("dept")\ne.join(d, "dept_id", "full").count()').report.joins[0].strategy).toBe('SortMergeJoin')
    expect(runScript('e = spark.table("employee")\nd = spark.table("dept")\ne.join(d, "dept_id", "left").count()').report.joins[0].strategy).toBe('BroadcastHashJoin')
  })
  it('a script with no actions produces no jobs', () => {
    expect(runScript('df = spark.table("orders").filter(col("quantity") > 1)').report.jobs).toEqual([])
  })
  it('warnings are deduplicated', () => {
    const texts = runScript('spark.read.parquet("/data/clickstream").count()\nspark.read.parquet("/data/clickstream").count()').report.warnings.map((w) => w.text)
    expect(new Set(texts).size).toBe(texts.length)
  })
})

describe('datasets', () => {
  it('rows match their declared schema and the generator is deterministic', () => {
    for (const d of datasets()) {
      expect(d.rows.length).toBeGreaterThan(0)
      for (const r of d.rows.slice(0, 50)) expect(Object.keys(r).sort()).toEqual(d.schema.map((f) => f.name).sort())
      expect(d.virtualMB).toBeGreaterThan(0)
    }
    const a = rng(1)
    const b = rng(1)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
  it('employee and dept are exactly the data from lesson 9', () => {
    const emp = datasets().find((d) => d.name === 'employee')!.rows
    for (const e of emp) expect(isGrounded(`(${e.emp_id}, "${e.emp_name}", ${e.dept_id}, ${e.salary}, ${e.manager_id}, ${e.emp_age})`, 9)).toBe(true)
    for (const d of datasets().find((x) => x.name === 'dept')!.rows) expect(isGrounded(`(${d.dept_id}, "${d.dept_name}")`, 9)).toBe(true)
  })
  it('sizes of the course demo files resolve to the same rows', () => {
    expect(findDataset('/data/orders_40mb.csv')!.virtualMB).toBe(40)
    expect(findDataset('orders_2gb.csv')!.virtualMB).toBe(2048)
    expect(findDataset('/data/orders_header_300mb.csv')!.virtualMB).toBe(300)
    expect(findDataset('/data/products.csv')!.name).toBe('products')
    expect(findDataset('employee')!.name).toBe('employee')
    expect(findDataset('/data/nyc_taxi_trips/')!.name).toBe('trips')
    expect(findDataset('/data/unknown')).toBeUndefined()
  })
  it('sample data has the patterns the case studies rely on', () => {
    const tx = datasets().find((d) => d.name === 'transactions')!.rows
    const bursts = new Map<string, number>()
    tx.forEach((t) => bursts.set(`${t.card_id}|${t.txn_hour}`, (bursts.get(`${t.card_id}|${t.txn_hour}`) ?? 0) + 1))
    expect([...bursts.values()].filter((n) => n >= 5).length).toBeGreaterThanOrEqual(3)
    const clicks = datasets().find((d) => d.name === 'clickstream')!.rows
    expect(new Set(clicks.map((c) => c.event_id)).size).toBeLessThan(clicks.length)
  })
})

describe('scenario builder code generation', () => {
  const cols = ['order_id', 'unit_price', 'quantity', 'state', 'order_status']
  it('every step type has a label and generates one line of PySpark', () => {
    for (const k of Object.keys(STEP_LABEL) as Step['k'][]) {
      const line = stepCode(newStep(k, cols))
      expect(line).toMatch(/^df = df\./)
      expect(line.split('\n')).toHaveLength(1)
    }
  })
  it('compute modes, string vs number literals, repartition by column and dedupe subsets', () => {
    const base = newStep('compute', cols) as Extract<Step, { k: 'compute' }>
    expect(stepCode({ ...base, mode: 'subtract' })).toBe('df = df.withColumn("sales", col("unit_price") - col("quantity"))')
    expect(stepCode({ ...base, mode: 'upper', a: 'state', name: 'S' })).toBe('df = df.withColumn("S", upper(col("state")))')
    expect(stepCode({ ...base, mode: 'round', a: 'unit_price', name: 'p' })).toBe('df = df.withColumn("p", round(col("unit_price"), 2))')
    expect(stepCode({ ...base, mode: 'when', a: 'quantity', op: '>=', val: '3', then: 'MANY', other: 'FEW', name: 'g' })).toBe('df = df.withColumn("g", when(col("quantity") >= 3, "MANY").otherwise("FEW"))')
    expect(stepCode({ id: 'x', k: 'filter', col: 'state', op: '!=', val: 'Goa' })).toBe('df = df.filter(col("state") != "Goa")')
    expect(stepCode({ id: 'x', k: 'repartition', n: 4, col: 'state' })).toBe('df = df.repartition(4, "state")')
    expect(stepCode({ id: 'x', k: 'dedupe', cols: ['state'] })).toBe('df = df.dropDuplicates(["state"])')
    expect(stepCode({ id: 'x', k: 'join', dataset: 'dept', on: 'dept_id', how: 'left', broadcast: true })).toBe('df = df.join(broadcast(dept_df), "dept_id", "left")')
    expect(stepCode({ id: 'x', k: 'groupBy', keys: ['state'], aggs: [{ fn: 'count', col: '*', alias: '' }, { fn: 'avg', col: 'quantity', alias: '' }] })).toBe('df = df.groupBy("state").agg(count("*").alias("count_*"), avg("quantity").alias("avg_quantity"))')
  })
  it('sinks and conf lines', () => {
    expect(sinkCode({ k: 'count' })).toBe('df.count()')
    expect(sinkCode({ k: 'write', path: '/x', format: 'noop', mode: 'overwrite', partitionBy: '' })).toBe('df.write.mode("overwrite").format("noop").save()')
    expect(sinkCode({ k: 'write', path: '/x', format: 'parquet', mode: 'append', partitionBy: 'state' })).toBe('df.write.mode("append").partitionBy("state").format("parquet").save("/x")')
    const sc: Scenario = { source: 'trips', steps: [{ id: 'j', k: 'join', dataset: 'customers', on: 'trip_id', how: 'inner', broadcast: false }], sink: { k: 'count' }, aqe: true, shufflePartitions: 12 }
    const code = generate(sc)
    expect(code).toContain('spark.conf.set("spark.sql.adaptive.enabled", True)')
    expect(code).toContain('spark.conf.set("spark.sql.shuffle.partitions", 12)')
    expect(code).toContain(`customers = ${readLine('customers')}`)
    expect(readLine('trips')).toBe('spark.read.parquet("/data/nyc_taxi_trips")')
  })
  it('schemaTrail reports the columns after each step and the step that breaks', () => {
    const sc: Scenario = { ...PRESETS[0].scenario, steps: [...PRESETS[0].scenario.steps, { id: 'bad', k: 'orderBy', col: 'nope', desc: true }] }
    const trail = schemaTrail(sc)
    expect(trail[0].cols).toContain('order_status')
    expect(trail[3].cols).toEqual(['state', 'total_sales'])
    expect(trail.at(-1)!.error).toMatch(/nope/)
  })
  it('step ids are unique', () => {
    expect(new Set(Array.from({ length: 50 }, sid)).size).toBe(50)
  })
})

describe('case grading messages', () => {
  const c = CASES.find((x) => x.id === 'top-states')!
  const ref = runScript(c.solution, clusterFor(c))
  const check = resultMatches(true)
  it('asks for a result variable when there is none', () => {
    expect(check.run(runScript('x = 1'), ref)).toMatch(/named result/)
  })
  it('names the missing columns', () => {
    expect(check.run(runScript('result = spark.table("dept")'), ref)).toMatch(/missing columns: state, total_sales/)
  })
  it('reports a row-count mismatch', () => {
    expect(check.run(runScript(c.solution.replace('.limit(5)', '.limit(3)')), ref)).toMatch(/has 3 rows; the expected answer has 5/)
  })
  it('reports the first differing row when order matters', () => {
    expect(check.run(runScript(c.solution.replace('.desc()', '.asc()')), ref)).toMatch(/Row 1 differs/)
  })
  it('reports a script error instead of comparing', () => {
    expect(check.run(runScript('result = spark.table("nope")'), ref)).toMatch(/AnalysisException on line 1/)
  })
  it('unordered comparison ignores row order but not values', () => {
    const anyOrder = resultMatches(false)
    expect(anyOrder.run(runScript(c.solution.replace('.limit(5))', '.limit(5).orderBy("state"))')), ref)).toBe(true)
    expect(anyOrder.run(runScript(c.solution.replace('"DELIVERED"', '"SHIPPED"')), ref)).toMatch(/don't match/)
  })
  it('grade() turns exceptions inside a check into a failed check', () => {
    const boom: CaseStudy = { ...c, checks: [{ label: 'explodes', run: () => { throw new Error('kaboom') } }] }
    expect(grade(boom, ref)).toEqual([{ label: 'explodes', lesson: undefined, ok: false, detail: 'kaboom' }])
  })
})
