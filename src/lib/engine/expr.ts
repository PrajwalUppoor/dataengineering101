import type { FieldType, Row, Value } from './data'

export class EngineError extends Error {
  constructor(
    message: string,
    public kind: 'AnalysisException' | 'SyntaxError' | 'TypeError' | 'NameError' | 'OutOfMemoryError' | 'SparkException' | 'NotSupported' = 'AnalysisException',
    public line?: number,
  ) {
    super(message)
  }
}

/** A column in a schema. `key` is the property name inside Row objects (unique); `name` is what users see. */
export interface SField {
  name: string
  type: FieldType
  key: string
  quals: string[]
}

export interface WinSpec {
  partitionBy: Expr[]
  orderBy: Expr[]
  frame?: 'running' | 'whole'
}

export type AggFn = 'sum' | 'count' | 'avg' | 'min' | 'max' | 'countDistinct' | 'first' | 'last' | 'collect_list'
export type Expr =
  | { k: 'col'; name: string; qual?: string }
  | { k: 'star' }
  | { k: 'lit'; v: Value }
  | { k: 'bin'; op: string; l: Expr; r: Expr }
  | { k: 'not'; e: Expr }
  | { k: 'neg'; e: Expr }
  | { k: 'fn'; name: string; args: Expr[] }
  | { k: 'when'; cases: [Expr, Expr][]; other?: Expr }
  | { k: 'agg'; fn: AggFn; arg?: Expr; star?: boolean }
  | { k: 'win'; fn: 'row_number' | 'rank' | 'dense_rank' | 'lag' | 'lead' | 'agg'; arg?: Expr; agg?: Extract<Expr, { k: 'agg' }>; offset?: number; spec: WinSpec }
  | { k: 'alias'; e: Expr; name: string }
  | { k: 'sort'; e: Expr; dir: 'asc' | 'desc' }
  | { k: 'cast'; e: Expr; to: FieldType }
  | { k: 'isnull'; e: Expr; neg: boolean }
  | { k: 'isin'; e: Expr; list: Value[] }

/* ---------- Column wrapper with PySpark-style methods ---------- */
export class Col {
  constructor(public e: Expr) {}
}
export const lit = (v: Value) => new Col({ k: 'lit', v })
export const colOf = (x: unknown): Col => {
  if (x instanceof Col) return x
  if (typeof x === 'string') return x === '*' ? new Col({ k: 'star' }) : new Col(parseColName(x))
  return lit(x as Value)
}
/** Plain values in expressions are literals; strings in column positions are column names. */
export const exprOf = (x: unknown): Expr => (x instanceof Col ? x.e : { k: 'lit', v: x as Value })
function parseColName(s: string): Expr {
  const i = s.indexOf('.')
  if (i > 0 && !s.includes(' ')) return { k: 'col', qual: s.slice(0, i), name: s.slice(i + 1) }
  return { k: 'col', name: s }
}
export const colExpr = (s: string) => parseColName(s)

/* ---------- naming (mirrors Spark's auto-generated column names) ---------- */
export function exprName(e: Expr): string {
  switch (e.k) {
    case 'col':
      return e.name
    case 'star':
      return '*'
    case 'lit':
      return e.v === null ? 'NULL' : String(e.v)
    case 'alias':
      return e.name
    case 'bin':
      return `(${exprName(e.l)} ${e.op === '==' ? '=' : e.op === '&' ? 'AND' : e.op === '|' ? 'OR' : e.op} ${exprName(e.r)})`
    case 'not':
      return `(NOT ${exprName(e.e)})`
    case 'neg':
      return `(- ${exprName(e.e)})`
    case 'fn':
      return `${e.name}(${e.args.map(exprName).join(', ')})`
    case 'when':
      return `CASE ${e.cases.map(([c, v]) => `WHEN ${exprName(c)} THEN ${exprName(v)}`).join(' ')}${e.other ? ` ELSE ${exprName(e.other)}` : ''} END`
    case 'agg':
      return e.star ? `${e.fn}(1)` : `${e.fn === 'countDistinct' ? 'count(DISTINCT ' : e.fn + '('}${e.arg ? exprName(e.arg) : ''})`
    case 'win':
      return `${e.fn === 'agg' && e.agg ? exprName(e.agg) : e.fn + '()'} OVER (...)`
    case 'sort':
      return `${exprName(e.e)} ${e.dir.toUpperCase()}`
    case 'cast':
      return `CAST(${exprName(e.e)} AS ${e.to.toUpperCase()})`
    case 'isnull':
      return `(${exprName(e.e)} IS ${e.neg ? 'NOT ' : ''}NULL)`
    case 'isin':
      return `(${exprName(e.e)} IN (${e.list.join(', ')}))`
  }
}

