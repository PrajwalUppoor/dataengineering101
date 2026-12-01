/**
 * A tiny interpreter for the PySpark subset used in the course: assignments, method chains,
 * keyword arguments, list/tuple/dict literals, column operators (& | ~ == > ...), and the
 * pyspark.sql.functions / Window / types helpers. Python control flow (def, for, if) is not
 * supported; the playground is for DataFrame code.
 */
import type { Value } from './data'
import { Col, EngineError, SCALAR_FNS, colOf, exprOf, lit, registerFn, type AggFn, type Expr, type WinSpec } from './expr'
import { DataFrame, PyRow, Session, fn, type Callable, type PyObject } from './frame'

/* ---------- tokenizer ---------- */
type Tok = { t: 'name' | 'num' | 'str' | 'op' | 'end'; v: string; line: number }
const OPS = ['**', '//', '==', '!=', '<=', '>=', '(', ')', '[', ']', '{', '}', ',', '.', ':', '=', '+', '-', '*', '/', '%', '<', '>', '&', '|', '~', '\\']

export interface Stmt {
  line: number
  toks: Tok[]
}

/** Split source into logical statements (joins lines inside brackets and after a trailing backslash). */
export function statements(src: string): Stmt[] {
  const out: Stmt[] = []
  let cur: Tok[] = []
  let depth = 0
  let start = 1
  let line = 1
  let i = 0
  const push = () => {
    if (cur.length) out.push({ line: start, toks: [...cur, { t: 'end', v: '', line }] })
    cur = []
  }
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\n') {
      line++
      i++
      if (depth === 0 && cur[cur.length - 1]?.v !== '\\') push()
      if (cur[cur.length - 1]?.v === '\\') cur.pop()
      if (!cur.length) start = line
      continue
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++
      continue
    }
    if (ch === '#') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (!cur.length) start = line
    // strings (single, double, triple quoted; optional r/f/b prefix)
    const pre = /[rRbBfFuU]/.test(ch) && (src[i + 1] === '"' || src[i + 1] === "'") ? 1 : 0
    const q = src[i + pre]
    if (q === '"' || q === "'") {
      if (pre && /[fF]/.test(ch)) throw new EngineError('f-strings are not supported in the playground', 'NotSupported', line)
      const triple = src.slice(i + pre, i + pre + 3) === q.repeat(3)
      const delim = triple ? q.repeat(3) : q
      let j = i + pre + delim.length
      let s = ''
      while (j < src.length && src.slice(j, j + delim.length) !== delim) {
        if (src[j] === '\\' && !/[rR]/.test(ch)) {
          const n = src[j + 1]
          s += n === 'n' ? '\n' : n === 't' ? '\t' : n
          j += 2
          continue
        }
        if (src[j] === '\n') {
          if (!triple) throw new EngineError('Unterminated string', 'SyntaxError', line)
          line++
        }
        s += src[j++]
      }
      if (j >= src.length) throw new EngineError('Unterminated string', 'SyntaxError', line)
      const prev = cur[cur.length - 1]
      if (prev?.t === 'str') prev.v += s // implicit concatenation "a" "b"
      else cur.push({ t: 'str', v: s, line })
      i = j + delim.length
      continue
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = src.slice(i).match(/^(\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?|\.\d+)/)!
      cur.push({ t: 'num', v: m[0].replace(/_/g, ''), line })
      i += m[0].length
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/)!
      cur.push({ t: 'name', v: m[0], line })
      i += m[0].length
      continue
    }
    const op = OPS.find((o) => src.startsWith(o, i))
    if (!op) throw new EngineError(`Unexpected character '${ch}'`, 'SyntaxError', line)
    if ('([{'.includes(op)) depth++
    if (')]}'.includes(op)) depth = Math.max(0, depth - 1)
    cur.push({ t: 'op', v: op, line })
    i += op.length
  }
  if (depth > 0) throw new EngineError('Unclosed bracket at end of script', 'SyntaxError', line)
  push()
  return out
}

/* ---------- AST ---------- */
type Node =
  | { k: 'name'; v: string }
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'const'; v: Value }
  | { k: 'list'; items: Node[]; tuple?: boolean }
  | { k: 'dict'; items: [Node, Node][] }
  | { k: 'attr'; obj: Node; name: string }
  | { k: 'index'; obj: Node; idx: Node }
  | { k: 'call'; fn: Node; args: Node[]; kw: [string, Node][] }
  | { k: 'bin'; op: string; l: Node; r: Node }
  | { k: 'unary'; op: string; e: Node }
  | { k: 'cmp'; ops: string[]; items: Node[] }
  | { k: 'ifelse'; cond: Node; a: Node; b: Node }

