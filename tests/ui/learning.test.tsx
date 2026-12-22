// @vitest-environment happy-dom
/** Learner flows: flashcards, quizzes, exercises, lessons, search and navigation. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Exercise } from '../../src/components/Exercise'
import { moduleBySlug, modules } from '../../src/content'
import type { Exercise as Ex } from '../../src/content/types'
import { progress } from '../../src/lib/progress'
import { renderAt, useFreshState } from './helpers'

useFreshState()

const deck6 = modules.find((m) => m.num === 6)!.flashcards.length

describe('flashcards', () => {
  it('flips a card, records "got it" and moves on', async () => {
    const { user } = renderAt('/flashcards')
    expect(screen.getByText(/^1 \/ \d+$/)).toBeTruthy()
    const card = screen.getByRole('button', { name: /^Question:/ })
    await user.click(card)
    expect(screen.getByRole('button', { name: /^Answer:/ })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Got it/ }))
    const ids = Object.keys(progress.get().cards)
    expect(ids).toHaveLength(1)
    expect(progress.get().cards[ids[0]].box).toBe(2)
    expect(screen.getByText(/^2 \/ \d+$/)).toBeTruthy()
    expect(screen.getByText('1 knew')).toBeTruthy()
  })

  it('keyboard: space flips, 1 = again, 2 = got it', async () => {
    renderAt('/flashcards?m=6')
    expect(screen.getByText(`1 / ${deck6}`)).toBeTruthy()
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByRole('button', { name: /^Answer:/ })).toBeTruthy()
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '2' })
    const boxes = Object.values(progress.get().cards).map((c) => c.box).sort()
    expect(boxes).toEqual([1, 2])
    expect(screen.getByText('1 knew')).toBeTruthy()
  })

  it('shows an empty state when nothing is due, and can review every card', async () => {
    for (let i = 0; i < deck6; i++) progress.reviewCard(`6-${i}`, true)
    const { user } = renderAt('/flashcards?m=6')
    expect(screen.getByText('Nothing due here')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Review every card/ }))
    expect(screen.getByText(`1 / ${deck6}`)).toBeTruthy()
  })

  it('finishing a deck shows the summary and a link to the quiz', async () => {
    const { user } = renderAt('/flashcards?m=13')
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: /Got it/ }))
    expect(screen.getByText('Deck finished')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Take this lesson's quiz/ }).getAttribute('href')).toBe('/quiz/initial-partitions')
  })

  it('switching decks from the dropdown and shuffling keep the count', async () => {
    const { user } = renderAt('/flashcards')
    await user.selectOptions(screen.getByLabelText('Deck'), '13')
    expect(screen.getByText('1 / 4')).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: 'Every card' }))
    await user.click(screen.getByRole('button', { name: /Shuffle/ }))
    expect(screen.getByText('1 / 4')).toBeTruthy()
  })
})

describe('quiz', () => {
  it('lists every lesson quiz and a mixed quiz', () => {
    renderAt('/quiz')
    for (const m of modules) expect(screen.getByRole('link', { name: new RegExp(`^${m.num}\\s*${m.title.replace(/[()]/g, '.')}`) })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Mixed quiz/ })).toBeTruthy()
  })

  it('answers right and wrong, shows evidence, and records the best score', async () => {
    const m = moduleBySlug('rdd')!
    const { user } = renderAt('/quiz/rdd')
    for (let i = 0; i < m.quiz.length; i++) {
      const q = m.quiz[i]
      expect(screen.getByRole('heading', { level: 2, name: q.q })).toBeTruthy()
      const pick = i === 0 ? q.options[q.answer] : q.options[(q.answer + 1) % q.options.length]
      await user.click(screen.getByRole('button', { name: new RegExp(pick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }))
      expect(screen.getByText(i === 0 ? 'Correct.' : 'Not quite.')).toBeTruthy()
      // the evidence can be the same sentence as the correct option
      expect(screen.getAllByText(q.evidence).length).toBeGreaterThan(0)
      await user.click(screen.getByRole('button', { name: i + 1 < m.quiz.length ? /Next question/ : /See results/ }))
    }
    expect(screen.getByText(`1/${m.quiz.length}`)).toBeTruthy()
    expect(progress.get().quizBest.rdd).toBe(1)
    expect(screen.getByText('What to revisit')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Try again/ }))
    expect(screen.getByText(`Question 1 of ${m.quiz.length}`)).toBeTruthy()
  })

  it('number keys pick options and Enter moves on', async () => {
    renderAt('/quiz/docker')
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByText(/Correct\.|Not quite\./)).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByText(`Question 2 of ${moduleBySlug('docker')!.quiz.length}`)).toBeTruthy()
  })

  it('a mixed quiz has 10 questions', async () => {
    const { user } = renderAt('/quiz')
    await user.click(screen.getByRole('button', { name: /Mixed quiz/ }))
    expect(screen.getByText('Question 1 of 10')).toBeTruthy()
  })
})

describe('exercises', () => {
  const sort: Ex = { kind: 'sort', prompt: 'Sort these', buckets: ['Narrow', 'Wide'], items: [{ text: 'filter', bucket: 0 }, { text: 'groupBy', bucket: 1 }, { text: 'select', bucket: 0 }] }
  const order: Ex = { kind: 'order', prompt: 'Order these', steps: ['one', 'two', 'three', 'four'] }
  const match: Ex = { kind: 'match', prompt: 'Match these', pairs: [{ left: 'A', right: 'alpha' }, { left: 'B', right: 'beta' }, { left: 'C', right: 'gamma' }] }

  it('sort: place items in groups, see mistakes, fix them', async () => {
    render(<Exercise ex={sort} />)
    const put = (item: string, group: string) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${item}\\. Click to select`) }))
      fireEvent.click(screen.getByRole('button', { name: `Group: ${group}` }))
    }
    put('filter', 'Narrow')
    fireEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(screen.getByRole('status').textContent).toMatch(/2 still to place/)
    put('groupBy', 'Narrow')
    put('select', 'Narrow')
    fireEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(screen.getByRole('status').textContent).toBe('2 of 3 correct. Fix the red ones and check again.')
    fireEvent.click(screen.getByRole('button', { name: /^groupBy, in Narrow/ }))
    put('groupBy', 'Wide')
    fireEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(screen.getByRole('status').textContent).toBe('All 3 correct.')
    fireEvent.click(screen.getByRole('button', { name: /Start over/ }))
    expect(screen.getByText('Tap an item, then tap the group it belongs to.')).toBeTruthy()
  })

  it('order: move steps with the arrow buttons until correct', () => {
    render(<Exercise ex={order} />)
    const current = () => screen.getAllByRole('listitem').map((li) => li.textContent!.replace(/^\d+/, '').trim())
    for (let target = 0; target < 4; target++) {
      let pos = current().findIndex((t) => t.startsWith(order.steps[target]))
      while (pos > target) {
        fireEvent.click(screen.getByRole('button', { name: `Move "${order.steps[target]}" up` }))
        pos--
      }
    }
    expect(current().map((t) => t.split(/\s/)[0])).toEqual(order.steps)
    fireEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(screen.getByRole('status').textContent).toBe('All 4 correct.')
  })

  it('match: link each term to its pair', () => {
    render(<Exercise ex={match} />)
    const link = (l: string, r: string) => {
      fireEvent.click(screen.getByRole('button', { name: l }))
      fireEvent.click(screen.getByRole('button', { name: r }))
    }
    link('A', 'beta')
    fireEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(screen.getByRole('status').textContent).toMatch(/2 still to place/)
    link('A', 'alpha')
    link('B', 'beta')
    link('C', 'gamma')
    fireEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(screen.getByRole('status').textContent).toBe('All 3 correct.')
  })

  it('every exercise in the course can be solved through the UI', () => {
    for (const m of modules)
      for (const s of m.sections) {
        const ex = s.exercise
        if (!ex) continue
        const { unmount } = render(<Exercise ex={ex} />)
        if (ex.kind === 'sort')
          for (const it of ex.items) {
            fireEvent.click(screen.getByRole('button', { name: `${it.text}. Click to select` }))
            fireEvent.click(screen.getByRole('button', { name: `Group: ${ex.buckets[it.bucket]}` }))
          }
        if (ex.kind === 'match')
          for (const p of ex.pairs) {
            fireEvent.click(screen.getByRole('button', { name: p.left }))
            fireEvent.click(screen.getByRole('button', { name: p.right }))
          }
        if (ex.kind === 'order')
          for (let target = 0; target < ex.steps.length; target++) {
            for (let guard = 0; guard < 20; guard++) {
              const items = screen.getAllByRole('listitem').map((li) => li.textContent!)
              const pos = items.findIndex((t) => t.includes(ex.steps[target]) && !ex.steps.slice(0, target).some((s2) => t.includes(s2) && s2.length > ex.steps[target].length))
              if (pos <= target) break
              fireEvent.click(screen.getByRole('button', { name: `Move "${ex.steps[target]}" up` }))
            }
          }
        fireEvent.click(screen.getByRole('button', { name: /Check/ }))
        expect(screen.getByRole('status').textContent, `${m.num} ${s.heading}`).toMatch(/^All \d+ correct\.$/)
        unmount()
      }
  })
})

describe('lessons and navigation', () => {
  it('marking a lesson complete updates progress, XP and the home page', async () => {
    const { user, unmount } = renderAt('/learn/rdd')
    await user.click(screen.getByRole('button', { name: /Mark lesson complete/ }))
    expect(screen.getByRole('button', { name: /Completed/ })).toBeTruthy()
    expect(progress.get().completed).toEqual([7])
    expect(screen.getByText('50 XP')).toBeTruthy()
    unmount()
    renderAt('/')
    expect(screen.getByText(`1 of ${modules.length} lessons`)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Continue: 1\. Big Data History/ })).toBeTruthy()
  })

  it('visiting a lesson records it and links to the neighbours', () => {
    renderAt('/learn/spark-internals')
    expect(progress.get().visited).toContain(8)
    expect(screen.getByRole('link', { name: /Previous\s*7\. Introduction to RDD/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Next\s*9\. DataFrame API/ })).toBeTruthy()
  })

  it('mini flashcards flip on the lesson page', async () => {
    const { user } = renderAt('/learn/docker')
    const card = screen.getAllByRole('button', { name: /^Question:/ })[0]
    await user.click(card)
    expect(screen.getAllByRole('button', { name: /^Answer:/ }).length).toBeGreaterThan(0)
  })

  it('unknown lessons and routes show the not-found page', () => {
    renderAt('/learn/nope')
    expect(screen.getByText('This partition is empty')).toBeTruthy()
  })

  it('the lessons page lists every lesson in its track', () => {
    renderAt('/learn')
    for (const m of modules) expect(screen.getByText(m.title)).toBeTruthy()
  })

  it('has a skip link and main navigation', () => {
    renderAt('/')
    expect(screen.getByText('Skip to content').getAttribute('href')).toBe('#main')
    expect(screen.getAllByRole('navigation', { name: 'Main' }).length).toBe(2)
  })
})

describe('search palette', () => {
  it('opens with Ctrl+K, finds results and navigates with the keyboard', async () => {
    const { user } = renderAt('/')
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Search the course' })
    expect(within(dialog).getByText(/Type a term/)).toBeTruthy()
    await user.type(within(dialog).getByRole('textbox', { name: 'Search' }), 'zzqqxx')
    expect(within(dialog).getByText(/Nothing matches/)).toBeTruthy()
    const box = within(dialog).getByRole('textbox', { name: 'Search' })
    await user.clear(box)
    await user.type(box, 'Delta Lake')
    expect(within(dialog).getAllByRole('option').length).toBeGreaterThan(0)
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Delta Lake (vs Data Lake)' })).toBeTruthy())
  })

  it('opens from the search button and closes with Escape or a click outside', async () => {
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: /Search the course/ }))
    const box = screen.getByRole('textbox', { name: 'Search' })
    fireEvent.keyDown(box, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await act(async () => fireEvent.keyDown(window, { key: 'k', metaKey: true }))
    const overlay = (await screen.findByRole('dialog')).parentElement!
    fireEvent.mouseDown(overlay)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('clicking a result opens it', async () => {
    const { user } = renderAt('/')
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    await user.type(await screen.findByRole('textbox', { name: 'Search' }), 'docker')
    await user.click(screen.getAllByRole('option')[0].querySelector('button')!)
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'What is Docker?' })).toBeTruthy())
  })
})