export const hasAgg = (e: Expr): boolean => {
  switch (e.k) {
    case 'agg':
      return true
    case 'bin':
      return hasAgg(e.l) || hasAgg(e.r)
    case 'not':
    case 'neg':
    case 'alias':
    case 'sort':
    case 'cast':
    case 'isnull':
    case 'isin':
      return hasAgg(e.e)
    case 'fn':
      return e.args.some(hasAgg)
    case 'when':
      return e.cases.some(([a, b]) => hasAgg(a) || hasAgg(b)) || (e.other ? hasAgg(e.other) : false)
    default:
      return false
  }
}
export const hasWin = (e: Expr): boolean => (e.k === 'win' ? true : e.k === 'alias' || e.k === 'cast' ? hasWin(e.e) : e.k === 'bin' ? hasWin(e.l) || hasWin(e.r) : false)
export const unalias = (e: Expr): Expr => (e.k === 'alias' ? unalias(e.e) : e)

/* ---------- resolution ---------- */
export function resolve(fields: SField[], name: string, qual?: string): SField {
  // df["c"] / df.c carry the DataFrame's id; when that DataFrame was not joined the id is not on
  // the fields, so fall back to the plain name
  const q0 = qual
  if (q0?.startsWith('#') && !fields.some((f) => f.quals.includes(q0))) qual = undefined
  const m = fields.filter((f) => f.name === name && (!qual || f.quals.includes(qual)))
  if (m.length === 1) return m[0]
  if (m.length > 1) throw new EngineError(`[AMBIGUOUS_REFERENCE] Reference \`${qual ? qual + '.' : ''}${name}\` is ambiguous, could be: ${m.map((f) => (f.quals[0] ? f.quals[0] + '.' : '') + f.name).join(', ')}.`)
  const ci = fields.find((f) => f.name.toLowerCase() === name.toLowerCase() && (!qual || f.quals.includes(qual)))
  if (ci) return ci
  throw new EngineError(`[UNRESOLVED_COLUMN] A column with name \`${qual ? qual + '.' : ''}${name}\` cannot be resolved. Did you mean one of: [${fields.map((f) => '`' + f.name + '`').join(', ')}]?`)
}

/* ---------- value helpers ---------- */
const num = (v: Value): number | null => {
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const n = Number(v)
  return v.trim() !== '' && !isNaN(n) ? n : null
}
export function castValue(v: Value, to: FieldType): Value {
  if (v === null || v === undefined) return null
  switch (to) {
    case 'int': {
      const n = num(v)
      return n === null ? null : Math.trunc(n)
    }
    case 'double':
      return num(v)
    case 'boolean':
      return typeof v === 'boolean' ? v : String(v).toLowerCase() === 'true' ? true : String(v).toLowerCase() === 'false' ? false : null
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null
    default:
      return String(v)
  }
}
export function cmp(a: Value, b: Value): number {
  if (a === null && b === null) return 0
  if (a === null) return -1
  if (b === null) return 1
  const na = num(a)
  const nb = num(b)
  if (na !== null && nb !== null && (typeof a === 'number' || typeof b === 'number')) return na - nb
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0
}
export function inferType(vals: Value[]): FieldType {
  const v = vals.find((x) => x !== null && x !== undefined)
  if (typeof v === 'number') return vals.every((x) => x === null || Number.isInteger(x)) ? 'int' : 'double'
  if (typeof v === 'boolean') return 'boolean'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return 'date'
  return 'string'
}