class Parser {
  i = 0
  constructor(private toks: Tok[]) {}
  peek(o = 0) {
    return this.toks[this.i + o]
  }
  is(v: string) {
    const t = this.peek()
    return (t.t === 'op' || t.t === 'name') && t.v === v
  }
  eat(v?: string) {
    const t = this.toks[this.i]
    if (v && !(t.v === v && (t.t === 'op' || t.t === 'name'))) throw new EngineError(`Expected '${v}' but found '${t.v || 'end of line'}'`, 'SyntaxError', t.line)
    this.i++
    return t
  }
  expr(): Node {
    const body = this.orExpr()
    if (this.is('if')) {
      this.eat()
      const cond = this.orExpr()
      this.eat('else')
      return { k: 'ifelse', cond, a: body, b: this.expr() }
    }
    return body
  }
  orExpr(): Node {
    let l = this.and()
    while (this.is('or')) {
      this.eat()
      l = { k: 'bin', op: 'or', l, r: this.and() }
    }
    return l
  }
  and(): Node {
    let l = this.not()
    while (this.is('and')) {
      this.eat()
      l = { k: 'bin', op: 'and', l, r: this.not() }
    }
    return l
  }
  not(): Node {
    if (this.is('not')) {
      this.eat()
      return { k: 'unary', op: 'not', e: this.not() }
    }
    return this.cmp()
  }
  cmp(): Node {
    const first = this.bor()
    const ops: string[] = []
    const items = [first]
    for (;;) {
      const t = this.peek()
      if (t.t === 'op' && ['==', '!=', '<', '>', '<=', '>='].includes(t.v)) {
        this.eat()
        ops.push(t.v)
      } else if (t.t === 'name' && t.v === 'in') {
        this.eat()
        ops.push('in')
      } else if (t.t === 'name' && t.v === 'not' && this.peek(1).v === 'in') {
        this.eat()
        this.eat()
        ops.push('not in')
      } else if (t.t === 'name' && t.v === 'is') {
        this.eat()
        if (this.is('not')) {
          this.eat()
          ops.push('is not')
        } else ops.push('is')
      } else break
      items.push(this.bor())
    }
    return ops.length ? { k: 'cmp', ops, items } : first
  }
  bor(): Node {
    let l = this.band()
    while (this.is('|')) {
      this.eat()
      l = { k: 'bin', op: '|', l, r: this.band() }
    }
    return l
  }
  band(): Node {
    let l = this.arith()
    while (this.is('&')) {
      this.eat()
      l = { k: 'bin', op: '&', l, r: this.arith() }
    }
    return l
  }
  arith(): Node {
    let l = this.term()
    while (this.is('+') || this.is('-')) {
      const op = this.eat().v
      l = { k: 'bin', op, l, r: this.term() }
    }
    return l
  }
  term(): Node {
    let l = this.factor()
    while (this.is('*') || this.is('/') || this.is('%') || this.is('//')) {
      const op = this.eat().v
      l = { k: 'bin', op, l, r: this.factor() }
    }
    return l
  }
  factor(): Node {
    if (this.is('-') || this.is('+') || this.is('~')) {
      const op = this.eat().v
      return { k: 'unary', op, e: this.factor() }
    }
    const b = this.postfix()
    if (this.is('**')) {
      this.eat()
      return { k: 'bin', op: '**', l: b, r: this.factor() }
    }
    return b
  }
  postfix(): Node {
    let n = this.atom()
    for (;;) {
      if (this.is('.')) {
        this.eat()
        const t = this.eat()
        if (t.t !== 'name') throw new EngineError(`Expected a name after '.'`, 'SyntaxError', t.line)
        n = { k: 'attr', obj: n, name: t.v }
      } else if (this.is('(')) {
        this.eat()
        const args: Node[] = []
        const kw: [string, Node][] = []
        while (!this.is(')')) {
          if (this.peek().t === 'name' && this.peek(1).v === '=' && this.peek(1).t === 'op') {
            const k = this.eat().v
            this.eat('=')
            kw.push([k, this.expr()])
          } else {
            if (this.is('*')) this.eat() // *cols: we already accept lists
            args.push(this.expr())
          }
          if (!this.is(')')) this.eat(',')
        }
        this.eat(')')
        n = { k: 'call', fn: n, args, kw }
      } else if (this.is('[')) {
        this.eat()
        const idx = this.expr()
        this.eat(']')
        n = { k: 'index', obj: n, idx }
      } else return n
    }
  }
  atom(): Node {
    const t = this.eat()
    if (t.t === 'num') return { k: 'num', v: Number(t.v) }
    if (t.t === 'str') return { k: 'str', v: t.v }
    if (t.t === 'name') {
      if (t.v === 'True') return { k: 'const', v: true }
      if (t.v === 'False') return { k: 'const', v: false }
      if (t.v === 'None') return { k: 'const', v: null }
      if (t.v === 'lambda') throw new EngineError('lambda functions are not supported in the playground; use DataFrame functions instead', 'NotSupported', t.line)
      return { k: 'name', v: t.v }
    }
    if (t.v === '(') {
      if (this.is(')')) {
        this.eat()
        return { k: 'list', items: [], tuple: true }
      }
      const first = this.expr()
      if (this.is(',')) {
        const items = [first]
        while (this.is(',')) {
          this.eat()
          if (this.is(')')) break
          items.push(this.expr())
        }
        this.eat(')')
        return { k: 'list', items, tuple: true }
      }
      this.eat(')')
      return first
    }
    if (t.v === '[') {
      const items: Node[] = []
      while (!this.is(']')) {
        items.push(this.expr())
        if (!this.is(']')) this.eat(',')
      }
      this.eat(']')
      return { k: 'list', items }
    }
    if (t.v === '{') {
      const items: [Node, Node][] = []
      while (!this.is('}')) {
        const k = this.expr()
        this.eat(':')
        items.push([k, this.expr()])
        if (!this.is('}')) this.eat(',')
      }
      this.eat('}')
      return { k: 'dict', items }
    }
    throw new EngineError(`Unexpected '${t.v || 'end of line'}'`, 'SyntaxError', t.line)
  }
}

