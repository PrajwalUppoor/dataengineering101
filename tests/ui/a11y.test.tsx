// @vitest-environment happy-dom
/** Accessibility smoke test on every page: names for controls, alt text, one h1, unique ids. */
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { modules } from '../../src/content'
import { CASES } from '../../src/lib/engine/cases'
import { renderAt, useFreshState } from './helpers'

useFreshState()

function accessibleName(el: Element): string {
  const aria = el.getAttribute('aria-label')
  if (aria) return aria
  const by = el.getAttribute('aria-labelledby')
  if (by) return by.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
  if (el.id) {
    const lab = document.querySelector(`label[for="${el.id}"]`)
    if (lab?.textContent?.trim()) return lab.textContent
  }
  const wrap = el.closest('label')
  if (wrap?.textContent?.trim()) return wrap.textContent
  const text = el.textContent?.trim()
  if (text) return text
  const img = el.querySelector('img[alt]')
  if (img?.getAttribute('alt')) return img.getAttribute('alt')!
  return el.getAttribute('title') ?? ''
}

function audit(where: string) {
  const problems: string[] = []
  for (const el of document.querySelectorAll('button, a[href], [role="button"], [role="radio"], [role="option"]')) if (!accessibleName(el).trim()) problems.push(`${el.tagName} without a name: ${el.outerHTML.slice(0, 120)}`)
  for (const el of document.querySelectorAll('input:not([type="hidden"]), select, textarea')) if (!accessibleName(el).trim()) problems.push(`${el.tagName} without a label: ${el.outerHTML.slice(0, 120)}`)
  for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) problems.push(`img without alt: ${img.outerHTML.slice(0, 120)}`)
  const h1s = document.querySelectorAll('h1')
  if (h1s.length !== 1) problems.push(`${h1s.length} h1 elements`)
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (dupes.length) problems.push(`duplicate ids: ${[...new Set(dupes)].join(', ')}`)
  for (const el of document.querySelectorAll('[aria-pressed]')) if (!['true', 'false'].includes(el.getAttribute('aria-pressed')!)) problems.push(`bad aria-pressed on ${el.outerHTML.slice(0, 80)}`)
  expect(problems, where).toEqual([])
}

const routes = ['/', '/learn', '/flashcards', '/quiz', '/quiz/rdd', '/reels', '/lab', '/lab/playground', '/lab/builder', '/lab/cases', `/lab/cases/${CASES[0].id}`, '/lab/concepts', '/lab/code', '/nope']

describe('every page', () => {
  it.each(routes)('%s', (path) => {
    renderAt(path)
    audit(path)
  })
  it.each(modules.map((m) => [`/learn/${m.slug}`]))('%s', (path) => {
    renderAt(path)
    audit(path)
  })
})

describe('after interacting', () => {
  it('the playground with output and the twin', async () => {
    const { user } = renderAt('/lab/playground')
    await user.click(screen.getByRole('button', { name: /^Run/ }))
    await waitFor(() => expect(screen.getByRole('region', { name: 'Digital twin' })).toBeTruthy())
    audit('playground after run')
  })
  it('the music panel open', async () => {
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: 'Study music' }))
    audit('music panel')
  })
  it('the search dialog open', async () => {
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: /Search the course/ }))
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'spark')
    audit('search dialog')
  })
})
