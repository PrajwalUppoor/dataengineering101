// @vitest-environment happy-dom
/** Hands-on lab flows: playground, builder, case studies, concept gallery and the twin view. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { TwinView } from '../../src/components/lab/TwinView'
import { CASES } from '../../src/lib/engine/cases'
import { runScript } from '../../src/lib/engine/runner'
import { progress } from '../../src/lib/progress'
import { renderAt, useFreshState } from './helpers'

useFreshState()

const editor = () => screen.getByRole('textbox', { name: 'PySpark script' }) as HTMLTextAreaElement
const log = () => screen.getByRole('log', { name: 'Output' })

describe('playground', () => {
  it('runs the script and shows output and the digital twin', async () => {
    const { user } = renderAt('/lab/playground')
    fireEvent.change(editor(), { target: { value: 'spark.table("dept").show()' } })
    await user.click(screen.getByRole('button', { name: /^Run/ }))
    await waitFor(() => expect(log().textContent).toContain('Analytics'))
    expect(screen.getByRole('region', { name: 'Digital twin' })).toBeTruthy()
    expect(screen.getByText('Jobs (= actions)')).toBeTruthy()
  })

  it('Ctrl+Enter runs, Tab inserts four spaces, and errors point at the line', async () => {
    renderAt('/lab/playground')
    fireEvent.change(editor(), { target: { value: 'x = 1\nprint(y)' } })
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(log().textContent).toMatch(/Line 2: NameError/))
    editor().setSelectionRange(0, 0)
    fireEvent.keyDown(editor(), { key: 'Tab' })
    expect(editor().value.startsWith('    x = 1')).toBe(true)
  })

  it('loads an example and keeps the code between visits', async () => {
    const { user, unmount } = renderAt('/lab/playground')
    await user.selectOptions(screen.getByLabelText('Load an example'), 'joins')
    expect(editor().value).toContain('broadcast(df_products)')
    await waitFor(() => expect(screen.getAllByText(/BroadcastHashJoin/).length).toBeGreaterThan(0))
    unmount()
    renderAt('/lab/playground')
    expect(editor().value).toContain('broadcast(df_products)')
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }))
    expect(editor().value).toContain('df_filtered')
  })

  it('changing the cluster re-runs the simulation', async () => {
    const { user } = renderAt('/lab/playground')
    fireEvent.change(editor(), { target: { value: 'spark.table("orders").groupBy("state").count().show()' } })
    await user.click(screen.getByRole('button', { name: /^Run/ }))
    await waitFor(() => expect(screen.getByText(/AQE off/)).toBeTruthy())
    await user.click(screen.getByRole('checkbox', { name: /Adaptive Query Execution/ }))
    await waitFor(() => expect(screen.getByText(/AQE on/)).toBeTruthy())
  })

  it('the dataset browser shows schemas and inserts read code', async () => {
    const { user } = renderAt('/lab/playground')
    await user.click(screen.getByRole('button', { name: /^Employees/ }))
    expect(screen.getByText('/data/employee.csv')).toBeTruthy()
    expect(screen.getByText(/Exactly employee_data from lesson 9/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Insert code to read Employees' }))
    expect(editor().value).toContain('employee_df = spark.read.csv("/data/employee.csv", header=True, inferSchema=True)')
  })

  it('opens code sent from the builder and runs it', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/lab/playground', state: { code: 'spark.table("dept").count()' } }]}>
        <PlaygroundOnly />
      </MemoryRouter>,
    )
    await waitFor(() => expect(log().textContent).toContain('4'))
  })
})

import Playground from '../../src/pages/Playground'
function PlaygroundOnly() {
  return <Playground />
}

describe('scenario builder', () => {
  const code = () => [...document.querySelectorAll('pre')].find((p) => p.textContent!.includes('from pyspark.sql.functions'))!.textContent!
  it('presets change the pipeline and the generated code', async () => {
    const { user } = renderAt('/lab/builder')
    expect(code()).toContain('groupBy("state")')
    await user.click(screen.getByRole('button', { name: 'Margin by category (join)' }))
    expect(code()).toContain('products = spark.read.csv("/data/products_12mb.csv"')
    expect(code()).toContain('df = df.join(products, "product_id", "inner")')
  })

  it('adds, edits, moves and removes steps', async () => {
    const { user } = renderAt('/lab/builder')
    await user.click(screen.getByRole('button', { name: /^Limit$/ }))
    expect(code()).toContain('df = df.limit(10)')
    const limit = screen.getAllByRole('spinbutton', { name: 'number' }).at(-1)!
    fireEvent.change(limit, { target: { value: '3' } })
    expect(code()).toContain('df = df.limit(3)')
    const ups = screen.getAllByRole('button', { name: 'Move step up' })
    await user.click(ups.at(-1)!)
    expect(code().indexOf('limit(3)')).toBeLessThan(code().indexOf('orderBy'))
    const removes = screen.getAllByRole('button', { name: 'Remove step' })
    await user.click(removes[removes.length - 2])
    expect(code()).not.toContain('limit(3)')
  })

  it('marks wide steps as shuffles and counts stages', async () => {
    renderAt('/lab/builder')
    expect(screen.getAllByText('shuffle: new stage').length).toBe(2)
    expect(within(screen.getByText('Stages in the job').parentElement!).getByText('3')).toBeTruthy()
  })

  it('switching the sink to a partitioned write and toggling AQE', async () => {
    const { user } = renderAt('/lab/builder')
    await user.selectOptions(screen.getByLabelText('action'), 'write')
    await user.selectOptions(screen.getByLabelText('partition by'), 'state')
    expect(code()).toContain('df.write.mode("overwrite").partitionBy("state").format("parquet").save("/lake/output")')
    await user.click(screen.getByRole('checkbox', { name: 'AQE' }))
    expect(code()).toContain('spark.conf.set("spark.sql.adaptive.enabled", True)')
  })

  it('shows the step that breaks and changing the source resets steps', async () => {
    const { user } = renderAt('/lab/builder')
    await user.selectOptions(screen.getByLabelText('source dataset'), 'dept')
    expect(code()).not.toContain('df.filter(')
    expect(code()).toContain('df = spark.read.csv("/data/dept.csv"')
    await user.click(screen.getByRole('button', { name: /^Filter rows$/ }))
    fireEvent.change(screen.getByLabelText('value'), { target: { value: '100' } })
    expect(code()).toContain('df.filter(col("dept_id") == 100)')
  })

  it('"Open in playground" carries the code over', async () => {
    const { user } = renderAt('/lab/builder')
    await user.click(screen.getByRole('button', { name: /Open in playground/ }))
    await waitFor(() => expect(editor().value).toContain('groupBy("state")'))
  })
})

describe('case studies', () => {
  it('lists every case', () => {
    renderAt('/lab/cases')
    for (const c of CASES) expect(screen.getByRole('heading', { name: c.title })).toBeTruthy()
  })

  it('hints reveal one at a time and the solution can be revealed', async () => {
    const c = CASES[0]
    const { user } = renderAt(`/lab/cases/${c.id}`)
    expect(screen.getByText(`0/${c.hints.length}`)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show a hint' }))
    expect(screen.getByText(c.hints[0].text, { exact: false })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Reveal the reference solution/ }))
    expect(screen.getAllByText(/total_sales/).length).toBeGreaterThan(0)
  })

  it('the starter fails some checks; the solution solves the case and awards XP', async () => {
    const c = CASES.find((x) => x.id === 'fraud-velocity')!
    const { user } = renderAt(`/lab/cases/${c.id}`)
    await user.click(screen.getByRole('button', { name: /Check my solution/ }))
    await waitFor(() => expect(screen.getByText(/of \d+ checks pass/)).toBeTruthy())
    fireEvent.change(editor(), { target: { value: c.solution } })
    await user.click(screen.getByRole('button', { name: /Check my solution/ }))
    await waitFor(() => expect(screen.getByText('Case solved. +100 XP')).toBeTruthy())
    expect(progress.get().solvedCases).toEqual(['fraud-velocity'])
    expect(screen.getByRole('link', { name: /Next case/ })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Restore starter/ }))
    expect(editor().value).toBe(c.starter)
  })

  it('Run shows output without grading; unknown cases show not-found', async () => {
    const { user, unmount } = renderAt('/lab/cases/top-earners')
    await user.click(screen.getByRole('button', { name: /^Run$/ }))
    await waitFor(() => expect(log().textContent).toContain('emp_id'))
    expect(screen.queryByText(/checks pass/)).toBeNull()
    unmount()
    renderAt('/lab/cases/nope')
    expect(screen.getByText('This partition is empty')).toBeTruthy()
  })

  it('solved cases are marked in the list', () => {
    progress.solveCase('top-states')
    renderAt('/lab/cases')
    expect(screen.getAllByText('Solved')).toHaveLength(1)
  })
})

describe('lab hub and concept gallery', () => {
  it('the hub links to every lab section', () => {
    renderAt('/lab')
    for (const name of [/Playground/, /Scenario builder/, /Case studies/, /Concept simulators/]) expect(screen.getAllByRole('link', { name }).length).toBeGreaterThan(0)
  })
  it('old ?item= links redirect to the concept gallery', () => {
    renderAt('/lab?item=9-5-sim')
    expect(screen.getByRole('heading', { level: 1, name: 'Concept simulators' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Joins' })).toBeTruthy()
  })
  it('filters by text and kind and opens an item', async () => {
    const { user } = renderAt('/lab/concepts')
    await user.click(screen.getByRole('radio', { name: 'Exercises' }))
    expect(screen.queryByRole('button', { name: /HDFS architecture/ })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Simulators' }))
    await user.type(screen.getByRole('textbox', { name: 'Filter concepts' }), 'garbage')
    await user.click(screen.getByRole('button', { name: /Garbage collection/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'Garbage collection' })).toBeTruthy()
    await user.clear(screen.getByRole('textbox', { name: 'Filter concepts' }))
    await user.type(screen.getByRole('textbox', { name: 'Filter concepts' }), 'zzqq')
    expect(screen.getByText(/No concept matches/)).toBeTruthy()
  })
})

describe('twin view', () => {
  it('selects jobs, replays the timeline and links findings to lessons', async () => {
    const r = runScript('o = spark.table("orders")\no.groupBy("state").count().show()\no.count()')
    render(
      <MemoryRouter>
        <TwinView report={r.report} />
      </MemoryRouter>,
    )
    const rows = screen.getAllByRole('row').slice(1)
    fireEvent.click(rows[1])
    expect(screen.getByRole('heading', { name: /Job 1:/ })).toBeTruthy()
    fireEvent.click(rows[0])
    expect(screen.getByRole('heading', { name: /Job 0:/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Replay job/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Stop/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Stop/ }))
    expect(screen.getAllByRole('link', { name: /Lesson 18/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('img', { name: /Task timeline for job 0/ })).toBeTruthy()
  })
  it('says what to do when there are no jobs', () => {
    render(
      <MemoryRouter>
        <TwinView report={runScript('x = 1').report} />
      </MemoryRouter>,
    )
    expect(screen.getByText('No jobs yet')).toBeTruthy()
  })
  it('shows a failed job in red with the error', () => {
    render(
      <MemoryRouter>
        <TwinView report={runScript('spark = SparkSession.builder.config("spark.driver.memory", "500mb").getOrCreate()\nspark.read.csv("/data/orders_1gb.csv", header=True).collect()').report} />
      </MemoryRouter>,
    )
    expect(screen.getAllByText(/OutOfMemoryError/).length).toBeGreaterThan(0)
  })
})

describe('scenario builder: every step type through the UI', () => {
  const code = () => [...document.querySelectorAll('pre')].find((p) => p.textContent!.includes('from pyspark.sql.functions'))!.textContent!
  const lastCard = () => screen.getAllByRole('button', { name: 'Remove step' }).at(-1)!.closest('div.rounded-2xl') as HTMLElement
  it.each(['Filter rows', 'Select columns', 'Add a column', 'Group & aggregate', 'Join a dataset', 'Sort', 'Limit', 'Repartition', 'Coalesce', 'Drop duplicates', 'Cache'])('%s', async (label) => {
    const { user } = renderAt('/lab/builder')
    await user.click(screen.getByRole('button', { name: new RegExp(`^${label.replace('&', '&')}$`) }))
    const card = lastCard()
    // work every control on the new step's card
    for (const sel of [...card.querySelectorAll('select')]) for (const o of [...sel.options].slice(0, 6)) fireEvent.change(sel, { target: { value: o.value } })
    for (const inp of [...card.querySelectorAll<HTMLInputElement>('input')]) {
      if (inp.type === 'checkbox') fireEvent.click(inp)
      else fireEvent.change(inp, { target: { value: inp.type === 'number' ? '3' : 'v1' } })
    }
    for (const chip of [...card.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].slice(0, 3)) fireEvent.click(chip)
    const more = within(card).queryByRole('button', { name: /another aggregate/ })
    if (more) {
      fireEvent.click(more)
      fireEvent.click(within(lastCard()).getAllByRole('button', { name: 'remove aggregate' })[0])
    }
    expect(code()).toMatch(/df = df\./)
    expect(screen.getByRole('region', { name: 'Digital twin' })).toBeTruthy()
  })
  it('every formula of "Add a column" generates code', async () => {
    const { user } = renderAt('/lab/builder')
    await user.click(screen.getByRole('button', { name: /^Add a column$/ }))
    const formula = within(lastCard()).getByLabelText('formula')
    for (const [mode, frag] of [['subtract', ' - col('], ['when', 'when(col('], ['upper', 'upper(col('], ['round', 'round(col('], ['multiply', ' * col(']]) {
      fireEvent.change(formula, { target: { value: mode } })
      expect(code()).toContain(frag)
    }
  })
  it('count() and write sinks', async () => {
    const { user } = renderAt('/lab/builder')
    await user.selectOptions(screen.getByLabelText('action'), 'count')
    expect(code()).toContain('df.count()')
    await user.selectOptions(screen.getByLabelText('action'), 'write')
    await user.selectOptions(screen.getByLabelText('format'), 'csv')
    fireEvent.change(screen.getByLabelText('path'), { target: { value: '/out/x' } })
    expect(code()).toContain('.format("csv").save("/out/x")')
    await user.selectOptions(screen.getByLabelText('action'), 'show')
    expect(code()).toContain('df.show(10)')
  })
})