/* ---------- runtime helpers ---------- */
const AGGS: AggFn[] = ['sum', 'count', 'avg', 'min', 'max', 'countDistinct', 'first', 'last', 'collect_list']
const SCALAR: Record<string, number> = { upper: 1, lower: 1, initcap: 1, trim: 1, length: 1, round: 2, abs: 1, concat: 9, substring: 3, coalesce: 9, year: 1, month: 1, dayofmonth: 1, to_date: 1, date_add: 2, date_sub: 2, datediff: 2, floor: 1, ceil: 1, hash: 9, spark_partition_id: 0 }

class WindowSpecObj implements PyObject {
  constructor(public spec: WinSpec) {}
  repr() {
    return '<WindowSpec>'
  }
  attr(n: string) {
    if (n === 'partitionBy') return fn(n, (a) => new WindowSpecObj({ ...this.spec, partitionBy: a.flat().map((c) => colOf(c).e) }))
    if (n === 'orderBy') return fn(n, (a) => new WindowSpecObj({ ...this.spec, orderBy: a.flat().map((c) => colOf(c).e) }))
    if (n === 'rowsBetween' || n === 'rangeBetween') return fn(n, ([lo, hi]) => new WindowSpecObj({ ...this.spec, frame: lo === -Infinity && hi === Infinity ? 'whole' : 'running' }))
    return undefined
  }
}

