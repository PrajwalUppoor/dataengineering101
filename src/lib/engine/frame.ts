import { findDataset, type Dataset, type FieldType, type Row, type Value } from './data'
import {
  Col,
  EngineError,
  aggregate,
  castValue,
  cmp,
  colExpr,
  colOf,
  compile,
  compileAgg,
  exprName,
  hasAgg,
  hasWin,
  hashValue,
  inferType,
  sortRows,
  unalias,
  type Expr,
  type SField,
  type WinSpec,
} from './expr'

export interface Result {
  fields: SField[]
  rows: Row[]
}
export type PlanOp = 'scan' | 'local' | 'filter' | 'project' | 'aggregate' | 'sort' | 'limit' | 'join' | 'union' | 'distinct' | 'repartition' | 'coalesce' | 'window' | 'cache' | 'setop'
export interface Plan {
  id: number
  op: PlanOp
  detail: string
  children: Plan[]
  run: () => Result
  meta: {
    dataset?: Dataset
    virtualMB?: number
    files?: number
    keyOf?: (r: Row) => string
    keyOfRight?: (r: Row) => string
    numPartitions?: number
    inferSchema?: boolean
    join?: { how: string; hint?: string; keys: string[] }
    storage?: string
    line?: number
  }
}

export interface Callable {
  kind: 'callable'
  name: string
  call: (args: unknown[], kw: Record<string, unknown>) => unknown
}
export const fn = (name: string, call: Callable['call']): Callable => ({ kind: 'callable', name, call })
export interface PyObject {
  attr(name: string): unknown
  repr(): string
}

export interface ActionRecord {
  kind: string
  conf?: Map<string, string>
  plan: Plan
  line: number
  detail: string
  write?: WriteRecord
  collectRows?: number
}
export interface WriteRecord {
  path: string
  format: string
  mode: string
  partitionBy: string[]
  bucketBy?: { n: number; cols: string[] }
  table?: string
}
export type OutputBlock = { kind: 'text' | 'table' | 'error' | 'info'; text: string; line?: number }

let nextId = 1
const memo = (f: () => Result) => {
  let r: Result | undefined
  return () => (r ??= f())
}
const fieldsFrom = (rows: Row[], names: string[], types?: Record<string, FieldType>): SField[] =>
  names.map((n) => ({ name: n, key: n, type: types?.[n] ?? inferType(rows.map((r) => r[n])), quals: [] }))

export class Session implements PyObject {
  conf = new Map<string, string>([
    ['spark.sql.shuffle.partitions', '200'],
    ['spark.sql.adaptive.enabled', 'false'],
    ['spark.sql.autoBroadcastJoinThreshold', '10485760'],
    ['spark.sql.files.maxPartitionBytes', '134217728'],
  ])
  tables = new Map<string, Plan>()
  views = new Map<string, Plan>()
  fs = new Map<string, WriteRecord>()
  actions: ActionRecord[] = []
  output: OutputBlock[] = []
  line = 0
  /** injected by the runner: estimated partitions of a plan, and the physical plan text */
  partitionsOf: (p: Plan) => number = () => 1
  physicalPlan: (p: Plan) => string = () => ''
  sqlExpr: (s: string) => Expr = () => {
    throw new EngineError('SQL expressions are not available')
  }

  print(text: string, kind: OutputBlock['kind'] = 'text') {
    this.output.push({ kind, text, line: this.line })
  }
  repr() {
    return '<SparkSession>'
  }
  attr(name: string): unknown {
    switch (name) {
      case 'read':
        return new Reader(this)
      case 'conf':
        return {
          attr: (n: string) =>
            n === 'set'
              ? fn('set', ([k, v]) => {
                  this.conf.set(String(k), String(v))
                  this.conf.set('__userset:' + String(k), '1')
                  return null
                })
              : n === 'get'
                ? fn('get', ([k]) => this.conf.get(String(k)) ?? null)
                : undefined,
          repr: () => '<RuntimeConfig>',
        } satisfies PyObject
      case 'table':
        return fn('table', ([n]) => this.table(String(n)))
      case 'range':
        return fn('range', (a) => {
          const [start, end, step] = a.length === 1 ? [0, Number(a[0]), 1] : [Number(a[0]), Number(a[1]), Number(a[2] ?? 1)]
          const rows: Row[] = []
          const cap = Math.min(end, start + 2000 * step)
          for (let i = start; i < cap; i += step) rows.push({ id: i })
          return this.local(rows, fieldsFrom(rows, ['id'], { id: 'int' }), Math.max(0.01, ((end - start) / step) * 8e-6), `Range (${start}, ${end}, step=${step})`)
        })
      case 'createDataFrame':
        return fn('createDataFrame', ([data, schema], kw) => this.createDataFrame(data, schema ?? kw.schema))
      case 'sql':
        return fn('sql', () => {
          throw new EngineError('spark.sql() is not available in the playground yet. Use the DataFrame API (filter, groupBy, join ...).', 'NotSupported')
        })
      case 'sparkContext':
        return { attr: (n: string) => (n === 'defaultParallelism' ? Number(this.conf.get('__cores') ?? 4) : undefined), repr: () => '<SparkContext>' } satisfies PyObject
      case 'catalog':
        return { attr: (n: string) => (n === 'isCached' ? fn('isCached', ([t]) => this.tables.get(String(t))?.op === 'cache') : undefined), repr: () => '<Catalog>' } satisfies PyObject
    }
    return undefined
  }

  table(name: string) {
    const p = this.tables.get(name) ?? this.views.get(name)
    if (p) return new DataFrame(this, p)
    const ds = findDataset(name)
    if (ds) return this.scan(ds, { header: true, inferSchema: true })
    throw new EngineError(`[TABLE_OR_VIEW_NOT_FOUND] The table or view \`${name}\` cannot be found.`)
  }

