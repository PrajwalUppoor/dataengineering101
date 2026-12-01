import { useSyncExternalStore } from 'react'

/** Leitner intervals (days) for boxes 1..5 */
export const BOX_DAYS = [0, 1, 2, 4, 8]
const DAY = 86_400_000

export interface CardState {
  box: number
  due: number
}

export interface Progress {
  completed: number[]
  visited: number[]
  quizBest: Record<string, number>
  cards: Record<string, CardState>
  savedReels: string[]
  solvedCases: string[]
  xp: number
  streak: { last: string; count: number }
}

const KEY = 'de101-progress-v1'
const empty: Progress = { completed: [], visited: [], quizBest: {}, cards: {}, savedReels: [], solvedCases: [], xp: 0, streak: { last: '', count: 0 } }

function load(): Progress {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    return raw ? { ...empty, ...JSON.parse(raw) } : empty
  } catch {
    return empty
  }
}

let state: Progress = load()
const listeners = new Set<() => void>()

function today() {
  return new Date().toISOString().slice(0, 10)
}

function commit(next: Progress) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage may be unavailable (private mode); progress stays in memory */
  }
  listeners.forEach((l) => l())
}

function bumpStreak(p: Progress): Progress['streak'] {
  const t = today()
  if (p.streak.last === t) return p.streak
  const y = new Date(Date.now() - DAY).toISOString().slice(0, 10)
  return { last: t, count: p.streak.last === y ? p.streak.count + 1 : 1 }
}

export const progress = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  visit(num: number) {
    if (state.visited.includes(num)) return
    commit({ ...state, visited: [...state.visited, num], streak: bumpStreak(state) })
  },
  toggleComplete(num: number) {
    const done = state.completed.includes(num)
    commit({
      ...state,
      completed: done ? state.completed.filter((n) => n !== num) : [...state.completed, num],
      xp: state.xp + (done ? -50 : 50),
      streak: bumpStreak(state),
    })
  },
  recordQuiz(key: string, score: number) {
    const best = Math.max(state.quizBest[key] ?? 0, score)
    commit({ ...state, quizBest: { ...state.quizBest, [key]: best }, xp: state.xp + score * 10, streak: bumpStreak(state) })
  },
  reviewCard(id: string, knewIt: boolean, now = Date.now()) {
    const prev = state.cards[id] ?? { box: 1, due: 0 }
    const box = knewIt ? Math.min(prev.box + 1, BOX_DAYS.length) : 1
    const due = now + BOX_DAYS[box - 1] * DAY
    commit({ ...state, cards: { ...state.cards, [id]: { box, due } }, xp: state.xp + (knewIt ? 5 : 1), streak: bumpStreak(state) })
  },
  toggleReel(id: string) {
    const saved = state.savedReels.includes(id)
    commit({ ...state, savedReels: saved ? state.savedReels.filter((r) => r !== id) : [...state.savedReels, id] })
  },
  solveCase(id: string) {
    if (state.solvedCases.includes(id)) return
    commit({ ...state, solvedCases: [...state.solvedCases, id], xp: state.xp + 100, streak: bumpStreak(state) })
  },
  reset() {
    commit(empty)
  },
}

export function useProgress() {
  return useSyncExternalStore(progress.subscribe, progress.get, progress.get)
}

export function isDue(c: CardState | undefined, now = Date.now()) {
  return !c || c.due <= now
}