function colAttr(c: Col, n: string): unknown {
  const e = c.e
  switch (n) {
    case 'alias':
    case 'name':
      return fn(n, ([a]) => new Col({ k: 'alias', e: e.k === 'alias' ? e.e : e, name: String(a) }))
    case 'desc':
      return fn(n, () => new Col({ k: 'sort', e, dir: 'desc' }))
    case 'asc':
      return fn(n, () => new Col({ k: 'sort', e, dir: 'asc' }))
    case 'cast':
    case 'astype':
      return fn(n, ([t]) => new Col({ k: 'cast', e, to: typeName(t) }))
    case 'isNull':
      return fn(n, () => new Col({ k: 'isnull', e, neg: false }))
    case 'isNotNull':
      return fn(n, () => new Col({ k: 'isnull', e, neg: true }))
    case 'isin':
      return fn(n, (a) => new Col({ k: 'isin', e, list: a.flat() as Value[] }))
    case 'between':
      return fn(n, ([lo, hi]) => new Col({ k: 'bin', op: '&', l: { k: 'bin', op: '>=', l: e, r: exprOf(lo) }, r: { k: 'bin', op: '<=', l: e, r: exprOf(hi) } }))
    case 'when':
      return fn(n, ([cond, v]) => {
        if (e.k !== 'when') throw new EngineError('.when() can only follow when()')
        return new Col({ ...e, cases: [...e.cases, [colOf(cond).e, exprOf(v)]] })
      })
    case 'otherwise':
      return fn(n, ([v]) => {
        if (e.k !== 'when') throw new EngineError('.otherwise() can only follow when()')
        return new Col({ ...e, other: exprOf(v) })
      })
    case 'over':
      return fn(n, ([w]) => {
        if (!(w instanceof WindowSpecObj)) throw new EngineError('over() expects a Window spec', 'TypeError')
        if (e.k === 'win') return new Col({ ...e, spec: w.spec })
        if (e.k === 'agg') return new Col({ k: 'win', fn: 'agg', agg: e, spec: w.spec })
        throw new EngineError('Only ranking, lag/lead and aggregate functions can be used with over()')
      })
    case 'contains':
    case 'startswith':
    case 'endswith':
    case 'like':
      return fn(n, ([s]) => {
        const p = String(s)
        const test = n === 'contains' ? (x: string) => x.includes(p) : n === 'startswith' ? (x: string) => x.startsWith(p) : n === 'endswith' ? (x: string) => x.endsWith(p) : (x: string) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$').test(x)
        const name = `${n}:${p}`
        registerFn(name, ([v]) => (v === null ? null : test(String(v))))
        return new Col({ k: 'fn', name, args: [e] })
      })
  }
  return undefined
}


function typeName(t: unknown): import('./data').FieldType {
  const s = String(t).toLowerCase().replace(/type(\(\))?$/, '')
  if (['int', 'integer', 'long', 'bigint', 'short'].includes(s)) return 'int'
  if (['double', 'float', 'decimal'].includes(s)) return 'double'
  if (['boolean', 'bool'].includes(s)) return 'boolean'
  if (['date', 'timestamp'].includes(s)) return 'date'
  return 'string'
}

const isPy = (x: unknown): x is PyObject => !!x && typeof x === 'object' && 'attr' in (x as object) && 'repr' in (x as object)

export function repr(v: unknown): string {
  if (v === null || v === undefined) return 'None'
  if (v === true) return 'True'
  if (v === false) return 'False'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6)
  if (typeof v === 'string') return `'${v}'`
  if (Array.isArray(v)) return `[${v.map(repr).join(', ')}]`
  if (v instanceof Col) return `Column<'${(v.e as { name?: string }).name ?? 'expr'}'>`
  if (isPy(v)) return v.repr()
  if (typeof v === 'object' && (v as Callable).kind === 'callable') return `<function ${(v as Callable).name}>`
  return String(v)
}
const str = (v: unknown) => (typeof v === 'string' ? v : repr(v))