  local(rows: Row[], fields: SField[], mb: number, detail: string) {
    const plan: Plan = { id: nextId++, op: 'local', detail, children: [], run: () => ({ fields, rows }), meta: { virtualMB: mb, files: 1, line: this.line } }
    return new DataFrame(this, plan)
  }

  createDataFrame(data: unknown, schema: unknown) {
    if (!Array.isArray(data)) throw new EngineError('createDataFrame expects a list of tuples', 'TypeError')
    const { names, types } = parseSchemaArg(schema, (data[0] as unknown[])?.length ?? 0)
    const rows = (data as unknown[][]).map((t) => Object.fromEntries(names.map((n, i) => [n, types?.[n] ? castValue((t[i] ?? null) as Value, types[n]) : ((t[i] ?? null) as Value)])))
    return this.local(rows, fieldsFrom(rows, names, types), Math.max(0.001, rows.length * 1e-4), `LocalRelation [${names.join(', ')}]`)
  }

  scan(ds: Dataset, opt: { header?: boolean; inferSchema?: boolean; schema?: unknown; format?: string }) {
    const csv = ds.format === 'csv' && (opt.format ?? 'csv') === 'csv'
    let fields: SField[]
    let rows: Row[]
    if (opt.schema) {
      const { names, types } = parseSchemaArg(opt.schema, ds.schema.length)
      const src = ds.schema.map((f) => f.name)
      rows = ds.rows.map((r) => Object.fromEntries(names.map((n, i) => [n, castValue(r[src[i]] ?? null, types?.[n] ?? 'string')])))
      fields = names.map((n) => ({ name: n, key: n, type: types?.[n] ?? 'string', quals: [] }))
    } else if (csv && !opt.header) {
      // header=false: Spark names columns _c0, _c1 ...
      rows = ds.rows.map((r) => Object.fromEntries(ds.schema.map((f, i) => [`_c${i}`, opt.inferSchema ? r[f.name] : r[f.name] === null ? null : String(r[f.name])])))
      fields = ds.schema.map((f, i) => ({ name: `_c${i}`, key: `_c${i}`, type: opt.inferSchema ? f.type : 'string', quals: [] }))
    } else if (csv && !opt.inferSchema) {
      rows = ds.rows.map((r) => Object.fromEntries(ds.schema.map((f) => [f.name, r[f.name] === null ? null : String(r[f.name])])))
      fields = ds.schema.map((f) => ({ name: f.name, key: f.name, type: 'string', quals: [] }))
    } else {
      rows = ds.rows
      fields = ds.schema.map((f) => ({ name: f.name, key: f.name, type: f.type, quals: [] }))
    }
    const plan: Plan = { id: nextId++, op: 'scan', detail: `FileScan ${ds.format} ${ds.path}`, children: [], run: () => ({ fields, rows }), meta: { dataset: ds, virtualMB: ds.virtualMB, files: ds.files, line: this.line } }
    return new DataFrame(this, plan)
  }
}

function parseSchemaArg(schema: unknown, width: number): { names: string[]; types?: Record<string, FieldType> } {
  const norm = (t: string): FieldType => {
    const x = t.toLowerCase().replace(/type$/, '').replace(/\(\)$/, '')
    if (['int', 'integer', 'long', 'bigint', 'short'].includes(x)) return 'int'
    if (['double', 'float', 'decimal'].includes(x)) return 'double'
    if (['bool', 'boolean'].includes(x)) return 'boolean'
    if (['date', 'timestamp'].includes(x)) return 'date'
    return 'string'
  }
  if (typeof schema === 'string') {
    const parts = schema.split(',').map((p) => p.trim()).filter(Boolean)
    const names: string[] = []
    const types: Record<string, FieldType> = {}
    for (const p of parts) {
      const [n, t] = p.split(/\s+/)
      names.push(n)
      types[n] = norm(t ?? 'string')
    }
    return { names, types }
  }
  if (Array.isArray(schema)) {
    if (schema.every((s) => typeof s === 'string')) return { names: schema as string[] }
    // StructType([StructField(...)]) is represented as a list of {name,type}
    const names = (schema as { name: string }[]).map((s) => s.name)
    const types = Object.fromEntries((schema as { name: string; type: string }[]).map((s) => [s.name, norm(s.type)]))
    return { names, types }
  }
  if (schema && typeof schema === 'object' && 'fields' in (schema as object)) return parseSchemaArg((schema as { fields: unknown[] }).fields, width)
  return { names: Array.from({ length: width }, (_, i) => `_${i + 1}`) }
}

/* ---------- reader ---------- */
export class Reader implements PyObject {
  private o: Record<string, unknown> = {}
  private fmt = 'csv'
  constructor(private s: Session) {}
  repr() {
    return '<DataFrameReader>'
  }
  private load(path: unknown) {
    const ds = findDataset(String(path))
    if (!ds) throw new EngineError(`[PATH_NOT_FOUND] Path does not exist: ${String(path)}. Try one of the lab datasets, e.g. "/data/orders_1gb.csv".`)
    const t = (v: unknown) => v === true || String(v).toLowerCase() === 'true'
    const infer = this.fmt === 'csv' && t(this.o.inferSchema) && !this.o.schema
    const df = this.s.scan(ds, { header: this.fmt !== 'csv' || t(this.o.header), inferSchema: this.fmt !== 'csv' || t(this.o.inferSchema), schema: this.o.schema, format: this.fmt })
    if (infer) {
      df.plan.meta.inferSchema = true
      this.s.actions.push({ kind: 'inferSchema', plan: df.plan, line: this.s.line, detail: 'csv inferSchema (reads the file to guess types)' })
    }
    return df
  }
  attr(name: string): unknown {
    switch (name) {
      case 'format':
        return fn('format', ([f]) => ((this.fmt = String(f)), this))
      case 'option':
        return fn('option', ([k, v]) => ((this.o[String(k)] = v), this))
      case 'options':
        return fn('options', (_a, kw) => (Object.assign(this.o, kw), this))
      case 'schema':
        return fn('schema', ([s]) => ((this.o.schema = s), this))
      case 'load':
        return fn('load', ([p], kw) => (Object.assign(this.o, kw), this.load(p ?? kw.path)))
      case 'csv':
      case 'json':
      case 'parquet':
      case 'orc':
        return fn(name, ([p], kw) => {
          this.fmt = name
          Object.assign(this.o, kw)
          return this.load(p ?? kw.path)
        })
      case 'table':
        return fn('table', ([n]) => this.s.table(String(n)))
    }
    return undefined
  }
}

