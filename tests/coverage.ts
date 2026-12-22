import type { Module, Section } from '../src/content/types'
import { MORE } from '../src/content/practice'
import { covers } from '../src/content/more'

const tokens = (s: string) => new Set<string>(s.toLowerCase().match(/[a-z0-9_]{4,}/g) ?? [])

export const sectionText = (s: Section) =>
  [s.heading, ...s.points, s.callout ?? '', s.code ?? '', ...(s.table ? [s.table.head, ...s.table.rows].flat() : [])].join(' ')

/** Which sections have at least one of these items: each goes to the section sharing most words with it. */
function reached(sections: Section[], items: string[]) {
  const bags = sections.map((s) => tokens(sectionText(s)))
  const hit = new Set<number>()
  for (const item of items) {
    const t = [...tokens(item)]
    const scores = bags.map((b) => t.filter((w) => b.has(w)).length / (t.length || 1))
    const best = Math.max(...scores)
    if (best >= 0.5) hit.add(scores.indexOf(best))
  }
  return hit
}

export function gaps(m: Module) {
  const cards = reached(m.sections, m.flashcards.map((f) => `${f.front} ${f.back}`))
  const quiz = reached(m.sections, m.quiz.map((q) => `${q.q} ${q.options[q.answer]} ${q.evidence}`))
  return m.sections.flatMap((s, i) => {
    const added = MORE[m.num]?.[s.heading]
    const missing = [
      !(added?.c?.length || cards.has(i)) && 'card',
      !(added?.q?.length || quiz.has(i)) && 'quiz',
      !m.reels.some((r) => covers(s, r)) && 'reel',
      !(s.viz || s.exercise || s.lab || s.pylab) && 'activity',
    ].filter((x): x is string => !!x)
    return missing.length ? [{ i, heading: s.heading, section: s, missing }] : []
  })
}