const FNS: Record<string, (a: Value[]) => Value> = {
  upper: ([s]) => (s === null ? null : String(s).toUpperCase()),
  lower: ([s]) => (s === null ? null : String(s).toLowerCase()),
  initcap: ([s]) => (s === null ? null : String(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())),
  trim: ([s]) => (s === null ? null : String(s).trim()),
  length: ([s]) => (s === null ? null : String(s).length),
  round: ([x, d]) => (num(x) === null ? null : Math.round(num(x)! * 10 ** (num(d) ?? 0)) / 10 ** (num(d) ?? 0)),
  abs: ([x]) => (num(x) === null ? null : Math.abs(num(x)!)),
  concat: (a) => (a.some((x) => x === null) ? null : a.map(String).join('')),
  substring: ([s, p, l]) => (s === null ? null : String(s).substr(Math.max(0, (num(p) ?? 1) - 1), num(l) ?? undefined)),
  coalesce: (a) => a.find((x) => x !== null) ?? null,
  year: ([d]) => (d === null ? null : Number(String(d).slice(0, 4))),
  month: ([d]) => (d === null ? null : Number(String(d).slice(5, 7))),
  dayofmonth: ([d]) => (d === null ? null : Number(String(d).slice(8, 10))),
  to_date: ([s]) => castValue(s, 'date'),
  date_add: ([d, n]) => (d === null ? null : new Date(Date.parse(String(d) + 'T00:00:00Z') + (num(n) ?? 0) * 864e5).toISOString().slice(0, 10)),
  date_sub: ([d, n]) => (d === null ? null : new Date(Date.parse(String(d) + 'T00:00:00Z') - (num(n) ?? 0) * 864e5).toISOString().slice(0, 10)),
  datediff: ([a, b]) => (a === null || b === null ? null : Math.round((Date.parse(String(a)) - Date.parse(String(b))) / 864e5)),
  floor: ([x]) => (num(x) === null ? null : Math.floor(num(x)!)),
  ceil: ([x]) => (num(x) === null ? null : Math.ceil(num(x)!)),
  rand: () => Math.random(),
  hash: ([x]) => hashValue(x),
  spark_partition_id: () => 0,
}
export const SCALAR_FNS = Object.keys(FNS)
export function registerFn(name: string, impl: (a: Value[]) => Value) {
  FNS[name] = impl
}