/* ---------- DataFrame ---------- */
const flat = (args: unknown[]): unknown[] => args.flatMap((a) => (Array.isArray(a) ? a : [a]))

export class DataFrame implements PyObject {
  alias_?: string
  constructor(
    public s: Session,
    public plan: Plan,
  ) {}
  repr() {
    const f = this.plan.run().fields
    return `DataFrame[${f.map((x) => `${x.name}: ${x.type}`).join(', ')}]`
  }
  get fields() {
    return this.plan.run().fields
  }

  private derive(op: PlanOp, detail: string, children: Plan[], run: () => Result, meta: Plan['meta'] = {}) {
    // analysis happens eagerly (like Catalyst's Analysis stage), execution stays lazy
    const r = memo(run)
    r()
    return new DataFrame(this.s, { id: nextId++, op, detail, children, run: r, meta: { ...meta, line: this.s.line } })
  }

  select(cols: unknown[]): DataFrame {
    const exprs = flat(cols).map((c) => colOf(c).e)
    if (exprs.some(hasWin)) {
      let df: DataFrame = this
      const names = exprs.map((e) => exprName(e))
      exprs.forEach((e, i) => {
        if (hasWin(e)) df = df.withColumn(names[i], new Col(unalias(e)))
      })
      return df.select(exprs.map((e, i) => (hasWin(e) ? names[i] : new Col(e))))
    }
    if (exprs.some(hasAgg)) return this.groupByExprs([]).agg(exprs.map((e) => new Col(e)))
    const fields = this.fields
    const out: { f: SField; ev: (r: Row) => Value }[] = []
    for (const e of exprs) {
      if (e.k === 'star') {
        fields.forEach((f) => out.push({ f, ev: (r) => r[f.key] ?? null }))
        continue
      }
      const ev = compile(e, fields)
      const inner = unalias(e)
      const src = inner.k === 'col' ? fields.find((f) => f.name === inner.name && (!inner.qual || f.quals.includes(inner.qual))) : undefined
      const name = exprName(e)
      out.push({ f: { name, key: src && e.k !== 'alias' ? src.key : name, type: src?.type ?? 'string', quals: src && e.k !== 'alias' ? src.quals : [] }, ev })
    }
    // make keys unique
    const seen = new Set<string>()
    out.forEach((o) => {
      let k = o.f.key
      while (seen.has(k)) k += "'"
      seen.add(k)
      o.f = { ...o.f, key: k }
    })
    const parent = this.plan
    return this.derive('project', `Project [${out.map((o) => o.f.name).join(', ')}]`, [parent], () => {
      const src = parent.run()
      const rows = src.rows.map((r) => Object.fromEntries(out.map((o) => [o.f.key, o.ev(r)])))
      return { fields: out.map((o) => (o.f.type === 'string' && !src.fields.some((f) => f.key === o.f.key) ? { ...o.f, type: inferType(rows.map((r) => r[o.f.key])) } : o.f)), rows }
    })
  }

  withColumn(name: string, c: unknown): DataFrame {
    const e = unalias(colOf(c).e)
    if (e.k === 'win') return this.window(name, e)
    const fields = this.fields
    const ev = compile(e, fields)
    const exists = fields.find((f) => f.name === name)
    const key = exists?.key ?? name
    const parent = this.plan
    return this.derive('project', `Project [*, ${exprName(e)} AS ${name}]`, [parent], () => {
      const src = parent.run()
      const rows = src.rows.map((r) => ({ ...r, [key]: ev(r) }))
      const t = inferType(rows.map((r) => r[key]))
      const f: SField = { name, key, type: t, quals: [] }
      return { fields: exists ? src.fields.map((x) => (x.key === key ? f : x)) : [...src.fields, f], rows }
    })
  }

