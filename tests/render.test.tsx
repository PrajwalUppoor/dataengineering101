// @vitest-environment happy-dom
/**
 * Smoke tests: every route and every lesson (with its simulators) renders without crashing,
 * and the lesson page shows the document's text.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import { MusicProvider } from '../src/components/MusicProvider'
import { modules } from '../src/content'
import { VIZ } from '../src/components/viz'
import { Exercise } from '../src/components/Exercise'

beforeAll(() => {
  class IO {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  // jsdom lacks these browser APIs
  ;(globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IO
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
})
afterEach(cleanup)

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MusicProvider>
        <App />
      </MusicProvider>
    </MemoryRouter>,
  )
}

describe('routes render', () => {
  it.each(['/', '/learn', '/lab', '/lab/concepts', '/lab/playground', '/lab/builder', '/lab/cases', '/lab/cases/top-states', '/flashcards', '/quiz', '/reels', '/nope'])('%s', (path) => {
    const { container } = at(path)
    expect(container.textContent!.length).toBeGreaterThan(50)
  })
})

describe('every lesson renders with its simulators', () => {
  it.each(modules.map((m) => [m.num, m] as const))('lesson %i', (_n, m) => {
    at(`/learn/${m.slug}`)
    expect(screen.getByRole('heading', { level: 1, name: m.title })).toBeTruthy()
    expect(document.body.textContent).toContain(m.sections[0].points[0] ?? m.summary)
    const vizCount = m.sections.filter((s) => s.viz).length
    expect(document.querySelectorAll('figure').length).toBe(vizCount)
  })
})

describe('every simulator renders on its own', () => {
  it.each(Object.entries(VIZ))('%s', (_id, Viz) => {
    const { container } = render(<Viz />)
    expect(container.querySelector('figure')).toBeTruthy()
  })
})

describe('every simulator is used by a lesson', () => {
  it('no orphan simulators', () => {
    const used = new Set(modules.flatMap((m) => m.sections.map((s) => s.viz).filter(Boolean)))
    expect(Object.keys(VIZ).filter((id) => !used.has(id as never))).toEqual([])
  })
})

describe('every exercise renders', () => {
  const all = modules.flatMap((m) => m.sections.filter((s) => s.exercise).map((s) => [`${m.num} ${s.heading}`, s.exercise!] as const))
  it.each(all)('%s', (_w, ex) => {
    const { container } = render(<Exercise ex={ex} />)
    expect(container.textContent).toContain(ex.prompt)
  })
})

describe('quiz pages render', () => {
  it('module quiz shows the first question', () => {
    at(`/quiz/${modules[7].slug}`)
    expect(document.body.textContent).toContain(modules[7].quiz[0].q)
  })
})