/* ---------- interpreter ---------- */
export class Interpreter {
  env = new Map<string, unknown>()
  constructor(public s: Session) {
    this.s.sqlExpr = (txt) => this.sqlExpr(txt)
    const g = this.env
    g.set('spark', s)
    g.set('print', fn('print', (a) => (s.print(a.map(str).join(' ')), null)))
    g.set('display', fn('display', ([d]) => (d instanceof DataFrame ? (d.attr('show') as Callable).call([], {}) : s.print(str(d)), null)))
    g.set('len', fn('len', ([x]) => (Array.isArray(x) ? x.length : typeof x === 'string' ? x.length : (() => { throw new EngineError('len() of unsized object', 'TypeError') })())))
    g.set('str', fn('str', ([x]) => str(x)))
    g.set('int', fn('int', ([x]) => Math.trunc(Number(x))))
    g.set('float', fn('float', ([x]) => Number(x)))
    g.set('range', fn('range', (a) => {
      const [st, en, sp] = a.length === 1 ? [0, Number(a[0]), 1] : [Number(a[0]), Number(a[1]), Number(a[2] ?? 1)]
      const out: number[] = []
      for (let i = st; sp > 0 ? i < en : i > en; i += sp) out.push(i)
      return out
    }))
    g.set('col', fn('col', ([n]) => colOf(String(n))))
    g.set('column', g.get('col'))
    g.set('lit', fn('lit', ([v]) => lit(v as Value)))
    g.set('expr', fn('expr', ([t]) => new Col(this.sqlExpr(String(t)))))
    g.set('when', fn('when', ([c, v]) => new Col({ k: 'when', cases: [[colOf(c).e, exprOf(v)]] })))
    g.set('broadcast', fn('broadcast', ([d]) => {
      if (!(d instanceof DataFrame)) throw new EngineError('broadcast() expects a DataFrame', 'TypeError')
      const b = new DataFrame(d.s, d.plan)
      b.hint_ = 'broadcast'
      b.alias_ = d.alias_
      return b
    }))
    for (const a of AGGS) {
      g.set(a, fn(a, (args) => {
        // Python builtins sum/min/max on plain lists still work
        if ((a === 'sum' || a === 'min' || a === 'max') && Array.isArray(args[0])) {
          const xs = args[0] as number[]
          return a === 'sum' ? xs.reduce((p, x) => p + x, 0) : a === 'min' ? Math.min(...xs) : Math.max(...xs)
        }
        if ((a === 'min' || a === 'max') && args.length > 1 && args.every((x) => typeof x === 'number')) return a === 'min' ? Math.min(...(args as number[])) : Math.max(...(args as number[]))
        const arg = args[0]
        if (a === 'count' && (arg === '*' || arg === 1 || (arg instanceof Col && arg.e.k === 'lit'))) return new Col({ k: 'agg', fn: 'count', star: true })
        return new Col({ k: 'agg', fn: a, arg: colOf(arg).e })
      }))
    }
    g.set('mean', g.get('avg'))
    g.set('count_distinct', g.get('countDistinct'))
    for (const [n] of Object.entries(SCALAR)) {
      g.set(n, fn(n, (args) => {
        if (n === 'round' && typeof args[0] === 'number') return Math.round(args[0] * 10 ** Number(args[1] ?? 0)) / 10 ** Number(args[1] ?? 0)
        if (n === 'abs' && typeof args[0] === 'number') return Math.abs(args[0])
        return new Col({ k: 'fn', name: n, args: args.map((x, i) => (i === 0 || n === 'concat' || n === 'coalesce' || n === 'datediff' ? colOf(x).e : exprOf(x))) })
      }))
    }
    g.set('rand', fn('rand', () => new Col({ k: 'fn', name: 'rand', args: [] })))
    g.set('current_date', fn('current_date', () => lit(new Date().toISOString().slice(0, 10))))
    g.set('desc', fn('desc', ([n]) => new Col({ k: 'sort', e: colOf(n).e, dir: 'desc' })))
    g.set('asc', fn('asc', ([n]) => new Col({ k: 'sort', e: colOf(n).e, dir: 'asc' })))
    const empty: WinSpec = { partitionBy: [], orderBy: [] }
    for (const w of ['row_number', 'rank', 'dense_rank'] as const) g.set(w, fn(w, () => new Col({ k: 'win', fn: w, spec: empty })))
    for (const w of ['lag', 'lead'] as const) g.set(w, fn(w, ([c, off]) => new Col({ k: 'win', fn: w, arg: colOf(c).e, offset: Number(off ?? 1), spec: empty })))
    const windowObj: PyObject = {
      repr: () => '<Window>',
      attr: (n: string) =>
        n === 'partitionBy' || n === 'orderBy'
          ? (new WindowSpecObj(empty).attr(n) as Callable)
          : n === 'unboundedPreceding'
            ? -Infinity
            : n === 'unboundedFollowing'
              ? Infinity
              : n === 'currentRow'
                ? 0
                : undefined,
    }
    g.set('Window', windowObj)
    // types
    for (const t of ['IntegerType', 'LongType', 'StringType', 'DoubleType', 'FloatType', 'DateType', 'TimestampType', 'BooleanType', 'ShortType', 'DecimalType']) g.set(t, fn(t, () => t))
    g.set('StructField', fn('StructField', ([name, type]) => ({ name: String(name), type: String(type) })))
    g.set('StructType', fn('StructType', ([fields]) => ({ fields })))
    g.set('ArrayType', fn('ArrayType', () => 'StringType'))
    g.set('StorageLevel', { repr: () => '<StorageLevel>', attr: (n: string) => n } satisfies PyObject)
    const functionsModule: PyObject = { repr: () => "<module 'pyspark.sql.functions'>", attr: (n: string) => g.get(n) }
    g.set('F', functionsModule)
    g.set('functions', functionsModule)
    const builder: PyObject = {
      repr: () => '<Builder>',
      attr: (n: string) => {
        if (n === 'getOrCreate') return fn(n, () => s)
        if (n === 'config')
          return fn(n, ([k, v]) => {
            s.conf.set(String(k), String(v))
            s.conf.set('__userset:' + String(k), '1')
            return builder
          })
        if (['master', 'appName', 'enableHiveSupport'].includes(n)) return fn(n, () => builder)
        return undefined
      },
    }
    g.set('SparkSession', { repr: () => '<class SparkSession>', attr: (n: string) => (n === 'builder' ? builder : undefined) } satisfies PyObject)
    g.set('udf', fn('udf', () => {
      throw new EngineError('Python UDFs need def, which the playground does not run. Use built-in functions (when, upper, round ...); lesson 10 explains why they are faster anyway.', 'NotSupported')
    }))
  }