  private window(name: string, w: Extract<Expr, { k: 'win' }>): DataFrame {
    const fields = this.fields
    const pk = w.spec.partitionBy.map((e) => compile(e, fields))
    const ok = w.spec.orderBy.map((e) => ({ f: compile(e, fields), dir: (e.k === 'sort' ? e.dir : 'asc') as 'asc' | 'desc' }))
    const arg = w.arg ? compile(w.arg, fields) : null
    const aggArg = w.agg?.arg ? compile(w.agg.arg, fields) : null
    const parent = this.plan
    const keyOf = (r: Row) => pk.map((k) => String(k(r))).join('|')
    return this.derive(
      'window',
      `Window [${exprName(w)} AS ${name}], partitionBy [${w.spec.partitionBy.map(exprName).join(', ')}]`,
      [parent],
      () => {
        const src = parent.run()
        const groups = new Map<string, Row[]>()
        src.rows.forEach((r) => {
          const k = keyOf(r)
          groups.set(k, [...(groups.get(k) ?? []), r])
        })
        const out: Row[] = []
        for (const g of groups.values()) {
          const sorted = ok.length ? sortRows(g, ok) : g
          let rank = 0
          let dense = 0
          sorted.forEach((r, i) => {
            const same = i > 0 && ok.every((o) => cmp(o.f(r), o.f(sorted[i - 1])) === 0)
            if (!same) {
              rank = i + 1
              dense++
            }
            let v: Value = null
            if (w.fn === 'row_number') v = i + 1
            else if (w.fn === 'rank') v = rank
            else if (w.fn === 'dense_rank') v = dense
            else if (w.fn === 'lag') v = i - (w.offset ?? 1) >= 0 ? arg!(sorted[i - (w.offset ?? 1)]) : null
            else if (w.fn === 'lead') v = i + (w.offset ?? 1) < sorted.length ? arg!(sorted[i + (w.offset ?? 1)]) : null
            else if (w.agg) {
              // default frame: with orderBy → ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW; without → whole partition
              const frame = ok.length && w.spec.frame !== 'whole' ? sorted.slice(0, i + 1) : sorted
              v = aggregate(w.agg.fn, frame.map((x) => (aggArg ? aggArg(x) : 1)), !!w.agg.star)
            }
            out.push({ ...r, [name]: v })
          })
        }
        return { fields: [...src.fields.filter((f) => f.name !== name), { name, key: name, type: inferType(out.map((r) => r[name])), quals: [] }], rows: out }
      },
      { keyOf },
    )
  }

  filter(cond: unknown): DataFrame {
    const e = typeof cond === 'string' ? this.s.sqlExpr(cond) : colOf(cond).e
    const ev = compile(e, this.fields)
    const parent = this.plan
    return this.derive('filter', `Filter ${exprName(e)}`, [parent], () => {
      const src = parent.run()
      return { fields: src.fields, rows: src.rows.filter((r) => ev(r) === true) }
    })
  }

  drop(cols: unknown[]): DataFrame {
    const names = new Set(flat(cols).map((c) => (c instanceof Col && c.e.k === 'col' ? c.e.name : String(c))))
    return this.select(this.fields.filter((f) => !names.has(f.name)).map((f) => new Col({ k: 'col', name: f.name, qual: f.quals[0] })))
  }

  withColumnRenamed(a: string, b: string): DataFrame {
    const parent = this.plan
    return this.derive('project', `Project [${a} AS ${b}]`, [parent], () => {
      const src = parent.run()
      return { fields: src.fields.map((f) => (f.name === a ? { ...f, name: b } : f)), rows: src.rows }
    })
  }

  groupByExprs(keys: Expr[]) {
    return new Grouped(this, keys)
  }

  orderBy(cols: unknown[], kw: Record<string, unknown>): DataFrame {
    const asc = kw.ascending
    const exprs = flat(cols).map((c, i) => {
      const e = colOf(c).e
      if (e.k === 'sort') return e
      const a = Array.isArray(asc) ? asc[i] : asc
      return { k: 'sort', e, dir: a === false || a === 0 ? 'desc' : 'asc' } as Extract<Expr, { k: 'sort' }>
    })
    const fields = this.fields
    const keys = exprs.map((e) => ({ f: compile(e.e, fields), dir: e.dir }))
    const parent = this.plan
    return this.derive('sort', `Sort [${exprs.map(exprName).join(', ')}], true`, [parent], () => {
      const src = parent.run()
      return { fields: src.fields, rows: sortRows(src.rows, keys) }
    }, { keyOf: (r) => String(keys[0]?.f(r)) })
  }

  limit(n: number): DataFrame {
    const parent = this.plan
    return this.derive('limit', `GlobalLimit ${n}`, [parent], () => {
      const src = parent.run()
      return { fields: src.fields, rows: src.rows.slice(0, n) }
    })
  }

  distinct(cols?: string[]): DataFrame {
    const parent = this.plan
    const fields = this.fields
    const keyFields = cols?.length ? cols.map((c) => fields.find((f) => f.name === c) ?? (() => { throw new EngineError(`[UNRESOLVED_COLUMN] \`${c}\` cannot be resolved.`) })()) : fields
    const keyOf = (r: Row) => keyFields.map((f) => String(r[f.key])).join('\u0001')
    return this.derive(cols ? 'distinct' : 'distinct', cols ? `Deduplicate [${cols.join(', ')}]` : 'Distinct', [parent], () => {
      const src = parent.run()
      const seen = new Set<string>()
      return { fields: src.fields, rows: src.rows.filter((r) => (seen.has(keyOf(r)) ? false : (seen.add(keyOf(r)), true))) }
    }, { keyOf })
  }

