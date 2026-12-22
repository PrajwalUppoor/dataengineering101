import { motion } from 'framer-motion'
import { useState } from 'react'
import { DocNote, Frame, Hint, MiniTable, Seg, Stat, StepControls, fnv1a, useStepper, type DocQuote } from './kit'

/**
 * Simulators for the research lessons on modelling and warehouses (27 data modelling,
 * 28 dbt, 29 Snowflake, 30 Snowflake Cortex). Captions are [lesson, verbatim text] from the
 * lesson's research note (tests/viz-notes.test.ts). Numbers come from the exported models,
 * which tests check against DuckDB running the note's own examples.
 */
export const NOTES_MODELLING = {
  additive: [27, 'Additive facts sum across every dimension.'],
  semi: [27, 'Semi-additive facts, such as balances, sum across everything except time.'],
  nonAdd: [27, 'Non-additive facts, such as ratios: store the additive parts and compute the ratio at query time.'],
  t0: [27, 'Type 0: keep the original value.'],
  t1: [27, 'Type 1: overwrite, so no history.'],
  t2: [27, 'Type 2: add a new row with a new surrogate key.'],
  t2cols: [27, 'Add at least effective date, expiration date and a current-row indicator. Facts point to the version that was valid when they happened.'],
  t3: [27, 'Type 3: add a "prior value" column.'],
  t6: [27, 'Type 6: Type 2 rows plus Type 1 "current" copies of the attributes, overwritten on every row of the member.'],
  t7: [27, 'put both the durable key and the surrogate key on the fact, for as-is reporting (join on the durable key to the current row) or as-was reporting (join on the surrogate key).'],
  hub: [27, 'Hub: one per business entity. Holds the business key (a meaningful natural key, not a source surrogate), a hash key PK, load date and record source.'],
  sat: [27, 'Satellite: descriptive attributes and their history, keyed by the hub or link hash key plus load date.'],
  hashDiff: [27, 'Includes a hash diff of all attributes, so a change is found by comparing one column.'],
  insertOnly: [27, 'All tables are insert-only.'],
} as const satisfies Record<string, DocQuote>
const N = NOTES_MODELLING

/* ---------------------------------------------------------------- 27: additivity */

export const BALANCES: [number, string, number][] = [[20250101, 'A', 100], [20250101, 'B', 50], [20250102, 'A', 100], [20250102, 'B', 70]]
export const RATIO_SALES: [number, number][] = [[90, 100], [1, 1000]]
export type BalanceMode = 'accounts' | 'time'

/** Sum of balances across accounts on one day (fine) or across days for one account (double counts). */
export function balanceSum(mode: BalanceMode) {
  const rows = mode === 'accounts' ? BALANCES.filter((r) => r[0] === 20250102) : BALANCES.filter((r) => r[1] === 'A')
  return { rows, sum: rows.reduce((a, r) => a + r[2], 0), latestA: BALANCES.filter((r) => r[1] === 'A').sort((x, y) => y[0] - x[0])[0][2] }
}
export function costRatio(mode: 'avg' | 'sums') {
  if (mode === 'avg') return RATIO_SALES.reduce((a, [c, r]) => a + c / r, 0) / RATIO_SALES.length
  return RATIO_SALES.reduce((a, r) => a + r[0], 0) / RATIO_SALES.reduce((a, r) => a + r[1], 0)
}

export function AdditivityViz() {
  const [kind, setKind] = useState<'balance' | 'ratio'>('balance')
  const [mode, setMode] = useState<BalanceMode>('accounts')
  const [rmode, setRmode] = useState<'avg' | 'sums'>('avg')
  const b = balanceSum(mode)
  return (
    <Frame title="Which facts can you add up?" hint="Try summing a balance two ways">
      <Seg label="Fact" value={kind} onChange={setKind} options={[{ value: 'balance', label: 'Account balance (semi-additive)' }, { value: 'ratio', label: 'Cost ratio (non-additive)' }]} />
      {kind === 'balance' ? (
        <div className="mt-5 space-y-4">
          <Seg label="Sum over" value={mode} onChange={setMode} options={[{ value: 'accounts', label: 'Accounts, on 2025-01-02' }, { value: 'time', label: 'Days, for account A' }]} />
          <MiniTable columns={['date_key', 'acct', 'balance']} rows={BALANCES} highlight={(r) => b.rows.some((x) => x.join() === r.join())} />
          <div className="grid grid-cols-2 gap-3">
            <Stat label="SUM(balance) of the highlighted rows" value={b.sum} tone={mode === 'time' ? 'var(--color-bad)' : 'var(--color-good)'} />
            <Stat label={mode === 'time' ? "Account A's real balance (latest day)" : 'Total held on that day'} value={mode === 'time' ? b.latestA : b.sum} />
          </div>
          <DocNote q={N.semi} />
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <Seg label="Compute" value={rmode} onChange={setRmode} options={[{ value: 'avg', label: 'AVG(cost / revenue)' }, { value: 'sums', label: 'SUM(cost) / SUM(revenue)' }]} />
          <MiniTable columns={['cost', 'revenue', 'cost / revenue']} rows={RATIO_SALES.map(([c, r]) => [c, r, +(c / r).toFixed(3)])} />
          <Stat label="Cost ratio" value={costRatio(rmode).toFixed(4)} tone={rmode === 'avg' ? 'var(--color-bad)' : 'var(--color-good)'} />
          <Hint>{rmode === 'avg' ? 'The small sale counts as much as the big one.' : 'The ratio of the additive parts: 91 / 1100.'}</Hint>
          <DocNote q={N.nonAdd} />
        </div>
      )}
    </Frame>
  )
}