  sqlExpr(text: string): Expr {
    // SQL-style strings: status = 'X' and qty > 2, NOT, IS NULL
    const py = text
      .replace(/\bIS\s+NOT\s+NULL\b/gi, '.isNotNull()')
      .replace(/\bIS\s+NULL\b/gi, '.isNull()')
      .replace(/(^|[^=!<>])=(?!=)/g, '$1==')
      .replace(/<>/g, '!=')
      // SQL AND/OR bind looser than comparisons, like Python's and/or (not like & and |)
      .replace(/\bAND\b/gi, ' and ')
      .replace(/\bOR\b/gi, ' or ')
      .replace(/\bNOT\b/gi, ' not ')
    const st = statements(py)[0]
    if (!st) throw new EngineError(`Empty expression`, 'SyntaxError')
    const p = new Parser(st.toks)
    const n = p.expr()
    return colOf(this.evalSql(n)).e
  }
  private evalSql(n: Node): unknown {
    // bare names in SQL strings are column references; &/| need parentheses in Python but not in SQL
    if (n.k === 'name') return colOf(n.v)
    if (n.k === 'bin' && (n.op === 'and' || n.op === 'or' || n.op === '&' || n.op === '|')) return new Col({ k: 'bin', op: n.op === 'and' || n.op === '&' ? '&' : '|', l: colOf(this.evalSql(n.l)).e, r: colOf(this.evalSql(n.r)).e })
    if (n.k === 'unary' && n.op === 'not') return new Col({ k: 'not', e: colOf(this.evalSql(n.e)).e })
    if (n.k === 'str') return lit(n.v)
    if (n.k === 'cmp') return this.cmpOp(n.ops[0], this.evalSql(n.items[0]), this.evalSql(n.items[1]))
    if (n.k === 'bin') return this.binOp(n.op, this.evalSql(n.l), this.evalSql(n.r))
    if (n.k === 'unary' && n.op === '~') return new Col({ k: 'not', e: colOf(this.evalSql(n.e)).e })
    if (n.k === 'call' && n.fn.k === 'attr') {
      const obj = this.evalSql(n.fn.obj)
      return this.call(this.getattr(obj, n.fn.name), n.args.map((a) => this.evalSql(a)), {})
    }
    if (n.k === 'call' && n.fn.k === 'name') {
      const f = this.env.get(n.fn.v.toLowerCase()) ?? this.env.get(n.fn.v)
      if (f === undefined) throw new EngineError(`Function ${n.fn.v} is not supported in the playground`, 'NotSupported')
      return this.call(f, n.args.map((a) => this.evalSql(a)), {})
    }
    return this.eval(n)
  }

  run(src: string) {
    const stmts = statements(src)
    for (const st of stmts) {
      this.s.line = st.line
      try {
        this.exec(st)
      } catch (e) {
        if (e instanceof EngineError) {
          e.line ??= st.line
          throw e
        }
        throw new EngineError(String((e as Error).message ?? e), 'SparkException', st.line)
      }
    }
  }