  join(other: DataFrame, on: unknown, how = 'inner', hint?: string): DataFrame {
    how = how.toLowerCase().replace('outer', '').replace(/_$/, '').replace('leftsemi', 'left_semi').replace('leftanti', 'left_anti') || 'full'
    if (how === 'left_outer') how = 'left'
    const valid = ['inner', 'left', 'right', 'full', 'left_semi', 'semi', 'left_anti', 'anti', 'cross']
    if (!valid.includes(how)) throw new EngineError(`Unsupported join type '${how}'. Supported: inner, left, right, full, left_semi, left_anti, cross`)
    if (how === 'semi') how = 'left_semi'
    if (how === 'anti') how = 'left_anti'
    const L = this.plan
    const R = other.plan
    const lf = this.fields.map((f) => ({ ...f, quals: [...f.quals, ...(this.alias_ ? [this.alias_] : []), `#${L.id}`] }))
    const rf0 = other.fields.map((f) => ({ ...f, quals: [...f.quals, ...(other.alias_ ? [other.alias_] : []), `#${R.id}`] }))
    const usedKeys = new Set(lf.map((f) => f.key))
    const rf = rf0.map((f) => {
      let k = f.key
      while (usedKeys.has(k)) k += '#r'
      usedKeys.add(k)
      return { ...f, key: k }
    })
    const rKeyMap = new Map(rf0.map((f, i) => [f.key, rf[i].key]))
    const remap = (r: Row) => Object.fromEntries(Object.entries(r).map(([k, v]) => [rKeyMap.get(k) ?? k, v]))
    let usingCols: string[] = []
    let cond: ((l: Row, r: Row) => boolean) | null = null
    let keyL: (r: Row) => string = () => ''
    let keyR: (r: Row) => string = () => ''
    if (how !== 'cross' && on !== undefined && on !== null) {
      if (typeof on === 'string' || (Array.isArray(on) && on.every((x) => typeof x === 'string'))) {
        usingCols = typeof on === 'string' ? [on] : (on as string[])
        const lk = usingCols.map((c) => resolveIn(lf, c))
        const rk = usingCols.map((c) => resolveIn(rf, c))
        keyL = (r) => lk.map((f) => String(r[f.key])).join('|')
        keyR = (r) => rk.map((f) => String(r[f.key])).join('|')
        cond = (l, r) => lk.every((f, i) => l[f.key] !== null && cmp(l[f.key], r[rk[i].key]) === 0)
      } else {
        const e = colOf(on).e
        const both = [...lf, ...rf]
        const ev = compile(e, both)
        cond = (l, r) => ev({ ...l, ...r }) === true
        const eqCols = equiCols(e)
        keyL = (r) => eqCols.map((c) => String(r[tryResolve(lf, c)?.key ?? ''])).join('|')
        keyR = (r) => eqCols.map((c) => String(r[tryResolve(rf, c)?.key ?? ''])).join('|')
      }
    }
    const outFields: SField[] =
      how === 'left_semi' || how === 'left_anti' ? lf : usingCols.length ? [...lf, ...rf.filter((f) => !usingCols.includes(f.name))] : [...lf, ...rf]
    const detail = `Join ${how === 'left_semi' ? 'LeftSemi' : how === 'left_anti' ? 'LeftAnti' : how[0].toUpperCase() + how.slice(1)}${usingCols.length ? ` USING [${usingCols.join(', ')}]` : on ? `, ${exprName(colOf(on).e)}` : ''}`
    return this.derive(
      'join',
      detail,
      [L, R],
      () => {
        const lr = L.run().rows
        const rr = R.run().rows.map(remap)
        const out: Row[] = []
        const nullR = Object.fromEntries(rf.map((f) => [f.key, null]))
        const nullL = Object.fromEntries(lf.map((f) => [f.key, null]))
        const matchedR = new Set<number>()
        for (const l of lr) {
          let any = false
          rr.forEach((r, j) => {
            if (how === 'cross' || (cond && cond(l, r))) {
              any = true
              matchedR.add(j)
              if (how !== 'left_semi' && how !== 'left_anti') out.push(mergeUsing({ ...l, ...r }, usingCols, lf, rf, l, r))
            }
          })
          if (how === 'left_semi' && any) out.push(l)
          if (how === 'left_anti' && !any) out.push(l)
          if (!any && (how === 'left' || how === 'full')) out.push({ ...l, ...nullR })
        }
        if (how === 'right' || how === 'full') rr.forEach((r, j) => !matchedR.has(j) && out.push(mergeUsing({ ...nullL, ...r }, usingCols, lf, rf, nullL, r)))
        return { fields: outFields, rows: out }
      },
      { join: { how, hint, keys: usingCols }, keyOf: keyL },
    ).withMeta({ keyOfRight: keyR })
  }

  withMeta(extra: Record<string, unknown>) {
    Object.assign(this.plan.meta, extra)
    return this
  }

  setop(other: DataFrame, kind: 'union' | 'unionByName' | 'intersect' | 'subtract' | 'exceptAll'): DataFrame {
    const a = this.fields
    const b = other.fields
    if (a.length !== b.length) throw new EngineError(`[NUM_COLUMNS_MISMATCH] ${kind.toUpperCase()} can only be performed on inputs with the same number of columns, but the first input has ${a.length} columns and the second input has ${b.length} columns.`)
    if (kind === 'unionByName') {
      const missing = a.filter((f) => !b.some((g) => g.name === f.name))
      if (missing.length) throw new EngineError(`[UNRESOLVED_COLUMN] Cannot resolve column name "${missing[0].name}" among (${b.map((f) => f.name).join(', ')})`)
    }
    const L = this.plan
    const R = other.plan
    const toLeft = (r: Row) => Object.fromEntries(a.map((f, i) => [f.key, kind === 'unionByName' ? r[b.find((g) => g.name === f.name)!.key] : r[b[i].key]]))
    const sig = (r: Row) => a.map((f) => String(r[f.key])).join('\u0001')
    const wide = kind === 'intersect' || kind === 'subtract' || kind === 'exceptAll'
    return this.derive(wide ? 'setop' : 'union', kind === 'unionByName' ? 'Union (by name)' : kind[0].toUpperCase() + kind.slice(1), [L, R], () => {
      const lr = L.run().rows
      const rr = R.run().rows.map(toLeft)
      if (kind === 'union' || kind === 'unionByName') return { fields: a, rows: [...lr, ...rr] }
      const rs = new Map<string, number>()
      rr.forEach((r) => rs.set(sig(r), (rs.get(sig(r)) ?? 0) + 1))
      if (kind === 'intersect') {
        const seen = new Set<string>()
        return { fields: a, rows: lr.filter((r) => rs.has(sig(r)) && !seen.has(sig(r)) && (seen.add(sig(r)), true)) }
      }
      if (kind === 'subtract') {
        const seen = new Set<string>()
        return { fields: a, rows: lr.filter((r) => !rs.has(sig(r)) && !seen.has(sig(r)) && (seen.add(sig(r)), true)) }
      }
      return { fields: a, rows: lr.filter((r) => { const c = rs.get(sig(r)) ?? 0; if (c > 0) { rs.set(sig(r), c - 1); return false } return true }) }
    }, wide ? { keyOf: sig } : {})
  }

