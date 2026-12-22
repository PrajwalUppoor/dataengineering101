/** Every section of every lesson can be practised: something to do, a flashcard and a quiz question. */
import { describe, expect, it } from 'vitest'
import { modules } from '../src/content'
import { gaps } from './coverage'

describe('coverage', () => {
  it.each(modules.map((m) => [m.num, m] as const))('lesson %i has no section without practice', (_n, m) => {
    expect(gaps(m).map((g) => `${g.heading}: ${g.missing.join(' ')}`)).toEqual([])
  })
})

describe('reels fit on one screen', () => {
  it('no reel carries more text than a laptop-height screen can show', () => {
    const long = modules.flatMap((m) => m.reels.filter((r) => r.lines.join(' ').length > 360).map((r) => `${m.num} ${r.hook}: ${r.lines.join(' ').length}`))
    expect(long).toEqual([])
  })
})
