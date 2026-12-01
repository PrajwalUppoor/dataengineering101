/** The PySpark-subset interpreter: tokenizer, parser and Python semantics. */
import { describe, expect, it } from 'vitest'
import { statements } from '../../src/lib/engine/python'
import { runScript } from '../../src/lib/engine/runner'

const out = (src: string) => {
  const r = runScript(src)
  if (r.error) throw new Error(`${r.error.kind}: ${r.error.message}`)
  return r.output.map((o) => o.text)
}
const err = (src: string) => runScript(src).error!

describe('tokenizer and statement splitting', () => {
  it('splits on newlines but joins lines inside brackets and after a backslash', () => {
    const st = statements('a = (1 +\n 2)\nb = 3 \\\n + 4\nc = 5')
    expect(st.map((s) => s.line)).toEqual([1, 3, 5])
  })
  it('skips comments and blank lines, but keeps # inside strings', () => {
    expect(out("# comment\n\nprint('a # not a comment')  # trailing")).toEqual(['a # not a comment'])
  })
  it('reads single, double and triple-quoted strings with escapes', () => {
    expect(out(`print("it's")\nprint('say "hi"')\nprint("""multi\nline""")\nprint('tab\\tend')`)).toEqual(["it's", 'say "hi"', 'multi\nline', 'tab\tend'])
  })
  it('joins adjacent string literals and keeps raw strings raw', () => {
    expect(out(`print("a" "b")\nprint(r'\\d+')`)).toEqual(['ab', '\\d+'])
  })
  it('reads integers, floats, exponents and underscores', () => {
    expect(out('print(1_000, .5, 2.5, 1e3)')).toEqual(['1000 0.5 2.5 1000'])
  })
  it('reports unterminated strings, unclosed brackets and stray characters with a line', () => {
    expect(err('x = "abc').kind).toBe('SyntaxError')
    expect(err('x = (1,\n2').message).toMatch(/Unclosed bracket/)
    expect(err('x = 1\ny = $').line).toBe(2)
  })
  it('rejects f-strings with a clear message', () => {
    expect(err('x = 1\nprint(f"{x}")').message).toMatch(/f-strings are not supported/)
  })
})

describe('expressions', () => {
  it('follows Python precedence', () => {
    expect(out('print(2 + 3 * 4, (2 + 3) * 4, 2 ** 3, 7 // 2, 7 % 3, -2 + 5)')).toEqual(['14 20 8 3 1 3'])
  })
  it('compares, chains comparisons and supports in / not in / is', () => {
    expect(out('print(1 < 2 < 3, 3 > 2 > 2, 2 in [1, 2], 5 not in [1], None is None, 1 is not None)')).toEqual(['True False True True True True'])
  })
  it('short-circuits and / or / not on plain values', () => {
    expect(out('print(0 or 5, 1 and 0, not 0)')).toEqual(['5 0 True'])
  })
  it('builds lists, tuples and dicts and indexes them', () => {
    expect(out('xs = [1, 2, 3]\nt = (4, 5)\nd = {"a": 1}\nprint(xs[0], xs[-1], t[1], d["a"], len(xs))')).toEqual(['1 3 5 1 3'])
  })
  it('supports a few builtins and string methods', () => {
    expect(out("print(str(5), int('7'), float('2.5'), range(3), 'ab'.upper(), 'a,b'.split(','), '{} {}'.format(1, 2))")).toEqual(["5 7 2.5 [0, 1, 2] AB ['a', 'b'] 1 2"])
  })
  it('list append, sum/min/max over lists and round of numbers', () => {
    expect(out('xs = [3, 1]\nxs.append(2)\nprint(xs, sum(xs), min(xs), max(xs), max(4, 9), round(2.345, 2))')).toEqual(['[3, 1, 2] 6 1 3 9 2.35'])
  })
  it('echoes bare expressions like a notebook, but not DataFrames', () => {
    const r = runScript('1 + 1\nspark.table("dept")\nNone')
    expect(r.output.map((o) => [o.kind, o.text])).toEqual([['info', '2']])
  })
})

describe('errors read like Python and PySpark', () => {
  it('NameError for undefined names with the line', () => {
    const e = err('a = 1\nprint(b)')
    expect([e.kind, e.line]).toEqual(['NameError', 2])
    expect(e.message).toMatch(/name 'b' is not defined/)
  })
  it('blocks and lambdas are not supported', () => {
    expect(err('def f():\n  pass').message).toMatch(/'def' blocks are not supported/)
    expect(err('for x in [1]:\n  print(x)').message).toMatch(/'for' blocks/)
    expect(err('f = lambda x: x').message).toMatch(/lambda/)
  })
  it('calling something that is not a function', () => {
    expect(err('x = 1\nx()').message).toMatch(/'int' object is not callable/)
  })
  it('unknown attributes', () => {
    expect(err('x = [1]\nx.nope').message).toMatch(/'list' object has no attribute 'nope'/)
    expect(err('spark.table("dept").nope').kind).toBe('AnalysisException')
  })
  it('column misuse gives PySpark-style hints', () => {
    expect(err('spark.table("orders").filter(not col("quantity"))').message).toMatch(/Use ~ for NOT/)
    expect(err('spark.table("orders").filter(1 < col("quantity") < 3)').message).toMatch(/Chained comparisons/)
    expect(err('spark.table("orders").filter(col("state") in ["Goa"])').message).toMatch(/isin/)
    expect(err('spark.table("orders").select(col("quantity") ** 2)').message).toMatch(/\*\* is not supported/)
  })
  it('a syntax error mid-file stops at that line and keeps earlier output', () => {
    const r = runScript('print("ok")\nx = (1 +)\nprint("never")')
    expect(r.output[0].text).toBe('ok')
    expect(r.error?.line).toBe(2)
    expect(r.output.some((o) => o.text === 'never')).toBe(false)
  })
})

describe('imports and modules', () => {
  it('ignores from-imports and binds import ... as F', () => {
    const r = runScript('from pyspark.sql.functions import *\nimport pyspark.sql.functions as F\nspark.table("dept").select(F.upper(F.col("dept_name")).alias("n")).show()')
    expect(r.error).toBeUndefined()
    expect(r.output[0].text).toContain('ANALYTICS')
  })
  it('SparkSession.builder chains and getOrCreate returns the session', () => {
    expect(out('s = SparkSession.builder.master("local").appName("x").config("spark.sql.shuffle.partitions", "8").getOrCreate()\nprint(s.conf.get("spark.sql.shuffle.partitions"))')).toEqual(["8"])
  })
  it('udf() explains why it is unavailable', () => {
    expect(err('udf(None)').message).toMatch(/Python UDFs need def/)
  })
})