  repartition(n: number | undefined, cols: unknown[]): DataFrame {
    const parent = this.plan
    const keyCols = flat(cols).map((c) => colOf(c).e)
    const fields = this.fields
    const evs = keyCols.map((e) => compile(e, fields))
    return this.derive('repartition', `Repartition${keyCols.length ? 'ByExpression [' + keyCols.map(exprName).join(', ') + ']' : ''}, ${n ?? 'spark.sql.shuffle.partitions'}`, [parent], () => parent.run(), {
      numPartitions: n,
      keyOf: evs.length ? (r) => evs.map((f) => String(f(r))).join('|') : undefined,
    })
  }

  coalesce(n: number): DataFrame {
    const parent = this.plan
    return this.derive('coalesce', `Coalesce ${n}`, [parent], () => parent.run(), { numPartitions: n })
  }

  persist(level: string): DataFrame {
    // cache() marks this plan; later actions reuse it. Returns the same DataFrame like Spark.
    const p = this.plan
    const cached: Plan = { ...p, id: nextId++, op: 'cache', detail: `InMemoryRelation [${level}]`, children: [p], meta: { ...p.meta, storage: level, line: this.s.line } }
    this.plan = cached
    return this
  }

  attr(name: string): unknown {
    const fields = this.fields
    const self = this
    switch (name) {
      case 'select':
        return fn('select', (a) => self.select(a))
      case 'filter':
      case 'where':
        return fn(name, ([c]) => self.filter(c))
      case 'withColumn':
        return fn('withColumn', ([n, c]) => self.withColumn(String(n), c))
      case 'withColumnRenamed':
        return fn('withColumnRenamed', ([a, b]) => self.withColumnRenamed(String(a), String(b)))
      case 'drop':
        return fn('drop', (a) => self.drop(a))
      case 'groupBy':
      case 'groupby':
        return fn('groupBy', (a) => self.groupByExprs(flat(a).map((c) => colOf(c).e)))
      case 'agg':
        return fn('agg', (a) => self.groupByExprs([]).agg(a))
      case 'orderBy':
      case 'sort':
        return fn(name, (a, kw) => self.orderBy(a, kw))
      case 'limit':
        return fn('limit', ([n]) => self.limit(Number(n)))
      case 'distinct':
        return fn('distinct', () => self.distinct())
      case 'dropDuplicates':
      case 'drop_duplicates':
        return fn(name, ([c]) => self.distinct(c ? (flat([c]) as string[]) : undefined))
      case 'join':
        return fn('join', ([o, on, how], kw) => {
          if (!(o instanceof DataFrame)) throw new EngineError('join() expects a DataFrame', 'TypeError')
          return self.join(o, on ?? kw.on, String(how ?? kw.how ?? 'inner'), o.hint_)
        })
      case 'crossJoin':
        return fn('crossJoin', ([o]) => self.join(o as DataFrame, null, 'cross'))
      case 'union':
      case 'unionAll':
        return fn(name, ([o]) => self.setop(o as DataFrame, 'union'))
      case 'unionByName':
        return fn(name, ([o]) => self.setop(o as DataFrame, 'unionByName'))
      case 'intersect':
        return fn(name, ([o]) => self.setop(o as DataFrame, 'intersect'))
      case 'subtract':
        return fn(name, ([o]) => self.setop(o as DataFrame, 'subtract'))
      case 'exceptAll':
        return fn(name, ([o]) => self.setop(o as DataFrame, 'exceptAll'))
      case 'repartition':
        return fn('repartition', (a) => (typeof a[0] === 'number' ? self.repartition(a[0], a.slice(1)) : self.repartition(undefined, a)))
      case 'coalesce':
        return fn('coalesce', ([n]) => self.coalesce(Number(n)))
      case 'cache':
        return fn('cache', () => self.persist('MEMORY_AND_DISK'))
      case 'persist':
        return fn('persist', ([l]) => self.persist(String(l ?? 'MEMORY_AND_DISK')))
      case 'unpersist':
        return fn('unpersist', () => {
          if (self.plan.op === 'cache') self.plan = self.plan.children[0]
          return self
        })
      case 'alias':
        return fn('alias', ([a]) => {
          const d = new DataFrame(self.s, self.plan)
          d.alias_ = String(a)
          return d
        })
      case 'hint':
        return fn('hint', ([h]) => {
          const d = new DataFrame(self.s, self.plan)
          d.hint_ = String(h)
          return d
        })
      case 'createOrReplaceTempView':
      case 'createTempView':
        return fn(name, ([n]) => (self.s.views.set(String(n), self.plan), null))
      case 'columns':
        return fields.map((f) => f.name)
      case 'dtypes':
        return fields.map((f) => [f.name, f.type])
      case 'write':
        return new Writer(self)
      case 'rdd':
        return { attr: (n: string) => (n === 'getNumPartitions' ? fn('getNumPartitions', () => self.s.partitionsOf(self.plan)) : undefined), repr: () => '<RDD>' } satisfies PyObject
      // actions
      case 'show':
        return fn('show', ([n, t], kw) => self.action('show', () => self.s.print(formatShow(self.plan.run(), Number(n ?? kw.n ?? 20), (t ?? kw.truncate) !== false), 'table'), `show(${n ?? 20})`))
      case 'count':
        return fn('count', () => self.action('count', () => self.plan.run().rows.length, 'count()'))
      case 'collect':
        return fn('collect', () => self.action('collect', () => self.plan.run().rows.map((r) => new PyRow(r, self.plan.run().fields)), 'collect()'))
      case 'take':
      case 'head':
        return fn(name, ([n]) => self.action(name, () => self.plan.run().rows.slice(0, Number(n ?? 1)).map((r) => new PyRow(r, self.plan.run().fields)), `${name}(${n ?? 1})`))
      case 'first':
        return fn('first', () => self.action('first', () => { const r = self.plan.run(); return r.rows[0] ? new PyRow(r.rows[0], r.fields) : null }, 'first()'))
      case 'printSchema':
        return fn('printSchema', () => (self.s.print(formatSchema(fields)), null))
      case 'explain':
        return fn('explain', ([ext]) => (self.s.print(explain(self.plan, !!ext, self.s.physicalPlan(self.plan))), null))
      case 'toPandas':
        return fn('toPandas', () => self.action('collect', () => (self.s.print(formatShow(self.plan.run(), 1000, false), 'table'), null), 'toPandas()'))
    }
    const f = fields.find((x) => x.name === name)
    if (f) return new Col({ k: 'col', name, qual: `#${this.plan.id}` })
    return undefined
  }
  hint_?: string

