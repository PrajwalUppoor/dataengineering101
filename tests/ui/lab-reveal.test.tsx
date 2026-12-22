// @vitest-environment happy-dom
/** On most screens the output sits below the editor, so Run has to bring it into view. */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderAt, useFreshState } from './helpers'

useFreshState()

let scrolled: Element[] = []
beforeEach(() => {
  scrolled = []
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
    scrolled.push(this)
  })
})
afterEach(() => vi.restoreAllMocks())

const editor = () => screen.getByRole('textbox', { name: 'PySpark script' })
const log = () => screen.getByRole('log', { name: 'Output' })

describe('running code reveals the result', () => {
  it('playground: the Run button scrolls to the output', async () => {
    const { user } = renderAt('/lab/playground')
    await user.click(screen.getByRole('button', { name: /^Run/ }))
    await waitFor(() => expect(scrolled).toContain(log()))
  })

  it('playground: Ctrl+Enter scrolls to the output', async () => {
    renderAt('/lab/playground')
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(scrolled).toContain(log()))
  })

  it('playground: changing the cluster re-runs without moving the page', async () => {
    const { user } = renderAt('/lab/playground')
    fireEvent.change(editor(), { target: { value: 'spark.table("orders").groupBy("state").count().show()' } })
    await user.click(screen.getByRole('button', { name: /^Run/ }))
    await waitFor(() => expect(screen.getByText(/AQE off/)).toBeTruthy())
    scrolled = []
    await user.click(screen.getByRole('checkbox', { name: /Adaptive Query Execution/ }))
    await waitFor(() => expect(screen.getByText(/AQE on/)).toBeTruthy())
    expect(scrolled).toEqual([])
  })

  it('case study: Run scrolls to the output, Check scrolls to the verdict', async () => {
    const { user } = renderAt('/lab/cases/top-states')
    await user.click(screen.getByRole('button', { name: /^Run/ }))
    await waitFor(() => expect(scrolled).toContain(log()))
    // the buttons stay disabled until the run finishes, and a click before that is ignored
    const check = screen.getByRole('button', { name: 'Check my solution' }) as HTMLButtonElement
    await waitFor(() => expect(check.disabled).toBe(false))
    scrolled = []
    await user.click(check)
    await waitFor(() => expect(scrolled.some((e) => /checks pass|Case solved/.test(e.textContent ?? ''))).toBe(true))
  })
})