/* ---------------------------------------------------------------- 27: slowly changing dimensions */

export type ScdType = '0' | '1' | '2' | '3' | '6'
type Row = (string | number | boolean | null)[]
/** Customer 100's history and two sales, from the note's SCD example. */
export const SCD_HISTORY = [['Basic', '2025-01-01'], ['Premium', '2025-03-01']] as const
export const SCD_SALES = [['2025-02-15', 50], ['2025-03-15', 70]] as const

/** The dimension rows for customer 100 after both loads, per SCD type. */
export function scdDim(t: ScdType): { columns: string[]; rows: Row[] } {
  const [first, second] = SCD_HISTORY
  if (t === '0') return { columns: ['customer_sk', 'customer_id', 'tier'], rows: [[1, 100, first[0]]] }
  if (t === '1') return { columns: ['customer_sk', 'customer_id', 'tier'], rows: [[1, 100, second[0]]] }
  if (t === '3') return { columns: ['customer_sk', 'customer_id', 'tier', 'prior_tier'], rows: [[1, 100, second[0], first[0]]] }
  const v2: Row[] = [[1, 100, first[0], first[1], second[1], false], [2, 100, second[0], second[1], '9999-12-31', true]]
  if (t === '2') return { columns: ['customer_sk', 'customer_id', 'tier', 'valid_from', 'valid_to', 'is_current'], rows: v2 }
  return { columns: ['customer_sk', 'customer_id', 'tier', 'valid_from', 'valid_to', 'is_current', 'current_tier'], rows: v2.map((r) => [...r, second[0]]) }
}

/** Sales by tier. Type 2 and 6 can report as-was (tier at sale time); 6 can also report as-is. */
export function scdReport(t: ScdType, view: 'as-was' | 'as-is' = 'as-was'): [string, number][] {
  const total = SCD_SALES.reduce((a, s) => a + s[1], 0)
  if (t === '0') return [[SCD_HISTORY[0][0], total]]
  if (t === '1' || t === '3' || (t === '6' && view === 'as-is')) return [[SCD_HISTORY[1][0], total]]
  const tierAt = (d: string) => [...SCD_HISTORY].reverse().find(([, from]) => from <= d)![0]
  const m = new Map<string, number>()
  SCD_SALES.forEach(([d, amt]) => m.set(tierAt(d), (m.get(tierAt(d)) ?? 0) + amt))
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
}

const SCD_NOTE: Record<ScdType, DocQuote | DocQuote[]> = { '0': N.t0, '1': N.t1, '2': [N.t2, N.t2cols], '3': N.t3, '6': [N.t6, N.t7] }