  /** df["col"] */
  index(key: unknown) {
    if (typeof key === 'string') {
      resolveIn(this.fields, key)
      return new Col({ k: 'col', name: key, qual: `#${this.plan.id}` })
    }
    throw new EngineError('DataFrame indexing expects a column name', 'TypeError')
  }

  action<T>(kind: string, run: () => T, detail: string, write?: WriteRecord): T {
    this.s.actions.push({ kind, conf: new Map(this.s.conf), plan: this.plan, line: this.s.line, detail, write, collectRows: kind === 'collect' ? this.plan.run().rows.length : undefined })
    return run()
  }
}

function resolveIn(fields: SField[], c: string) {
  const e = colExpr(c)
  if (e.k !== 'col') throw new EngineError(`Bad column ${c}`)
  const m = fields.filter((f) => f.name === e.name && (!e.qual || f.quals.includes(e.qual)))
  if (!m.length) throw new EngineError(`[UNRESOLVED_COLUMN] A column with name \`${c}\` cannot be resolved. Did you mean one of: [${fields.map((f) => '`' + f.name + '`').join(', ')}]?`)
  return m[0]
}
function tryResolve(fields: SField[], e: Extract<Expr, { k: 'col' }>) {
  return fields.find((f) => f.name === e.name && (!e.qual || f.quals.includes(e.qual)))
}
function equiCols(e: Expr): Extract<Expr, { k: 'col' }>[] {
  if (e.k === 'bin' && e.op === '==' && e.l.k === 'col') return [e.l]
  if (e.k === 'bin' && (e.op === '&' || e.op === 'and')) return [...equiCols(e.l), ...equiCols(e.r)]
  return []
}
function mergeUsing(row: Row, using: string[], lf: SField[], rf: SField[], l: Row, r: Row): Row {
  if (!using.length) return row
  const out = { ...row }
  for (const c of using) {
    const lk = lf.find((f) => f.name === c)!.key
    const rk = rf.find((f) => f.name === c)!.key
    out[lk] = l[lk] ?? r[rk] ?? null
  }
  return out
}

export class PyRow implements PyObject {
  constructor(
    public r: Row,
    public fields: SField[],
  ) {}
  attr(n: string) {
    const f = this.fields.find((x) => x.name === n)
    return f ? this.r[f.key] : undefined
  }
  index(k: unknown) {
    if (typeof k === 'number') return this.r[this.fields[k]?.key] ?? null
    return this.attr(String(k)) ?? null
  }
  repr() {
    return `Row(${this.fields.map((f) => `${f.name}=${typeof this.r[f.key] === 'string' ? `'${this.r[f.key]}'` : this.r[f.key]}`).join(', ')})`
  }
}

/* ---------- grouped data ---------- */
export class Grouped implements PyObject {
  constructor(
    private df: DataFrame,
    private keys: Expr[],
  ) {}
  repr() {
    return '<GroupedData>'
  }
  agg(cols: unknown[]): DataFrame {
    const fields = this.df.fields
    const aggs = flat(cols).map((c) => colOf(c).e)
    aggs.forEach((a) => {
      if (!hasAgg(a)) throw new EngineError(`[MISSING_AGGREGATION] ${exprName(a)} is not an aggregate function. Wrap it in sum(), count(), avg(), min() or max().`)
    })
    const kev = this.keys.map((k) => compile(k, fields))
    const aev = aggs.map((a) => compileAgg(a, fields))
    const keyFields: SField[] = this.keys.map((k) => {
      const inner = unalias(k)
      const src = inner.k === 'col' ? fields.find((f) => f.name === inner.name) : undefined
      return { name: exprName(k), key: exprName(k), type: src?.type ?? 'string', quals: [] }
    })
    const aggNames = aggs.map((a) => exprName(a))
    const parent = this.df.plan
    const keyOf = (r: Row) => kev.map((k) => String(k(r))).join('|')
    const detail = `Aggregate [${this.keys.map(exprName).join(', ')}], [${[...keyFields.map((f) => f.name), ...aggNames].join(', ')}]`
    const derived = new DataFrame(this.df.s, {
      id: nextId++,
      op: 'aggregate',
      detail,
      children: [parent],
      run: memo(() => {
        const src = parent.run()
        const groups = new Map<string, Row[]>()
        src.rows.forEach((r) => {
          const k = keyOf(r)
          groups.set(k, [...(groups.get(k) ?? []), r])
        })
        if (!this.keys.length && !groups.size) groups.set('', [])
        const rows = [...groups.values()].map((g) => ({
          ...Object.fromEntries(keyFields.map((f, i) => [f.key, g.length ? kev[i](g[0]) : null])),
          ...Object.fromEntries(aggNames.map((n, i) => [n, aev[i](g)])),
        }))
        return { fields: [...keyFields, ...aggNames.map((n) => ({ name: n, key: n, type: inferType(rows.map((r) => r[n])), quals: [] }))], rows }
      }),
      meta: { keyOf, line: this.df.s.line },
    })
    derived.plan.run()
    return derived
  }
  attr(name: string): unknown {
    switch (name) {
      case 'agg':
        return fn('agg', (a) => this.agg(a))
      case 'count':
        return fn('count', () => this.agg([new Col({ k: 'alias', name: 'count', e: { k: 'agg', fn: 'count', star: true } })]))
      case 'sum':
      case 'avg':
      case 'mean':
      case 'min':
      case 'max':
        return fn(name, (a) => this.agg(flat(a).map((c) => new Col({ k: 'agg', fn: name === 'mean' ? 'avg' : (name as 'sum'), arg: colOf(c).e }))))
    }
    return undefined
  }
}

