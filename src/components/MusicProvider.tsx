import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MOODS, searchSongs, shuffle, type Mood, type Song } from '../lib/music'

interface MusicState {
  songs: Song[]
  index: number
  current: Song | null
  playing: boolean
  loading: boolean
  error: string | null
  mood: Mood
  volume: number
  play: () => Promise<void>
  pause: () => void
  toggle: () => void
  next: () => void
  prev: () => void
  setMood: (id: string) => void
  setVolume: (v: number) => void
}

const Ctx = createContext<MusicState | null>(null)

/** 0.05 s of silence (WAV) used to unlock audio playback on the first tap. */
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

export function MusicProvider({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [songs, setSongs] = useState<Song[]>([])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mood, setMoodState] = useState<Mood>(MOODS[0])
  const [volume, setVolumeState] = useState(0.55)
  const cache = useRef(new Map<string, Song[]>())
  const wantPlay = useRef(false)

  if (!audio.current && typeof Audio !== 'undefined') {
    audio.current = new Audio()
    audio.current.preload = 'none'
  }

  const load = useCallback(async (m: Mood) => {
    if (cache.current.has(m.id)) return cache.current.get(m.id)!
    setLoading(true)
    setError(null)
    try {
      const list = shuffle(await searchSongs(m.query, 20))
      if (!list.length) throw new Error('No songs came back for this mood. Try another mood.')
      cache.current.set(m.id, list)
      return list
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith('No songs')
          ? e.message
          : 'The music server is waking up or unreachable. Try again in a few seconds.',
      )
      return []
    } finally {
      setLoading(false)
    }
  }, [])

  const startAt = useCallback(async (list: Song[], i: number) => {
    const el = audio.current
    if (!el || !list.length) return
    const song = list[(i + list.length) % list.length]
    if (el.src !== song.url) el.src = song.url
    el.volume = volume
    try {
      await el.play()
      setPlaying(true)
      setError(null)
    } catch {
      setPlaying(false)
      setError('Your browser blocked playback. Press play again to start the music.')
    }
  }, [volume])

  const unlocked = useRef(false)
  const play = useCallback(async () => {
    wantPlay.current = true
    // Safari/iOS only allow audio started inside the tap itself. The first tap plays a
    // silent clip synchronously so later plays (after the song list loads) are allowed.
    const el = audio.current
    if (el && !unlocked.current) {
      unlocked.current = true
      el.src = SILENT
      el.play().catch(() => {})
    }
    let list = songs
    if (!list.length) {
      list = await load(mood)
      setSongs(list)
      setIndex(0)
    }
    if (wantPlay.current) await startAt(list, index)
  }, [songs, load, mood, startAt, index])

  const pause = useCallback(() => {
    wantPlay.current = false
    audio.current?.pause()
    setPlaying(false)
  }, [])

  const go = useCallback(
    (delta: number) => {
      if (!songs.length) return
      const i = (index + delta + songs.length) % songs.length
      setIndex(i)
      if (wantPlay.current) void startAt(songs, i)
    },
    [songs, index, startAt],
  )

  const setMood = useCallback(
    async (id: string) => {
      const m = MOODS.find((x) => x.id === id) ?? MOODS[0]
      setMoodState(m)
      const list = await load(m)
      setSongs(list)
      setIndex(0)
      if (wantPlay.current) void startAt(list, 0)
    },
    [load, startAt],
  )

  const setVolume = useCallback((v: number) => {
    setVolumeState(v)
    if (audio.current) audio.current.volume = v
  }, [])

  useEffect(() => {
    const el = audio.current
    if (!el) return
    const onEnded = () => go(1)
    const onError = () => {
      if (wantPlay.current) go(1)
    }
    el.addEventListener('ended', onEnded)
    el.addEventListener('error', onError)
    return () => {
      el.removeEventListener('ended', onEnded)
      el.removeEventListener('error', onError)
    }
  }, [go])

  useEffect(() => () => audio.current?.pause(), [])

  const value = useMemo<MusicState>(
    () => ({
      songs,
      index,
      current: songs[index] ?? null,
      playing,
      loading,
      error,
      mood,
      volume,
      play,
      pause,
      toggle: () => (playing ? pause() : void play()),
      next: () => go(1),
      prev: () => go(-1),
      setMood: (id) => void setMood(id),
      setVolume,
    }),
    [songs, index, playing, loading, error, mood, volume, play, pause, go, setMood, setVolume],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useMusic() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useMusic must be used inside <MusicProvider>')
  return v
}