export function ScdViz() {
  const [t, setT] = useState<ScdType>('2')
  const [view, setView] = useState<'as-was' | 'as-is'>('as-was')
  const dim = scdDim(t)
  const rep = scdReport(t, view)
  return (
    <Frame title="One change, five SCD types" hint="Customer 100 moves from Basic to Premium on 2025-03-01">
      <Seg label="SCD type" value={t} onChange={setT} options={(['0', '1', '2', '3', '6'] as const).map((v) => ({ value: v, label: `Type ${v}` }))} />
      <div className="mt-5 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="overflow-x-auto rounded-2xl bg-canvas p-4">
          <div className="mb-2 text-sm font-semibold">dim_customer</div>
          <MiniTable columns={dim.columns} rows={dim.rows.map((r) => r.map((c) => (typeof c === 'boolean' ? String(c) : c)))} />
        </div>
        <div className="rounded-2xl bg-canvas p-4">
          <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
            <span>Sales by tier</span>
            {t === '6' && <Seg label="Report" value={view} onChange={setView} options={[{ value: 'as-was', label: 'As was' }, { value: 'as-is', label: 'As is' }]} />}
          </div>
          <MiniTable columns={['tier', 'SUM(amount)']} rows={rep} />
          <Hint>Sales: 50 on 2025-02-15 and 70 on 2025-03-15.</Hint>
        </div>
      </div>
      <DocNote q={SCD_NOTE[t]} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 27: Data Vault loading */

export const VAULT_BATCHES = [
  { ts: '2025-01-01', rows: [['C-1', 'Ann', 'Basic'], ['C-2', 'Bo', 'Basic']] },
  { ts: '2025-02-01', rows: [['C-1', 'Ann', 'Basic'], ['C-2', 'Bo', 'Gold']] },
] as const

/** Stand-in for the note's MD5 hash key: business keys are trimmed and upper-cased first. */
export const hashKey = (...parts: string[]) => fnv1a(parts.map((p) => p.trim().toUpperCase()).join('||')).toString(16).padStart(8, '0')

export type VaultState = { hub: string[][]; sat: string[][]; log: string[] }

/** Insert-only load: a hub row for each new business key, a satellite row only when the hash diff changes. */
export function vaultLoad(batches: number = VAULT_BATCHES.length): VaultState {
  const s: VaultState = { hub: [], sat: [], log: [] }
  for (const b of VAULT_BATCHES.slice(0, batches)) {
    s.log = []
    for (const [bk, name, tier] of b.rows) {
      const h = hashKey(bk)
      if (!s.hub.some((r) => r[0] === h)) {
        s.hub.push([h, bk, b.ts, 'sys1'])
        s.log.push(`${bk}: new business key, hub row inserted`)
      } else s.log.push(`${bk}: hub row already there`)
      const diff = hashKey(name, tier)
      const latest = s.sat.filter((r) => r[0] === h).at(-1)
      if (!latest || latest[2] !== diff) {
        s.sat.push([h, b.ts, diff, name, tier])
        s.log.push(`${bk}: hash diff ${latest ? 'changed' : 'is new'}, satellite row inserted`)
      } else s.log.push(`${bk}: same hash diff, no satellite row`)
    }
  }
  return s
}

export function VaultViz() {
  const s = useStepper(3, 2200)
  const v = vaultLoad(s.step)
  return (
    <Frame title="Loading a hub and its satellite" hint="Load two batches and watch what gets inserted" onReset={s.reset}>
      <StepControls s={s} labels={['Empty', 'Load 2025-01-01', 'Load 2025-02-01']} />
      {s.step > 0 && (
        <ul className="mt-4 space-y-1 text-sm">
          {VAULT_BATCHES[s.step - 1].rows.map((r) => (
            <li key={r[0]} className="font-mono text-muted">incoming: {r.join(', ')}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-2xl bg-canvas p-4">
          <div className="mb-2 text-sm font-semibold">hub_customer ({v.hub.length})</div>
          <MiniTable columns={['hub_customer_hk', 'customer_bk', 'load_dts', 'rec_src']} rows={v.hub} />
        </div>
        <div className="overflow-x-auto rounded-2xl bg-canvas p-4">
          <div className="mb-2 text-sm font-semibold">sat_customer_sys1 ({v.sat.length})</div>
          <MiniTable columns={['hub_customer_hk', 'load_dts', 'hash_diff', 'name', 'tier']} rows={v.sat} highlight={(r) => r[1] === VAULT_BATCHES[s.step - 1]?.ts} />
        </div>
      </div>
      {v.log.length > 0 && (
        <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
          {v.log.map((l) => (
            <motion.li key={`${s.step}-${l}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`rounded-xl px-3 py-2 text-sm ${/inserted/.test(l) ? 'bg-good/15' : 'bg-canvas text-muted'}`}>
              {l}
            </motion.li>
          ))}
        </ul>
      )}
      <Hint>The hashes here are a short stand-in; the note's example uses MD5 over the trimmed, upper-cased keys.</Hint>
      <DocNote q={s.step === 0 ? N.hub : s.step === 1 ? [N.sat, N.insertOnly] : N.hashDiff} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 28: dbt node selection */

export const NOTES_DBT = {
  graph: [28, 'You write SELECT statements as models, and dbt builds the dependency graph from ref() and source(), then creates views and tables in the warehouse.'],
  select: [28, 'Node selection: by name, tag:, + for dependencies, wildcards, and several selectors combined.'],
  up: [28, "A leading + adds a model's ancestors, e.g. +fct_orders selects raw_orders, stg_orders and fct_orders."],
  down: [28, 'A trailing + adds its descendants, e.g. stg_orders+ selects stg_orders, fct_orders and customer_revenue.'],
  tagWild: [28, 'tag:finance picks models by tag, *_orders is a wildcard, and selectors separated by spaces are combined.'],
  incr: [28, 'incremental: on later runs only new or changed rows are processed.'],
  filter: [28, 'is_incremental() and {{ this }} let you limit data retrieval.'],
  slower: [28, 'Without that filter, an incremental model can be slower than a full rebuild, because of the extra scans of source and target.'],
  append: [28, "Insert only. Uniqueness doesn't matter."],
  upsert: [28, 'Insert and update, unique key.'],
  build: [28, 'dbt build ran seeds, models, snapshots, data tests and unit tests in DAG order, and skipped models downstream of a failed test'],
  testFail: [28, 'A test fails if it returns any rows.'],
  contract: [28, "With contract: {enforced: true}, dbt errors if the model's output doesn't match."],
} as const satisfies Record<string, DocQuote>
const D = NOTES_DBT

/** The note's `dbt ls` project: name → parents, plus tags. */
export const DBT_GRAPH: Record<string, { parents: string[]; kind: 'seed' | 'model'; tags: string[] }> = {
  raw_orders: { parents: [], kind: 'seed', tags: [] },
  stg_orders: { parents: ['raw_orders'], kind: 'model', tags: [] },
  fct_orders: { parents: ['stg_orders'], kind: 'model', tags: ['finance'] },
  customer_revenue: { parents: ['stg_orders'], kind: 'model', tags: [] },
}

/** A subset of dbt's selector syntax: names, *, tag:, leading/trailing +, space = union. */
export function dbtSelect(expr: string, g = DBT_GRAPH): string[] {
  const names = Object.keys(g)
  const children = (n: string) => names.filter((c) => g[c].parents.includes(n))
  const walk = (start: string, next: (n: string) => string[]) => {
    const seen = new Set<string>()
    const stack = [...next(start)]
    while (stack.length) {
      const n = stack.pop()!
      if (!seen.has(n)) seen.add(n), stack.push(...next(n))
    }
    return [...seen]
  }
  const out = new Set<string>()
  for (const raw of expr.trim().split(/\s+/).filter(Boolean)) {
    const up = raw.startsWith('+')
    const down = raw.endsWith('+')
    const core = raw.replace(/^\+|\+$/g, '')
    const base = core.startsWith('tag:')
      ? names.filter((n) => g[n].tags.includes(core.slice(4)))
      : names.filter((n) => new RegExp(`^${core.split('*').map((p) => p.replace(/[.?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(n))
    for (const b of base) {
      out.add(b)
      if (up) walk(b, (n) => g[n].parents).forEach((x) => out.add(x))
      if (down) walk(b, children).forEach((x) => out.add(x))
    }
  }
  return [...out].sort()
}

const DBT_POS: Record<string, [number, number]> = { raw_orders: [10, 50], stg_orders: [40, 50], fct_orders: [72, 22], customer_revenue: [72, 78] }
const SELECTORS = ['stg_orders', '+fct_orders', 'stg_orders+', 'tag:finance', '*_orders', 'fct_orders customer_revenue']

export function DbtSelectViz() {
  const [expr, setExpr] = useState('+fct_orders')
  const sel = dbtSelect(expr)
  const note = expr.startsWith('+') ? D.up : expr.trim().endsWith('+') ? D.down : /tag:|\*|\s/.test(expr.trim()) ? D.tagWild : D.select
  return (
    <Frame title="dbt node selection" hint="Pick or type a --select expression">
      <div className="flex flex-wrap gap-2">
        {SELECTORS.map((s) => (
          <button key={s} className={`rounded-full px-3 py-1.5 font-mono text-sm ${s === expr ? 'bg-ink text-white' : 'bg-canvas'}`} onClick={() => setExpr(s)} aria-pressed={s === expr}>
            {s}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 font-mono text-sm">
        <span className="text-muted">dbt ls --select</span>
        <input className="flex-1 rounded-xl bg-canvas px-3 py-2" value={expr} onChange={(e) => setExpr(e.target.value)} aria-label="Selector" />
      </label>
      <svg viewBox="0 0 100 100" className="mt-4 h-56 w-full" role="img" aria-label={`Selected: ${sel.join(', ') || 'nothing'}`}>
        {Object.entries(DBT_GRAPH).flatMap(([n, v]) => v.parents.map((p) => <line key={p + n} x1={DBT_POS[p][0] + 8} y1={DBT_POS[p][1]} x2={DBT_POS[n][0] - 8} y2={DBT_POS[n][1]} stroke="var(--color-line)" strokeWidth={0.8} />))}
        {Object.entries(DBT_GRAPH).map(([n, v]) => (
          <g key={n} transform={`translate(${DBT_POS[n][0]}, ${DBT_POS[n][1]})`}>
            <motion.rect x={-14} y={-7} width={28} height={14} rx={3} animate={{ fill: sel.includes(n) ? 'var(--color-p1)' : '#EEF0F7' }} />
            <text textAnchor="middle" y={-1} fontSize={3.2} fill={sel.includes(n) ? '#fff' : 'var(--color-ink)'} fontFamily="monospace">{n}</text>
            <text textAnchor="middle" y={4} fontSize={2.6} fill={sel.includes(n) ? '#fff' : 'var(--color-muted)'}>{v.kind}{v.tags.length ? ` · tag:${v.tags[0]}` : ''}</text>
          </g>
        ))}
      </svg>
      <Hint>Selected: {sel.length ? sel.join(', ') : 'nothing'}. This simulator covers the selector forms checked in the note with dbt ls.</Hint>
      <DocNote q={note} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 28: incremental strategies */

type Order = [number, string, string]
/** Yesterday's fct_orders and today's stg_orders, from the note's dbt project. */
export const INC_TARGET: Order[] = [[1, 'placed', '2025-01-01'], [2, 'shipped', '2025-01-01'], [3, 'returned', '2025-01-02']]
export const INC_SOURCE: Order[] = [[1, 'placed', '2025-01-01'], [2, 'returned', '2025-01-03'], [3, 'returned', '2025-01-02'], [4, 'placed', '2025-01-03']]
export type IncStrategy = 'full' | 'append' | 'delete+insert' | 'merge'

export function incrementalRun(strategy: IncStrategy, filter: boolean) {
  if (strategy === 'full') return { read: INC_SOURCE, result: [...INC_SOURCE] }
  const max = INC_TARGET.reduce((m, r) => (r[2] > m ? r[2] : m), '')
  const read = filter ? INC_SOURCE.filter((r) => r[2] > max) : INC_SOURCE
  const keep = strategy === 'append' ? INC_TARGET : INC_TARGET.filter((t) => !read.some((r) => r[0] === t[0]))
  const result = [...keep, ...read].sort((a, b) => a[0] - b[0] || a[2].localeCompare(b[2]))
  return { read, result }
}

export function DbtIncrementalViz() {
  const [strategy, setStrategy] = useState<IncStrategy>('delete+insert')
  const [filter, setFilter] = useState(true)
  const r = incrementalRun(strategy, filter)
  const dupes = new Set(r.result.map((x) => x[0])).size !== r.result.length
  return (
    <Frame title="An incremental run" hint="Order 2 changed and order 4 is new since yesterday">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Strategy" value={strategy} onChange={setStrategy} options={[{ value: 'full', label: 'Full rebuild' }, { value: 'append', label: 'append' }, { value: 'delete+insert', label: 'delete+insert' }, { value: 'merge', label: 'merge' }]} />
        {strategy !== 'full' && (
          <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setFilter((f) => !f)} aria-pressed={filter}>
            is_incremental() filter: {filter ? 'on' : 'off'}
          </button>
        )}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Yesterday's fct_orders</div>
          <MiniTable columns={['id', 'status', 'updated_at']} rows={strategy === 'full' ? [] : INC_TARGET} />
          {strategy === 'full' && <p className="text-sm text-muted">dropped and rebuilt</p>}
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Rows read from stg_orders</div>
          <MiniTable columns={['id', 'status', 'updated_at']} rows={r.read} />
        </div>
        <div className={`rounded-2xl p-3 ${dupes ? 'bg-bad/10' : 'bg-good/10'}`}>
          <div className="mb-2 text-sm font-semibold">fct_orders after the run</div>
          <MiniTable columns={['id', 'status', 'updated_at']} rows={r.result} highlight={(row) => r.result.filter((x) => x[0] === row[0]).length > 1} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Rows read from the source" value={r.read.length} />
        <Stat label="Rows in the target" value={r.result.length} tone={dupes ? 'var(--color-bad)' : undefined} />
      </div>
      <DocNote q={strategy === 'full' ? D.incr : strategy === 'append' ? D.append : filter ? [D.upsert, D.filter] : [D.upsert, D.slower]} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 28: dbt build with failures */

export type BuildStatus = 'success' | 'pass' | 'fail' | 'error' | 'skipped'
/** The note's second project: raw → stg (unique test) → mart, and a contracted model. Observed statuses with the defaults. */
export function dbtBuild(dupes: boolean, contractOk: boolean): [string, string, BuildStatus][] {
  const testOk = !dupes
  return [
    ['raw', 'seed', 'success'],
    ['stg', 'model', 'success'],
    ['unique_stg_id', 'test', testOk ? 'pass' : 'fail'],
    ['mart', 'model', testOk ? 'success' : 'skipped'],
    ['contracted', 'model', contractOk ? 'success' : 'error'],
  ]
}
const STATUS_TONE: Record<BuildStatus, string> = { success: 'var(--color-good)', pass: 'var(--color-good)', fail: 'var(--color-bad)', error: 'var(--color-bad)', skipped: 'var(--color-muted)' }

export function DbtBuildViz() {
  const [dupes, setDupes] = useState(true)
  const [contractOk, setContractOk] = useState(false)
  const rows = dbtBuild(dupes, contractOk)
  const s = useStepper(rows.length + 1, 900)
  return (
    <Frame title="What dbt build does when something fails" hint="Toggle the problems, then run the build" onReset={s.reset}>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => { setDupes((d) => !d); s.reset() }} aria-pressed={dupes}>
          Duplicate id in the seed: {dupes ? 'yes' : 'no'}
        </button>
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => { setContractOk((c) => !c); s.reset() }} aria-pressed={!contractOk}>
          contracted outputs {contractOk ? 'integer (matches)' : 'varchar (contract says integer)'}
        </button>
      </div>
      <StepControls s={s} labels={['Start', ...rows.map((r) => r[0])]} />
      <ol className="mt-4 space-y-2">
        {rows.map(([name, kind, status], i) => (
          <li key={name} className="flex items-center gap-3 rounded-xl bg-canvas px-4 py-2.5 font-mono text-sm">
            <span className="w-6 text-muted">{i + 1}</span>
            <span className="flex-1">{name} <span className="text-muted">({kind})</span></span>
            {s.step > i && (
              <motion.b initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ color: STATUS_TONE[status] }}>
                {status}
              </motion.b>
            )}
          </li>
        ))}
      </ol>
      <DocNote q={s.step <= 2 ? D.build : s.step <= 4 ? (dupes ? [D.testFail, D.build] : D.build) : contractOk ? D.build : D.contract} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 29: Snowflake */

export const NOTES_SNOWFLAKE = {
  microPart: [29, 'Storage: hybrid columnar storage in micro-partitions, each 50–500 MB of uncompressed data, managed automatically.'],
  prune: [29, 'Cloud services keep per-micro-partition metadata (min, max, count, distinct values) and use it to skip partitions at planning time.'],
  noPrune: [29, 'Use the query profile. "Partitions scanned ≈ partitions total" means no pruning. Consider a clustering key on the filter column, e.g. TXN_DATE.'],
  changes: [29, 'A stream records changes to a table, not a copy of the data.'],
  modes: [29, 'DEFAULT mode tracks inserts, updates and deletes. APPEND_ONLY = TRUE tracks inserts only.'],
  update: [29, 'An update shows up as a DELETE plus an INSERT, so consumers that handle deletes need extra logic.'],
  consumed: [29, 'Once a DML statement consumes the stream, those changes are gone from it. The next read sees only newer changes.'],
  retention: [29, 'Default retention is 1 day, up to 90 days on Enterprise Edition, set per database, schema or table. Longer retention costs storage.'],
  failsafe: [29, "After Time Travel expires, data enters Fail-safe for 7 days: Snowflake-managed disaster recovery that you can't query yourself."],
  zero: [29, 'This applies even when Time Travel retention is 0.'],
  transient: [29, 'The Cookbook is inconsistent on transient tables: one passage says Time Travel and Fail-safe are both disabled, another says transient tables support Time Travel but have no Fail-safe.'],
  scratch: [29, 'For staging or scratch data, use transient or temporary tables to avoid Fail-safe storage.'],
  queued: [29, "Queued queries mean you've hit concurrency limits. Scale out with a multi-cluster warehouse (MIN_CLUSTER_COUNT/MAX_CLUSTER_COUNT, SCALING_POLICY = STANDARD)."],
  spilled: [29, 'Bytes spilled to local, or worse remote, storage means not enough memory. Scale up to a larger size.'],
  compute: [29, 'Compute: virtual warehouses, separate from storage so workloads are isolated. Each scales independently.'],
} as const satisfies Record<string, DocQuote>
const S = NOTES_SNOWFLAKE

/** 8 micro-partitions of TXN_DATE (day of month). Arrival order: every partition spans most of the month; clustered: 4 consecutive days each. */
export function microPartitions(clustered: boolean): number[][] {
  return Array.from({ length: 8 }, (_, p) => (clustered ? [1, 2, 3, 4].map((d) => 4 * p + d) : [p + 1, 16 - p, 17 + p, 32 - p]))
}
/** Partitions whose min/max range can contain the filter value; the rest are pruned at planning time. */
export function prunePartitions(clustered: boolean, day: number) {
  const parts = microPartitions(clustered)
  const scanned = parts.map((v, i) => [i, v] as const).filter(([, v]) => Math.min(...v) <= day && day <= Math.max(...v)).map(([i]) => i)
  return { parts, scanned }
}

export function SfPruningViz() {
  const [clustered, setClustered] = useState(false)
  const [day, setDay] = useState(10)
  const { parts, scanned } = prunePartitions(clustered, day)
  return (
    <Frame title="Pruning micro-partitions" hint={`SELECT … WHERE TXN_DATE = day ${day}`}>
      <div className="flex flex-wrap items-center gap-4">
        <Seg label="Table layout" value={clustered ? 'c' : 'u'} onChange={(v) => setClustered(v === 'c')} options={[{ value: 'u', label: 'Loaded in arrival order' }, { value: 'c', label: 'Clustered by TXN_DATE' }]} />
        <label className="flex items-center gap-2 text-sm">
          Filter day
          <input type="range" min={1} max={32} value={day} onChange={(e) => setDay(+e.target.value)} aria-label="Filter day" />
          <b className="w-6 tabular-nums">{day}</b>
        </label>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {parts.map((v, i) => {
          const hit = scanned.includes(i)
          return (
            <motion.div key={i} animate={{ opacity: hit ? 1 : 0.35, scale: hit ? 1 : 0.96 }} className={`rounded-2xl p-3 ring-2 ${hit ? 'bg-p1/10 ring-p1' : 'bg-canvas ring-transparent'}`}>
              <div className="text-xs font-semibold">micro-partition {i + 1}</div>
              <div className="mt-1 font-mono text-xs text-muted">min {Math.min(...v)} · max {Math.max(...v)}</div>
              <div className="mt-1 text-xs font-semibold" style={{ color: hit ? 'var(--color-p1)' : 'var(--color-muted)' }}>{hit ? 'scanned' : 'pruned'}</div>
            </motion.div>
          )
        })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Partitions scanned" value={scanned.length} tone={scanned.length === parts.length ? 'var(--color-bad)' : 'var(--color-good)'} />
        <Stat label="Partitions total" value={parts.length} />
      </div>
      <DocNote q={scanned.length === parts.length ? S.noPrune : [S.microPart, S.prune]} />
    </Frame>
  )
}

export type StreamRow = { action: 'INSERT' | 'DELETE'; row: string }
export type StreamState = { pending: StreamRow[]; consumed: StreamRow[]; table: Record<number, string>; next: number; reads: number }
export type StreamEvent = 'insert' | 'update' | 'consume'
const NAMES = ['Jane Doe', 'Alpha', 'Beta', 'Gamma', 'Delta']
export const STREAM_START: StreamState = { pending: [], consumed: [], table: {}, next: 1, reads: 0 }

/** The note's stream model: inserts are recorded; an update is DELETE + INSERT unless append-only; consuming empties the stream. */
export function streamStep(s: StreamState, e: StreamEvent, appendOnly: boolean): StreamState {
  if (e === 'insert') {
    const name = NAMES[(s.next - 1) % NAMES.length]
    return { ...s, table: { ...s.table, [s.next]: name }, next: s.next + 1, pending: [...s.pending, { action: 'INSERT', row: `${s.next}, ${name}` }] }
  }
  if (e === 'update') {
    const id = Number(Object.keys(s.table)[0])
    if (!id) return s
    const old = s.table[id]
    const neu = old === 'John Smith' ? 'Jane Doe' : 'John Smith'
    const table = { ...s.table, [id]: neu }
    return appendOnly ? { ...s, table } : { ...s, table, pending: [...s.pending, { action: 'DELETE', row: `${id}, ${old}` }, { action: 'INSERT', row: `${id}, ${neu}` }] }
  }
  return { ...s, consumed: s.pending, pending: [], reads: s.reads + 1 }
}

export function SfStreamViz() {
  const [appendOnly, setAppendOnly] = useState(false)
  const [s, setS] = useState(STREAM_START)
  const [last, setLast] = useState<StreamEvent | null>(null)
  const act = (e: StreamEvent) => {
    setS((cur) => streamStep(cur, e, appendOnly))
    setLast(e)
  }
  const note = last === 'consume' ? S.consumed : last === 'update' ? (appendOnly ? S.modes : S.update) : last === 'insert' ? S.changes : S.modes
  return (
    <Frame title="A stream on customer_staging" hint="Change the table, then consume the stream" onReset={() => { setS(STREAM_START); setLast(null) }}>
      <div className="flex flex-wrap items-center gap-2">
        <Seg label="Stream mode" value={appendOnly ? 'ao' : 'def'} onChange={(v) => { setAppendOnly(v === 'ao'); setS(STREAM_START); setLast(null) }} options={[{ value: 'def', label: 'DEFAULT' }, { value: 'ao', label: 'APPEND_ONLY = TRUE' }]} />
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => act('insert')}>INSERT a row</button>
        <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => act('update')} disabled={!Object.keys(s.table).length}>UPDATE row 1</button>
        <button className="btn btn-primary !py-1.5 text-sm" onClick={() => act('consume')}>Consume (INSERT … SELECT FROM stream)</button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">customer_staging</div>
          <MiniTable columns={['id', 'name']} rows={Object.entries(s.table).map(([id, n]) => [Number(id), n])} />
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Stream (pending changes)</div>
          <MiniTable columns={['METADATA$ACTION', 'row']} rows={s.pending.map((r) => [r.action, r.row])} highlight={(r) => r[0] === 'DELETE'} />
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <div className="mb-2 text-sm font-semibold">Last consume read {s.reads ? `(read ${s.reads})` : ''}</div>
          <MiniTable columns={['METADATA$ACTION', 'row']} rows={s.consumed.map((r) => [r.action, r.row])} />
          {s.reads > 0 && !s.consumed.length && <p className="text-sm text-muted">zero rows</p>}
        </div>
      </div>
      <Hint>A model of the behaviour the Cookbook narrates, not Snowflake itself.</Hint>
      <DocNote q={note} />
    </Frame>
  )
}

export type TableKind = 'permanent' | 'transient' | 'temporary'
/** Days of Time Travel you can query yourself, then days of Fail-safe only Snowflake can use. */
export function retentionWindow(kind: TableKind, days: number) {
  return { timeTravel: kind === 'permanent' ? Math.max(0, Math.min(90, days)) : null, failSafe: kind === 'permanent' ? 7 : 0 }
}

export function SfTimeTravelViz() {
  const [kind, setKind] = useState<TableKind>('permanent')
  const [days, setDays] = useState(1)
  const w = retentionWindow(kind, days)
  const tt = w.timeTravel ?? 0
  const total = Math.max(tt + w.failSafe, 10)
  return (
    <Frame title="How long can a change be undone?" hint="Pick a table type and a retention">
      <div className="flex flex-wrap items-center gap-4">
        <Seg label="Table type" value={kind} onChange={setKind} options={[{ value: 'permanent', label: 'Permanent' }, { value: 'transient', label: 'Transient' }, { value: 'temporary', label: 'Temporary' }]} />
        {kind === 'permanent' && (
          <label className="flex items-center gap-2 text-sm">
            DATA_RETENTION_TIME_IN_DAYS
            <input type="range" min={0} max={90} value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Retention days" />
            <b className="w-6 tabular-nums">{days}</b>
          </label>
        )}
      </div>
      <div className="mt-5 flex h-12 w-full overflow-hidden rounded-xl bg-canvas text-xs font-semibold text-white" aria-label="Retention timeline">
        <motion.div animate={{ width: `${(tt / total) * 100}%` }} className="flex items-center justify-center bg-p1">{tt > 0 && `Time Travel ${tt}d`}</motion.div>
        <motion.div animate={{ width: `${(w.failSafe / total) * 100}%` }} className="flex items-center justify-center bg-p4">{w.failSafe > 0 && 'Fail-safe 7d'}</motion.div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Days you can query or UNDROP yourself" value={w.timeTravel ?? 'see note'} />
        <Stat label="Days only Snowflake can recover" value={w.failSafe} />
      </div>
      <DocNote q={kind === 'permanent' ? (days === 0 ? [S.failsafe, S.zero] : [S.retention, S.failsafe]) : kind === 'transient' ? [S.transient, S.scratch] : S.scratch} />
    </Frame>
  )
}

export function SfWarehouseViz() {
  const [queued, setQueued] = useState(6)
  const [spilled, setSpilled] = useState(0)
  const out = queued > 0
  const up = spilled > 0
  const clusters = out ? Math.min(3, 1 + Math.ceil(queued / 4)) : 1
  return (
    <Frame title="Scale up or scale out?" hint="Read the symptoms from the query profile">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">Queued queries: <b>{queued}</b>
          <input className="w-full" type="range" min={0} max={12} value={queued} onChange={(e) => setQueued(+e.target.value)} aria-label="Queued queries" />
        </label>
        <label className="text-sm">GB spilled to remote storage: <b>{spilled}</b>
          <input className="w-full" type="range" min={0} max={40} value={spilled} onChange={(e) => setSpilled(+e.target.value)} aria-label="GB spilled" />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        {Array.from({ length: clusters }, (_, i) => (
          <motion.div key={i} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-p1/15 px-4 py-3 text-center text-sm font-semibold" style={{ width: up ? 150 : 110, height: up ? 96 : 70 }}>
            cluster {i + 1}
            <div className="text-xs font-normal text-muted">{up ? 'larger size' : 'same size'}</div>
          </motion.div>
        ))}
      </div>
      <Hint>{!out && !up ? 'No queueing and no spilling: leave the warehouse as it is.' : `Recommendation: ${[out && 'scale out (more clusters)', up && 'scale up (bigger size)'].filter(Boolean).join(' and ')}.`}</Hint>
      <DocNote q={out && up ? [S.queued, S.spilled] : out ? S.queued : up ? S.spilled : S.compute} />
    </Frame>
  )
}

/* ---------------------------------------------------------------- 30: Cortex Search */

export const NOTES_CORTEX = {
  hybrid: [30, 'Managed "fuzzy" search that runs vector and keyword search together.'],
  attrs: [30, 'ATTRIBUTES lists columns returned with results or usable as filters.'],
  lag: [30, 'TARGET_LAG sets how fresh the index is kept.'],
  preview: [30, 'Use SNOWFLAKE.CORTEX.SEARCH_PREVIEW(service, json). The JSON has query, columns, an optional filter (e.g. @eq on an attribute) and limit.'],
} as const satisfies Record<string, DocQuote>

export const SEARCH_COLUMNS = ['REGION', 'AGENT_ID'] as const

export function searchServiceSql(attrs: string[], lag: string) {
  return `CREATE OR REPLACE CORTEX SEARCH SERVICE transcript_search_service
  ON transcript_text${attrs.length ? ` ATTRIBUTES ${attrs.map((a) => a.toLowerCase()).join(', ')}` : ''}
  WAREHOUSE = cortex_search_wh TARGET_LAG = '${lag}'
  EMBEDDING_MODEL = 'snowflake-arctic-embed-l-v2.0'
  AS (SELECT transcript_text, region, agent_id FROM support_transcripts);`
}

export function previewBody(query: string, filterCol: string, value: string, limit: number) {
  const body: Record<string, unknown> = { query, columns: ['TRANSCRIPT_TEXT', 'REGION', 'AGENT_ID'] }
  if (filterCol) body.filter = { '@eq': { [filterCol]: value } }
  body.limit = limit
  return JSON.stringify(body)
}

/** The checks from the note's Python block: valid JSON, known keys, integer limit, filters only on declared attributes. */
export function validatePreview(body: string, attributes: readonly string[]): string | null {
  let req: Record<string, unknown>
  try {
    req = JSON.parse(body)
  } catch {
    return 'not valid JSON'
  }
  const extra = Object.keys(req).filter((k) => !['query', 'columns', 'filter', 'limit'].includes(k))
  if (extra.length) return `unknown key ${extra[0]}`
  if (!Number.isInteger(req.limit)) return 'limit must be an integer'
  const eq = (req.filter as { '@eq'?: Record<string, unknown> } | undefined)?.['@eq'] ?? {}
  const bad = Object.keys(eq).filter((k) => !attributes.includes(k))
  return bad.length ? `${bad[0]} is not in the service's ATTRIBUTES` : null
}

export function CortexSearchViz() {
  const [attrs, setAttrs] = useState<string[]>(['REGION', 'AGENT_ID'])
  const [lag, setLag] = useState('1 day')
  const [filterCol, setFilterCol] = useState('REGION')
  const body = previewBody('service problem', filterCol, filterCol === 'AGENT_ID' ? 'A-7' : 'North America', 3)
  const err = validatePreview(body, attrs)
  const toggle = (a: string) => setAttrs((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]))
  return (
    <Frame title="Define a search service, then query it" hint="Change ATTRIBUTES and the filter">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">ATTRIBUTES</span>
        {SEARCH_COLUMNS.map((a) => (
          <label key={a} className="inline-flex items-center gap-1.5 font-mono">
            <input type="checkbox" checked={attrs.includes(a)} onChange={() => toggle(a)} /> {a.toLowerCase()}
          </label>
        ))}
        <Seg label="TARGET_LAG" value={lag} onChange={setLag} options={[{ value: '1 hour', label: "'1 hour'" }, { value: '1 day', label: "'1 day'" }]} />
      </div>
      <pre className="mt-4 overflow-x-auto rounded-2xl bg-ink p-4 font-mono text-[0.78rem] leading-relaxed text-[#E6E8F5]" aria-label="Service definition">{searchServiceSql(attrs, lag)}</pre>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">Filter with @eq on</span>
        <Seg label="Filter column" value={filterCol} onChange={setFilterCol} options={[{ value: '', label: 'no filter' }, { value: 'REGION', label: 'REGION' }, { value: 'AGENT_ID', label: 'AGENT_ID' }, { value: 'TRANSCRIPT_TEXT', label: 'TRANSCRIPT_TEXT' }]} />
      </div>
      <pre className="mt-3 overflow-x-auto rounded-2xl bg-canvas p-4 font-mono text-[0.78rem]" aria-label="Request body">SNOWFLAKE.CORTEX.SEARCH_PREVIEW('transcript_search_service', '{body}')</pre>
      <motion.p key={String(err)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`mt-3 inline-block rounded-full px-3 py-1 text-sm font-semibold ${err ? 'bg-bad/15 text-bad' : 'bg-good/15 text-good'}`}>
        {err ? `Invalid request: ${err}` : 'Valid request'}
      </motion.p>
      <Hint>The checks are the ones in the note's Python block; nothing here runs against Snowflake.</Hint>
      <DocNote q={err ? N_C.attrs : filterCol ? [N_C.preview, N_C.hybrid] : [N_C.preview, N_C.lag]} />
    </Frame>
  )
}
const N_C = NOTES_CORTEX