/* ---------- writer ---------- */
export class Writer implements PyObject {
  private rec: WriteRecord = { path: '', format: 'parquet', mode: 'error', partitionBy: [] }
  constructor(private df: DataFrame) {}
  repr() {
    return '<DataFrameWriter>'
  }
  private save(path: string | undefined, table?: string) {
    const s = this.df.s
    const p = path ?? (table ? `/spark-warehouse/${table}` : this.rec.format === 'noop' ? '(noop)' : '')
    if (!p) throw new EngineError('save() needs a path (or use format("noop"))')
    const exists = s.fs.has(p) || !!findDataset(p) || (table && s.tables.has(table))
    if (exists && this.rec.mode === 'error' && this.rec.format !== 'noop') throw new EngineError(`[PATH_ALREADY_EXISTS] Path ${p} already exists. Set mode as "overwrite" to overwrite the existing path.`)
    if (exists && this.rec.mode === 'ignore') {
      s.print(`Write skipped: ${p} exists and mode is ignore`, 'info')
      return null
    }
    for (const c of this.rec.partitionBy) resolveIn(this.df.fields, c)
    const rec = { ...this.rec, path: p, table }
    this.df.action(this.rec.format === 'noop' ? 'write (noop)' : 'write', () => {
      if (this.rec.format !== 'noop') s.fs.set(p, rec)
      if (table) s.tables.set(table, this.df.plan)
    }, `write.${this.rec.format}(${p})`, rec)
    return null
  }
  attr(name: string): unknown {
    switch (name) {
      case 'mode':
        return fn('mode', ([m]) => ((this.rec.mode = String(m).toLowerCase() === 'errorifexists' ? 'error' : String(m).toLowerCase()), this))
      case 'format':
        return fn('format', ([f]) => ((this.rec.format = String(f)), this))
      case 'option':
      case 'options':
        return fn(name, () => this)
      case 'partitionBy':
        return fn('partitionBy', (a) => ((this.rec.partitionBy = flat(a).map(String)), this))
      case 'bucketBy':
        return fn('bucketBy', ([n, ...c]) => ((this.rec.bucketBy = { n: Number(n), cols: flat(c).map(String) }), this))
      case 'sortBy':
        return fn('sortBy', () => this)
      case 'save':
        return fn('save', ([p], kw) => this.save((p ?? kw.path) as string | undefined))
      case 'parquet':
      case 'csv':
      case 'json':
      case 'orc':
        return fn(name, ([p]) => ((this.rec.format = name), this.save(String(p))))
      case 'saveAsTable':
        return fn('saveAsTable', ([t]) => this.save(undefined, String(t)))
      case 'insertInto':
        return fn('insertInto', ([t]) => ((this.rec.mode = 'append'), this.save(undefined, String(t))))
    }
    return undefined
  }
}

/* ---------- output formatting ---------- */
export function fmtValue(v: Value): string {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e4) / 1e4)
  return String(v)
}
export function formatShow(res: Result, n = 20, truncate = true) {
  const cols = res.fields
  const rows = res.rows.slice(0, n).map((r) => cols.map((f) => {
    const s = fmtValue(r[f.key])
    return truncate && s.length > 20 ? s.slice(0, 17) + '...' : s
  }))
  const w = cols.map((f, i) => Math.max(3, f.name.length, ...rows.map((r) => r[i].length))) // Spark's minimum column width is 3
  const line = '+' + w.map((x) => '-'.repeat(x)).join('+') + '+'
  const fmt = (cells: string[]) => '|' + cells.map((c, i) => (truncate ? c.padStart(w[i]) : c.padEnd(w[i]))).join('|') + '|'
  const out = [line, fmt(cols.map((f) => f.name)), line, ...rows.map(fmt), line]
  if (res.rows.length > n) out.push(`only showing top ${n} rows`)
  return out.join('\n')
}
export function formatSchema(fields: SField[]) {
  const t = { int: 'integer', double: 'double', string: 'string', boolean: 'boolean', date: 'date' }
  return ['root', ...fields.map((f) => ` |-- ${f.name}: ${t[f.type]} (nullable = true)`)].join('\n')
}
export function explain(p: Plan, extended: boolean, physical: string) {
  const tree = (n: Plan, depth: number): string[] => [`${depth ? '   '.repeat(depth - 1) + '+- ' : ''}${n.detail}`, ...n.children.flatMap((c) => tree(c, depth + 1))]
  const parts = extended ? ['== Analyzed Logical Plan ==', ...tree(p, 0), ''] : []
  return [...parts, '== Physical Plan ==', physical || tree(p, 0).join('\n')].join('\n')
}

export { castValue, hashValue, type WinSpec }
