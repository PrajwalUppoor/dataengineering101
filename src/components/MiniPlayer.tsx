import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, Music2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MOODS } from '../lib/music'
import { useMusic } from './MusicProvider'

export function Equalizer({ on, color = 'currentColor' }: { on: boolean; color?: string }) {
  return (
    <span className="inline-flex h-4 items-end gap-[3px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full"
          style={{ background: color }}
          animate={on ? { height: ['30%', '100%', '45%', '80%', '30%'] } : { height: '30%' }}
          transition={on ? { duration: 1.1, repeat: Infinity, delay: i * 0.18 } : { duration: 0.2 }}
        />
      ))}
    </span>
  )
}

export function MiniPlayer() {
  const m = useMusic()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        className="flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold ring-1 ring-line hover:bg-white"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Study music"
      >
        {m.playing ? <Equalizer on color="var(--color-p3)" /> : <Music2 size={17} aria-hidden="true" />}
        <span className="hidden sm:inline">{m.playing ? 'Playing' : 'Music'}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-ink p-4 text-white shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-lg font-semibold">Study music</p>
              <button onClick={() => setOpen(false)} aria-label="Close music panel" className="rounded-full p-1 hover:bg-white/10">
                <X size={18} />
              </button>
            </div>
            <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Mood">
              {MOODS.map((md) => (
                <button
                  key={md.id}
                  role="radio"
                  aria-checked={m.mood.id === md.id}
                  onClick={() => m.setMood(md.id)}
                  className={`rounded-full px-3 py-1 text-sm ${m.mood.id === md.id ? 'bg-white text-ink' : 'bg-white/10 hover:bg-white/20'}`}
                >
                  {md.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              {m.current?.image ? (
                <img src={m.current.image} alt="" className="h-12 w-12 rounded-lg object-cover" />
              ) : (
                <div className="grid h-12 w-12 place-items-center rounded-lg bg-white/10">
                  <Music2 size={20} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{m.current?.title ?? 'Press play to load songs'}</p>
                <p className="truncate text-xs text-white/65">{m.current?.artist ?? `${m.mood.label} mood`}</p>
              </div>
            </div>
            {m.error && <p className="mt-3 rounded-lg bg-white/10 p-2 text-xs text-[#FFC2CF]">{m.error}</p>}
            <div className="mt-4 flex items-center justify-center gap-3">
              <button onClick={m.prev} aria-label="Previous song" className="rounded-full p-2 hover:bg-white/10">
                <SkipBack size={20} />
              </button>
              <button onClick={m.toggle} aria-label={m.playing ? 'Pause music' : 'Play music'} className="grid h-12 w-12 place-items-center rounded-full bg-white text-ink">
                {m.loading ? <Loader2 className="animate-spin" size={22} /> : m.playing ? <Pause size={22} /> : <Play size={22} className="translate-x-[1px]" />}
              </button>
              <button onClick={m.next} aria-label="Next song" className="rounded-full p-2 hover:bg-white/10">
                <SkipForward size={20} />
              </button>
            </div>
            <label className="mt-4 flex items-center gap-3 text-xs text-white/70">
              Volume
              <input type="range" min={0} max={1} step={0.05} value={m.volume} onChange={(e) => m.setVolume(Number(e.target.value))} className="range flex-1" />
            </label>
            <p className="mt-3 text-[0.7rem] text-white/45">Songs stream from the JioSaavn API. The free server can take ~30 s to wake up.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