  private exec(st: Stmt) {
    const t = st.toks
    if (t[0].t === 'name' && (t[0].v === 'import' || t[0].v === 'from')) {
      // import pyspark.sql.functions as F  /  from pyspark.sql.functions import *
      const asIdx = t.findIndex((x) => x.v === 'as')
      if (t[0].v === 'import' && asIdx > 0) this.env.set(t[asIdx + 1].v, this.env.get('F'))
      return
    }
    if (t[0].t === 'name' && ['def', 'for', 'while', 'if', 'class', 'with', 'try', 'return'].includes(t[0].v)) throw new EngineError(`'${t[0].v}' blocks are not supported in the playground. Write DataFrame code line by line.`, 'NotSupported', st.line)
    if (t[0].v === 'pass') return
    // assignment: name = expr  (also a, b = ... not supported)
    if (t[0].t === 'name' && t[1]?.v === '=' && t[1].t === 'op') {
      const p = new Parser(t.slice(2))
      const v = this.eval(p.expr())
      if (p.peek().t !== 'end') throw new EngineError(`Unexpected '${p.peek().v}'`, 'SyntaxError', st.line)
      this.env.set(t[0].v, v)
      return
    }
    const p = new Parser(t)
    const node = p.expr()
    if (p.peek().t !== 'end') throw new EngineError(`Unexpected '${p.peek().v}'`, 'SyntaxError', p.peek().line)
    const v = this.eval(node)
    // like a notebook cell: echo the value of a bare expression (e.g. df.count())
    if (v !== null && v !== undefined && !(v instanceof DataFrame) && !(isPy(v) && !(v instanceof PyRow)) && !(node.k === 'call' && node.fn.k === 'name' && node.fn.v === 'print')) this.s.print(repr(v), 'info')
  }

  getattr(obj: unknown, name: string): unknown {
    let v: unknown
    if (obj instanceof Col) v = colAttr(obj, name)
    else if (isPy(obj)) v = obj.attr(name)
    else if (typeof obj === 'string') {
      if (name === 'upper') v = fn(name, () => obj.toUpperCase())
      else if (name === 'lower') v = fn(name, () => obj.toLowerCase())
      else if (name === 'format') v = fn(name, (a) => obj.replace(/\{\}/g, () => str(a.shift())))
      else if (name === 'split') v = fn(name, ([d]) => obj.split(d === undefined ? /\s+/ : String(d)))
    } else if (Array.isArray(obj)) {
      if (name === 'append') v = fn(name, ([x]) => (obj.push(x), null))
    }
    if (v === undefined) throw new EngineError(`'${typeLabel(obj)}' object has no attribute '${name}'`, isPy(obj) && obj instanceof DataFrame ? 'AnalysisException' : 'TypeError')
    return v
  }

  call(f: unknown, args: unknown[], kw: Record<string, unknown>) {
    if (f && typeof f === 'object' && (f as Callable).kind === 'callable') return (f as Callable).call(args, kw)
    throw new EngineError(`'${typeLabel(f)}' object is not callable`, 'TypeError')
  }

