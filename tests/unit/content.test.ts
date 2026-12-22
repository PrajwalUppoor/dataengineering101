/** Structural integrity of the course content beyond the ground-truth checks. */
import { describe, expect, it } from 'vitest'
import { moduleByNum, moduleBySlug, modules, trackOf, tracks } from '../../src/content'
import { EXTRAS, enrich } from '../../src/content/enrich'
import type { Module } from '../../src/content/types'
import { VIZ } from '../../src/components/viz'
import { FACTS } from '../../src/lib/facts'
import { normalize } from '../../src/lib/normalize'
import { search } from '../../src/components/CommandPalette'

describe('tracks', () => {
  it('cover every lesson exactly once, in order', () => {
    expect(tracks.flatMap((t) => t.modules)).toEqual(Array.from({ length: modules.length }, (_, i) => i + 1))
  })
  it('have unique ids and colours', () => {
    expect(new Set(tracks.map((t) => t.id)).size).toBe(tracks.length)
    expect(new Set(tracks.map((t) => t.color)).size).toBe(tracks.length)
  })
  it('trackOf finds the right track for every lesson', () => {
    for (const m of modules) expect(trackOf(m.num).modules).toContain(m.num)
  })
})

describe('lessons', () => {
  it.each(modules.map((m) => [m.num, m] as const))('lesson %i is well formed', (_n, m) => {
    expect(m.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(moduleBySlug(m.slug)).toBe(m)
    expect(moduleByNum(m.num)).toBe(m)
    expect(m.minutes).toBeGreaterThanOrEqual(3)
    expect(m.minutes).toBeLessThanOrEqual(30)
    expect(new Set(m.sections.map((s) => s.heading)).size).toBe(m.sections.length)
    for (const s of m.sections) expect(s.points.length + (s.table ? 1 : 0) + (s.code ? 1 : 0) + (s.viz ? 1 : 0)).toBeGreaterThan(0)
    expect(new Set(m.flashcards.map((f) => f.front)).size).toBe(m.flashcards.length)
    expect(new Set(m.quiz.map((q) => q.q)).size).toBe(m.quiz.length)
    for (const r of m.reels) {
      expect(r.hook.length).toBeGreaterThan(3)
      expect(r.lines.length).toBeGreaterThanOrEqual(2)
    }
    for (const s of m.sections) if (s.viz) expect(VIZ[s.viz]).toBeTypeOf('function')
  })
  it('unknown lookups return undefined', () => {
    expect(moduleBySlug('nope')).toBeUndefined()
    expect(moduleByNum(99)).toBeUndefined()
  })
  it('quiz answers are spread across positions (not always the same option)', () => {
    const positions = new Set(modules.flatMap((m) => m.quiz.map((q) => q.answer)))
    expect(positions.size).toBeGreaterThanOrEqual(3)
  })
  it('flashcard prompts read as questions or prompts', () => {
    for (const m of modules) for (const f of m.flashcards) expect(f.front.trim().length).toBeGreaterThan(5)
  })
  it('every simulator is used at least once and ids are unique', () => {
    const used = new Set(modules.flatMap((m) => m.sections.map((s) => s.viz).filter(Boolean)))
    expect([...used].sort()).toEqual(Object.keys(VIZ).sort())
  })
})

describe('enrich()', () => {
  const fake = (): Module => ({ num: 1, slug: 'x', title: 'X', file: 'f.pdf', summary: 's', minutes: 5, sections: [{ heading: 'A', points: ['p'] }, { heading: 'B', points: ['p'], viz: 'hdfs' }], flashcards: [], quiz: [], reels: [] })
  it('every extra targets a real section', () => {
    for (const [num, extras] of Object.entries(EXTRAS)) {
      const m = moduleByNum(Number(num))!
      for (const h of Object.keys(extras)) expect(m.sections.some((s) => s.heading === h), `lesson ${num} "${h}"`).toBe(true)
    }
  })
  it('throws on a misspelled heading', () => {
    const backup = EXTRAS[1]
    EXTRAS[1] = { Nope: { viz: 'scaling' } }
    expect(() => enrich([fake()])).toThrow(/no section "Nope"/)
    EXTRAS[1] = backup
  })
  it('refuses to replace an existing simulator', () => {
    const backup = EXTRAS[1]
    EXTRAS[1] = { B: { viz: 'scaling' } }
    expect(() => enrich([fake()])).toThrow(/already has hdfs/)
    EXTRAS[1] = backup
  })
  it('adds viz and exercises to the matching section only', () => {
    const backup = EXTRAS[1]
    EXTRAS[1] = { A: { viz: 'scaling', exercise: { kind: 'order', prompt: 'p', steps: ['a', 'b'] } } }
    const [m] = enrich([fake()])
    expect(m.sections[0].viz).toBe('scaling')
    expect(m.sections[0].exercise?.kind).toBe('order')
    expect(m.sections[1].exercise).toBeUndefined()
    EXTRAS[1] = backup
  })
})

describe('normalize()', () => {
  it('ignores case, whitespace, punctuation and symbols', () => {
    expect(normalize('Spark → is  FAST!\n(really)')).toBe('sparkisfastreally')
  })
  it('folds compatibility characters', () => {
    expect(normalize('ﬁle')).toBe('file')
  })
})

describe('simulator facts', () => {
  it('all numeric facts are positive', () => {
    for (const f of Object.values(FACTS)) expect(f.value).toBeGreaterThan(0)
  })
})

describe('search()', () => {
  it('returns nothing for an empty query', () => {
    expect(search('')).toEqual([])
    expect(search('   ')).toEqual([])
  })
  it('finds the join lesson for "broadcast"', () => {
    const hits = search('broadcast')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.some((h) => h.to === '/learn/join-strategies' || h.to.startsWith('/learn/join-strategies#'))).toBe(true)
  })
  it('ranks lesson titles first', () => {
    expect(search('Delta Lake')[0]).toMatchObject({ kind: 'lesson', to: '/learn/delta-lake' })
  })
  it('requires every term to match', () => {
    const both = search('shuffle partitions')
    for (const h of both) expect(`${h.title} ${h.detail}`.toLowerCase()).toMatch(/shuffle/)
    expect(search('shuffle zzqqxx')).toEqual([])
  })
  it('respects the limit and links to real routes', () => {
    const hits = search('spark', 5)
    expect(hits).toHaveLength(5)
    for (const h of search('the', 50)) expect(h.to).toMatch(/^\/(learn\/[a-z0-9-]+(#s\d+)?|flashcards\?m=\d+)$/)
  })
})
