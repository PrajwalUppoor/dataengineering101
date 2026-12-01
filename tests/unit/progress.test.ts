import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Fresh copy of the store module with an in-memory localStorage. */
async function load(initial?: string) {
  vi.resetModules()
  const mem = new Map<string, string>()
  if (initial !== undefined) mem.set('de101-progress-v1', initial)
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  })
  const mod = await import('../../src/lib/progress')
  return { ...mod, mem }
}

const DAY = 86_400_000

describe('progress store', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-10T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('starts empty', async () => {
    const { progress } = await load()
    expect(progress.get()).toMatchObject({ completed: [], visited: [], xp: 0, solvedCases: [], savedReels: [] })
  })

  it('records a visit once and starts a streak', async () => {
    const { progress } = await load()
    progress.visit(3)
    progress.visit(3)
    expect(progress.get().visited).toEqual([3])
    expect(progress.get().streak).toEqual({ last: '2026-03-10', count: 1 })
  })

  it('toggles completion and awards or removes 50 XP', async () => {
    const { progress } = await load()
    progress.toggleComplete(5)
    expect(progress.get().completed).toEqual([5])
    expect(progress.get().xp).toBe(50)
    progress.toggleComplete(5)
    expect(progress.get().completed).toEqual([])
    expect(progress.get().xp).toBe(0)
  })

  it('keeps the best quiz score and adds 10 XP per correct answer', async () => {
    const { progress } = await load()
    progress.recordQuiz('rdd', 2)
    progress.recordQuiz('rdd', 1)
    expect(progress.get().quizBest.rdd).toBe(2)
    expect(progress.get().xp).toBe(30)
  })

  it('moves flashcards through Leitner boxes', async () => {
    const { progress, isDue, BOX_DAYS } = await load()
    const now = Date.now()
    progress.reviewCard('1-0', true, now)
    expect(progress.get().cards['1-0']).toEqual({ box: 2, due: now + BOX_DAYS[1] * DAY })
    expect(isDue(progress.get().cards['1-0'], now)).toBe(false)
    expect(isDue(progress.get().cards['1-0'], now + BOX_DAYS[1] * DAY)).toBe(true)
    for (let i = 0; i < 10; i++) progress.reviewCard('1-0', true, now)
    expect(progress.get().cards['1-0'].box).toBe(BOX_DAYS.length)
    progress.reviewCard('1-0', false, now)
    expect(progress.get().cards['1-0']).toEqual({ box: 1, due: now })
    expect(isDue(undefined)).toBe(true)
  })

  it('gives 5 XP for a known card and 1 for a missed one', async () => {
    const { progress } = await load()
    progress.reviewCard('a', true)
    progress.reviewCard('b', false)
    expect(progress.get().xp).toBe(6)
  })

  it('extends the streak on consecutive days and resets after a gap', async () => {
    const { progress } = await load()
    progress.visit(1)
    vi.setSystemTime(new Date('2026-03-11T09:00:00Z'))
    progress.visit(2)
    expect(progress.get().streak.count).toBe(2)
    vi.setSystemTime(new Date('2026-03-14T09:00:00Z'))
    progress.visit(3)
    expect(progress.get().streak).toEqual({ last: '2026-03-14', count: 1 })
  })

  it('saves and unsaves reels', async () => {
    const { progress } = await load()
    progress.toggleReel('3-0')
    expect(progress.get().savedReels).toEqual(['3-0'])
    progress.toggleReel('3-0')
    expect(progress.get().savedReels).toEqual([])
  })

  it('solving a case gives 100 XP once', async () => {
    const { progress } = await load()
    progress.solveCase('top-states')
    progress.solveCase('top-states')
    expect(progress.get().solvedCases).toEqual(['top-states'])
    expect(progress.get().xp).toBe(100)
  })

  it('notifies subscribers and stops after unsubscribe', async () => {
    const { progress } = await load()
    const fn = vi.fn()
    const off = progress.subscribe(fn)
    progress.visit(1)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
    progress.visit(2)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('persists to localStorage and reloads it', async () => {
    const first = await load()
    first.progress.toggleComplete(7)
    const saved = first.mem.get('de101-progress-v1')!
    expect(JSON.parse(saved).completed).toEqual([7])
    const second = await load(saved)
    expect(second.progress.get().completed).toEqual([7])
  })

  it('falls back to an empty state when stored data is corrupt', async () => {
    const { progress } = await load('{not json')
    expect(progress.get().completed).toEqual([])
  })

  it('fills in fields that older saves did not have', async () => {
    const { progress } = await load(JSON.stringify({ completed: [1], xp: 10 }))
    expect(progress.get()).toMatchObject({ completed: [1], xp: 10, solvedCases: [], savedReels: [] })
  })

  it('keeps working when storage throws (private mode)', async () => {
    vi.resetModules()
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    })
    const { progress } = await import('../../src/lib/progress')
    progress.toggleComplete(1)
    expect(progress.get().completed).toEqual([1])
  })

  it('reset clears everything', async () => {
    const { progress } = await load()
    progress.toggleComplete(1)
    progress.reset()
    expect(progress.get().completed).toEqual([])
    expect(progress.get().xp).toBe(0)
  })
})
