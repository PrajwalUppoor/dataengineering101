// @vitest-environment happy-dom
/** The SQL lab component, driven by a learner, running real DuckDB (Node build). */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SqlLab } from '../../src/components/SqlLab'
import { moduleBySlug } from '../../src/content'
import { nodeQuery } from '../duckdb'
import { renderAt, useFreshState } from './helpers'

useFreshState()

const lab = moduleBySlug('sql-for-data-engineering')!.sections.find((s) => s.lab?.title === 'The NOT IN trap')!.lab!
const editor = () => screen.getByRole('textbox', { name: 'SQL query' }) as HTMLTextAreaElement

describe('SQL lab', () => {
  it('runs the starting query, reports a mismatch, then passes with the fix', async () => {
    render(<SqlLab lab={lab} engine={nodeQuery} />)
    expect(editor().value).toBe(lab.start)
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(screen.getByText(/Not yet: you got 0 row\(s\), expected 2/)).toBeTruthy())
    fireEvent.change(editor(), { target: { value: lab.solution } })
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('Matches the expected result')).toBeTruthy())
    const grid = screen.getByRole('table', { name: 'Your result' })
    expect(grid.textContent).toContain('Bo')
    expect(grid.textContent).toContain('Cy')
  })

  it('shows SQL errors, the setup tables, the expected result, the solution and reset', async () => {
    render(<SqlLab lab={lab} engine={nodeQuery} />)
    fireEvent.change(editor(), { target: { value: 'SELECT * FROM nowhere' } })
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/nowhere/))
    fireEvent.click(screen.getByRole('button', { name: /Show the tables/ }))
    expect(screen.getByLabelText('Setup SQL').textContent).toContain('CREATE TABLE customers')
    fireEvent.click(screen.getByRole('button', { name: /Show the expected result/ }))
    expect(screen.getByRole('table', { name: 'Expected result' }).textContent).toContain('Cy')
    fireEvent.click(screen.getByRole('button', { name: 'Show solution' }))
    expect(editor().value).toBe(lab.solution)
    await waitFor(() => expect(screen.getByText('Matches the expected result')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }))
    expect(editor().value).toBe(lab.start)
    expect(screen.queryByRole('table', { name: 'Your result' })).toBeNull()
  })

  it('reports an engine that fails to start', async () => {
    render(<SqlLab lab={lab} engine={() => Promise.reject(new Error('no wasm here'))} />)
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('no wasm here'))
  })

  it('appears inside the SQL lesson with its citation', () => {
    renderAt('/learn/sql-for-data-engineering')
    expect(screen.getAllByText(/SQL lab:/).length).toBeGreaterThanOrEqual(6)
    expect(screen.getByText('Source: SQLDA ch8 §Understanding Order of SQL Clause Evaluation')).toBeTruthy()
    expect(screen.getByText(/From our research notes on:/)).toBeTruthy()
  })
})
