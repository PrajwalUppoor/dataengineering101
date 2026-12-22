// @vitest-environment happy-dom
/** The Python lab component, driven by a learner, running real Python (Pyodide, Node build). */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PyLab } from '../../src/components/PyLab'
import { moduleBySlug } from '../../src/content'
import { nodePython } from '../pyodide'
import { renderAt, useFreshState } from './helpers'

useFreshState()

const lab = moduleBySlug('python-native-features')!.sections.find((s) => s.pylab?.title === 'groupby is not GROUP BY')!.pylab!
const editor = () => screen.getByRole('textbox', { name: 'Python code' }) as HTMLTextAreaElement

describe('Python lab', () => {
  it('runs the starting code, reports a mismatch, then passes with the fix', async () => {
    render(<PyLab lab={lab} engine={nodePython} />)
    expect(editor().value).toBe(lab.start)
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    expect(screen.getByText(/Starting Python/)).toBeTruthy()
    await waitFor(() => expect(screen.getByText('Not yet: the output differs from the expected output')).toBeTruthy(), { timeout: 60_000 })
    expect(screen.getByLabelText('Your output').textContent!.trimEnd()).toBe('eu 1\nus 1\neu 1')
    fireEvent.change(editor(), { target: { value: lab.solution } })
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(screen.getByText('Matches the expected output')).toBeTruthy())
    expect(screen.getByLabelText('Your output').textContent!.trimEnd()).toBe(lab.expect)
  }, 90_000)

  it('shows Python errors, the setup code, the expected output, the solution and reset', async () => {
    render(<PyLab lab={lab} engine={nodePython} />)
    fireEvent.change(editor(), { target: { value: 'print(undefined_name)' } })
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/NameError: name 'undefined_name' is not defined/), { timeout: 60_000 })
    expect(screen.getByRole('alert').textContent).not.toMatch(/_pyodide|pyodide\.asm/)
    fireEvent.click(screen.getByRole('button', { name: /Show the setup code/ }))
    expect(screen.getByLabelText('Setup code').textContent).toContain('events = [')
    fireEvent.click(screen.getByRole('button', { name: /Show the expected output/ }))
    expect(screen.getByLabelText('Expected output').textContent).toBe(lab.expect)
    fireEvent.click(screen.getByRole('button', { name: 'Show solution' }))
    expect(editor().value).toBe(lab.solution)
    await waitFor(() => expect(screen.getByText('Matches the expected output')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }))
    expect(editor().value).toBe(lab.start)
    expect(screen.queryByLabelText('Your output')).toBeNull()
  }, 90_000)

  it('reports a runtime that fails to start', async () => {
    render(<PyLab lab={lab} engine={() => Promise.reject(new Error('no wasm here'))} />)
    fireEvent.click(screen.getByRole('button', { name: /Run/ }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('no wasm here'))
  })

  it('appears inside the Python lesson with its citation and package note', () => {
    renderAt('/learn/python-native-features')
    expect(screen.getAllByText(/Python lab:/).length).toBe(3)
    expect(screen.getByText(/Runs real Python \(Pyodide\) in your browser with pydantic/)).toBeTruthy()
    expect(screen.getByText(/From our research notes on:/)).toBeTruthy()
  })
})
