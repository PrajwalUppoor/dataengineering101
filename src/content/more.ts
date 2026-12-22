import { normalize } from '../lib/normalize'
import type { Exercise, Module, Reel, Section } from './types'

/**
 * Extra flashcards, quiz questions and exercises, attached to lesson sections by heading, so
 * every section can be practised. Card answers, correct options, evidence and exercise items
 * are verbatim from the lesson's source (checked by tests/grounding.test.ts).
 */
export type More = Record<
  string,
  {
    /** [front, back] */
    c?: [string, string][]
    /** [question, correct option, wrong, wrong, evidence if it differs from the correct option] */
    q?: [string, string, string, string, string?][]
    x?: Exercise
  }
>

/** A reel covers a section when at least half of its lines come from that section. */
export function covers(s: Section, r: Reel) {
  const text = normalize([s.heading, ...s.points, s.callout ?? '', ...otherLines(s), s.code ?? '', ...(s.table?.rows.flat() ?? [])].join(' '))
  return r.lines.filter((l) => text.includes(normalize(l))).length * 2 >= r.lines.length
}

/** The other verbatim material of a section, for one that has a single sentence or only a table. */
function otherLines(s: Section): string[] {
  const x = s.exercise
  return [
    ...(s.table?.rows.map((r) => r.join(' · ')) ?? []),
    ...(s.code?.split('\n').filter((l) => !l.trim().startsWith('#')) ?? []),
    ...(x?.kind === 'match' ? x.pairs.map((p) => p.right) : x?.kind === 'order' ? x.steps : x ? x.items.map((i) => i.text) : []),
  ]
}

/** A reel does not scroll, so this is about as much text as a laptop-height screen holds. */
const REEL_CHARS = 340

/** A reel for a section, made only of the section's own text. */
function sectionReel(s: Section): Reel {
  const lines: string[] = []
  const add = (all: string[], max: number) => {
    for (const l of all) {
      const n = normalize(l)
      const repeat = lines.some((have) => normalize(have).includes(n) || n.includes(normalize(have)))
      const fits = [...lines, l].join(' ').length <= REEL_CHARS
      if (lines.length < max && n.length >= 4 && !repeat && fits) lines.push(l)
    }
  }
  add(s.points, s.callout ? 3 : 4)
  add(s.callout ? [s.callout] : [], 4)
  if (lines.length < 2) add(otherLines(s), 4)
  return { hook: s.heading, lines }
}

/**
 * Gives every section without a reel one of its own. They go after the lesson's hand-written
 * reels, so saved reels (stored by position) stay where they were.
 */
export function addReels(mods: Module[]): Module[] {
  return mods.map((m) => ({ ...m, reels: [...m.reels, ...m.sections.filter((s) => !m.reels.some((r) => covers(s, r))).map(sectionReel)] }))
}

export function addMore(mods: Module[], more: Record<number, More>): Module[] {
  return mods.map((m) => {
    const extra = more[m.num]
    if (!extra) return m
    for (const h of Object.keys(extra)) {
      if (!m.sections.some((s) => s.heading === h)) throw new Error(`more: lesson ${m.num} has no section "${h}"`)
    }
    // in section order, so the position of the correct option rotates predictably
    const added = m.sections.flatMap((s) => (extra[s.heading] ? [extra[s.heading]] : []))
    const quiz = added
      .flatMap((a) => a.q ?? [])
      .map(([q, right, w1, w2, evidence], i) => {
        const answer = (m.num + i) % 3
        const options = [w1, w2]
        options.splice(answer, 0, right)
        return { q, options, answer, evidence: evidence ?? right }
      })
    return {
      ...m,
      sections: m.sections.map((s) => {
        const x = extra[s.heading]?.x
        if (x && s.exercise) throw new Error(`more: lesson ${m.num} "${s.heading}" already has an exercise`)
        return x ? { ...s, exercise: x } : s
      }),
      flashcards: [...m.flashcards, ...added.flatMap((a) => a.c ?? []).map(([front, back]) => ({ front, back }))],
      quiz: [...m.quiz, ...quiz],
    }
  })
}
