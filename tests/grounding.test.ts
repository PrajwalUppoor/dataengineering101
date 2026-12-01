/**
 * Ground-truth tests: every fact the platform shows a learner must come from the
 * course PDFs in knowledge/pdfs. Text is compared after normalisation (case,
 * whitespace, punctuation, bullets and arrows are ignored), so line breaks and
 * PDF symbols don't matter, but any changed or invented wording fails.
 */
import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { modules } from '../src/content'
import { FACTS } from '../src/lib/facts'
import { normalize } from '../src/lib/normalize'
import { isGrounded, PDF_DIR } from './corpus'

const MIN_FACT_CHARS = 8

type Claim = { where: string; text: string; minLen: number }

function claimsOf(m: (typeof modules)[number]): Claim[] {
  const c: Claim[] = []
  const add = (where: string, text: string | undefined, minLen = MIN_FACT_CHARS) => {
    if (text !== undefined) c.push({ where, text, minLen })
  }
  add('summary', m.summary)
  m.sections.forEach((s, i) => {
    s.points.forEach((p, j) => add(`section[${i}] "${s.heading}" point[${j}]`, p))
    add(`section[${i}] code`, s.code)
    add(`section[${i}] callout`, s.callout)
    s.table?.rows.forEach((r, j) => r.forEach((cell, k) => add(`section[${i}] table[${j}][${k}]`, cell, 1)))
  })
  m.flashcards.forEach((f, i) => add(`flashcard[${i}] back`, f.back))
  m.quiz.forEach((q, i) => {
    add(`quiz[${i}] evidence`, q.evidence)
    add(`quiz[${i}] correct option`, q.options[q.answer], 1)
  })
  m.reels.forEach((r, i) => r.lines.forEach((l, j) => add(`reel[${i}] line[${j}]`, l, 4)))
  return c
}

describe('course structure', () => {
  it('has one module for each of the 25 source PDFs', () => {
    expect(modules.map((m) => m.num)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
  })

  it.each(modules.map((m) => [m.num, m] as const))('module %i points at an existing PDF', (_n, m) => {
    expect(existsSync(path.join(PDF_DIR, m.file))).toBe(true)
    expect(m.file.startsWith(String(m.num).padStart(2, '0') + '_')).toBe(true)
  })

  it('has unique slugs', () => {
    expect(new Set(modules.map((m) => m.slug)).size).toBe(modules.length)
  })

  it.each(modules.map((m) => [m.num, m] as const))('module %i has enough learning material', (_n, m) => {
    expect(m.sections.length).toBeGreaterThanOrEqual(2)
    expect(m.flashcards.length).toBeGreaterThanOrEqual(4)
    expect(m.quiz.length).toBeGreaterThanOrEqual(2)
    expect(m.reels.length).toBeGreaterThanOrEqual(1)
  })

  it.each(modules.map((m) => [m.num, m] as const))('module %i quiz questions are well formed', (_n, m) => {
    for (const q of m.quiz) {
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(q.options.length)
      expect(q.options.length).toBeGreaterThanOrEqual(2)
      expect(new Set(q.options.map(normalize)).size).toBe(q.options.length)
    }
  })
})

describe('every fact is grounded in its source PDF', () => {
  for (const m of modules) {
    describe(`${String(m.num).padStart(2, '0')} ${m.title}`, () => {
      const claims = claimsOf(m)
      it.each(claims.map((c) => [c.where, c] as const))('%s', (_w, c) => {
        expect(normalize(c.text).length, `too short to be a meaningful fact: "${c.text}"`).toBeGreaterThanOrEqual(c.minLen)
        expect(isGrounded(c.text, m.num), `not found in ${m.file}: "${c.text}"`).toBe(true)
      })
    })
  }
})

describe('simulator constants come from the PDFs', () => {
  it.each(Object.entries(FACTS))('%s', (_k, f) => {
    expect(isGrounded(f.quote, f.doc), `quote not found in doc ${f.doc}: "${f.quote}"`).toBe(true)
    expect(f.quote).toContain(String(f.value))
  })
})