export function hashValue(v: Value): number {
  const s = String(v)
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Bind an expression to a schema, returning a row evaluator. Throws AnalysisException on bad references. */
export function compile(e: Expr, fields: SField[]): (r: Row) => Value {
  switch (e.k) {
    case 'col': {
      const f = resolve(fields, e.name, e.qual)
      return (r) => r[f.key] ?? null
    }
    case 'star':
      throw new EngineError('* can only be used in select or count')
    case 'lit':
      return () => e.v
    case 'alias':
    case 'sort':
      return compile(e.e, fields)
    case 'cast': {
      const f = compile(e.e, fields)
      return (r) => castValue(f(r), e.to)
    }
    case 'isnull': {
      const f = compile(e.e, fields)
      return (r) => (f(r) === null) !== e.neg
    }
    case 'isin': {
      const f = compile(e.e, fields)
      return (r) => e.list.some((v) => cmp(f(r), v) === 0)
    }
    case 'not': {
      const f = compile(e.e, fields)
      return (r) => (f(r) === null ? null : !f(r))
    }
    case 'neg': {
      const f = compile(e.e, fields)
      return (r) => (num(f(r)) === null ? null : -num(f(r))!)
    }
    case 'fn': {
      const impl = FNS[e.name]
      if (!impl) throw new EngineError(`Function ${e.name} is not supported in the playground`, 'NotSupported')
      const args = e.args.map((a) => compile(a, fields))
      return (r) => impl(args.map((a) => a(r)))
    }
    case 'when': {
      const cs = e.cases.map(([c, v]) => [compile(c, fields), compile(v, fields)] as const)
      const o = e.other ? compile(e.other, fields) : () => null
      return (r) => {
        for (const [c, v] of cs) if (c(r) === true) return v(r)
        return o(r)
      }
    }
    case 'bin': {
      const l = compile(e.l, fields)
      const rr = compile(e.r, fields)
      return (row) => binop(e.op, l(row), rr(row))
    }
    case 'agg':
      throw new EngineError(`Aggregate ${exprName(e)} can only be used inside agg() or select over a whole DataFrame`)
    case 'win':
      throw new EngineError('Window functions must be used in withColumn or select')
  }
}

export function binop(op: string, a: Value, b: Value): Value {
  switch (op) {
    case '&':
    case 'and':
      return a === false || b === false ? false : a === null || b === null ? null : true
    case '|':
    case 'or':
      return a === true || b === true ? true : a === null || b === null ? null : false
  }
  if (a === null || b === null) return null
  switch (op) {
    case '==':
      return cmp(a, b) === 0
    case '!=':
      return cmp(a, b) !== 0
    case '>':
      return cmp(a, b) > 0
    case '>=':
      return cmp(a, b) >= 0
    case '<':
      return cmp(a, b) < 0
    case '<=':
      return cmp(a, b) <= 0
    case '+':
      return typeof a === 'string' && num(a) === null ? null : num(a)! + num(b)!
    case '-':
      return num(a)! - num(b)!
    case '*':
      return Math.round(num(a)! * num(b)! * 1e6) / 1e6
    case '/':
      return num(b) === 0 ? null : num(a)! / num(b)!
    case '%':
      return num(a)! % num(b)!
  }
  throw new EngineError(`Unsupported operator ${op}`)
}

/** Aggregate evaluator over a group of rows; supports expressions combining aggregates, e.g. sum(x) / count(*). */
export function compileAgg(e: Expr, fields: SField[]): (rows: Row[]) => Value {
  switch (e.k) {
    case 'alias':
      return compileAgg(e.e, fields)
    case 'agg': {
      const f = e.star || !e.arg ? () => 1 : compile(e.arg, fields)
      return (rows) => aggregate(e.fn, rows.map(f), !!e.star)
    }
    case 'bin': {
      const l = compileAgg(e.l, fields)
      const r = compileAgg(e.r, fields)
      return (rows) => binop(e.op, l(rows), r(rows))
    }
    case 'fn': {
      const args = e.args.map((a) => compileAgg(a, fields))
      return (rows) => FNS[e.name](args.map((a) => a(rows)))
    }
    case 'cast': {
      const f = compileAgg(e.e, fields)
      return (rows) => castValue(f(rows), e.to)
    }
    case 'lit':
      return () => e.v
    default: {
      // plain column inside an aggregate select: must be a grouping key (first value of group)
      const f = compile(e, fields)
      return (rows) => (rows.length ? f(rows[0]) : null)
    }
  }
}

export function aggregate(fn: AggFn, vals: Value[], star = false): Value {
  const nn = vals.filter((v) => v !== null)
  switch (fn) {
    case 'count':
      return star ? vals.length : nn.length
    case 'countDistinct':
      return new Set(nn.map(String)).size
    case 'sum':
      return nn.length ? Math.round(nn.reduce<number>((a, v) => a + (num(v) ?? 0), 0) * 1e6) / 1e6 : null
    case 'avg':
      return nn.length ? Math.round((nn.reduce<number>((a, v) => a + (num(v) ?? 0), 0) / nn.length) * 1e6) / 1e6 : null
    case 'min':
      return nn.length ? nn.reduce((a, v) => (cmp(v, a) < 0 ? v : a)) : null
    case 'max':
      return nn.length ? nn.reduce((a, v) => (cmp(v, a) > 0 ? v : a)) : null
    case 'first':
      return nn[0] ?? null
    case 'last':
      return nn[nn.length - 1] ?? null
    case 'collect_list':
      return `[${nn.join(', ')}]`
  }
}

export function sortRows(rows: Row[], keys: { f: (r: Row) => Value; dir: 'asc' | 'desc' }[]) {
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const c = cmp(k.f(a), k.f(b))
      if (c !== 0) return k.dir === 'asc' ? c : -c
    }
    return 0
  })
}
