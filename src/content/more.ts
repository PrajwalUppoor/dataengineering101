import type { Exercise, Module } from './types'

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