  eval(n: Node): unknown {
    switch (n.k) {
      case 'ifelse': {
        const c = this.eval(n.cond)
        if (c instanceof Col) throw new EngineError('Use when(...).otherwise(...) for conditions on columns, not Python if/else', 'TypeError')
        return c ? this.eval(n.a) : this.eval(n.b)
      }
      case 'num':
        return n.v
      case 'str':
        return n.v
      case 'const':
        return n.v
      case 'name': {
        if (!this.env.has(n.v)) throw new EngineError(`name '${n.v}' is not defined`, 'NameError')
        return this.env.get(n.v)
      }
      case 'list':
        return n.items.map((i) => this.eval(i))
      case 'dict':
        return Object.fromEntries(n.items.map(([k, v]) => [String(this.eval(k)), this.eval(v)]))
      case 'attr':
        return this.getattr(this.eval(n.obj), n.name)
      case 'index': {
        const o = this.eval(n.obj)
        const k = this.eval(n.idx)
        if (o instanceof DataFrame) return o.index(k)
        if (o instanceof PyRow) return o.index(k)
        if (Array.isArray(o)) return o[(k as number) < 0 ? o.length + (k as number) : (k as number)]
        if (o && typeof o === 'object') return (o as Record<string, unknown>)[String(k)]
        throw new EngineError(`'${typeLabel(o)}' object is not subscriptable`, 'TypeError')
      }
      case 'call': {
        const f = this.eval(n.fn)
        const args = n.args.map((a) => this.eval(a))
        const kw = Object.fromEntries(n.kw.map(([k, v]) => [k, this.eval(v)]))
        return this.call(f, args, kw)
      }
      case 'unary': {
        const v = this.eval(n.e)
        if (n.op === '~') {
          if (v instanceof Col) return new Col({ k: 'not', e: v.e })
          return ~Number(v)
        }
        if (n.op === 'not') {
          if (v instanceof Col) throw new EngineError("Cannot use 'not' on a Column. Use ~ for NOT.", 'TypeError')
          return !v
        }
        if (n.op === '-') return v instanceof Col ? new Col({ k: 'neg', e: v.e }) : -Number(v)
        return v
      }
      case 'bin': {
        if (n.op === 'and' || n.op === 'or') {
          const l = this.eval(n.l)
          if (l instanceof Col) throw new EngineError(`Cannot convert column into bool: please use '&' for 'and', '|' for 'or', '~' for 'not' when building DataFrame boolean expressions.`, 'TypeError')
          if (n.op === 'and') return l ? this.eval(n.r) : l
          return l ? l : this.eval(n.r)
        }
        return this.binOp(n.op, this.eval(n.l), this.eval(n.r))
      }
      case 'cmp': {
        const vals = n.items.map((i) => this.eval(i))
        if (n.ops.length > 1 && vals.some((v) => v instanceof Col)) throw new EngineError('Chained comparisons are not supported on columns; use (a > x) & (a < y)', 'TypeError')
        let ok: unknown = true
        for (let i = 0; i < n.ops.length; i++) {
          const r = this.cmpOp(n.ops[i], vals[i], vals[i + 1])
          if (r instanceof Col) return r
          ok = ok && r
        }
        return ok
      }
    }
  }

  binOp(op: string, a: unknown, b: unknown): unknown {
    if (a instanceof Col || b instanceof Col) {
      const m = op === '//' ? '/' : op
      if (m === '**') throw new EngineError('** is not supported on columns', 'NotSupported')
      return new Col({ k: 'bin', op: m, l: exprOf(a), r: exprOf(b) })
    }
    if (a instanceof DataFrame || b instanceof DataFrame) throw new EngineError(`unsupported operand type(s) for ${op}: 'DataFrame'`, 'TypeError')
    const x = a as number
    const y = b as number
    switch (op) {
      case '+':
        return Array.isArray(a) ? [...a, ...(b as unknown[])] : (a as number) + (b as number)
      case '-':
        return x - y
      case '*':
        return typeof a === 'string' ? a.repeat(y) : x * y
      case '/':
        return x / y
      case '//':
        return Math.floor(x / y)
      case '%':
        return x % y
      case '**':
        return x ** y
      case '&':
        return typeof a === 'boolean' ? a && b : x & y
      case '|':
        return typeof a === 'boolean' ? a || b : x | y
    }
    throw new EngineError(`Unsupported operator ${op}`, 'SyntaxError')
  }

  cmpOp(op: string, a: unknown, b: unknown): unknown {
    if (a instanceof Col || b instanceof Col) {
      if (op === 'in' || op === 'not in' || op === 'is' || op === 'is not') throw new EngineError(`Use .isin([...]) or .isNull() with columns, not '${op}'`, 'TypeError')
      return new Col({ k: 'bin', op, l: exprOf(a), r: exprOf(b) })
    }
    switch (op) {
      case '==':
      case 'is':
        return a === b
      case '!=':
      case 'is not':
        return a !== b
      case '<':
        return (a as number) < (b as number)
      case '>':
        return (a as number) > (b as number)
      case '<=':
        return (a as number) <= (b as number)
      case '>=':
        return (a as number) >= (b as number)
      case 'in':
        return Array.isArray(b) ? b.includes(a) : String(b).includes(String(a))
      case 'not in':
        return Array.isArray(b) ? !b.includes(a) : !String(b).includes(String(a))
    }
    return false
  }
}

function typeLabel(o: unknown) {
  if (o === null || o === undefined) return 'NoneType'
  if (o instanceof DataFrame) return 'DataFrame'
  if (o instanceof Col) return 'Column'
  if (Array.isArray(o)) return 'list'
  if (typeof o === 'object' && (o as Callable).kind === 'callable') return 'function'
  if (isPy(o)) return o.repr().replace(/[<>]/g, '')
  return typeof o === 'number' ? 'int' : typeof o === 'string' ? 'str' : typeof o
}
void SCALAR_FNS
