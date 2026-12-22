// @vitest-environment happy-dom
/** Every SQL and Python lab in the lessons is also listed under the Lab tab. */
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { modules } from '../../src/content'
import { renderAt, useFreshState } from './helpers'

useFreshState()

const sections = modules.flatMap((m) => m.sections)
const sql = sections.filter((s) => s.lab).length
const py = sections.filter((s) => s.pylab).length
const list = () => within(screen.getByRole('list', { name: 'Code labs' }))

describe('code labs tab', () => {
  it('lists every SQL and Python lab and opens one', async () => {
    const { user } = renderAt('/lab/code')
    expect(screen.getByRole('link', { name: 'Code labs' }).getAttribute('aria-current')).toBe('page')
    expect(list().getAllByRole('button').length).toBe(sql + py)
    await user.click(screen.getByRole('radio', { name: 'Python' }))
    expect(list().getAllByRole('button').length).toBe(py)
    await user.click(list().getAllByRole('button')[0])
    expect(screen.getByRole('textbox', { name: 'Python code' })).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: 'SQL' }))
    expect(list().getAllByRole('button').length).toBe(sql)
    await user.click(list().getAllByRole('button')[0])
    expect(screen.getByRole('textbox', { name: 'SQL query' })).toBeTruthy()
  })

  it('is offered on the lab overview', () => {
    renderAt('/lab')
    expect(screen.getByRole('link', { name: /SQL and Python labs/ })).toBeTruthy()
  })
})
