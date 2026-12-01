import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

export function Frame({ title, hint, children, onReset }: { title: string; hint?: string; children: ReactNode; onReset?: () => void }) {
  return (
    <figure className="my-6 overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-[#F7F8FC] px-5 py-3">
        <span className="inline-flex items-center gap-2 font-display text-base font-semibold">
          <span className="grid grid-cols-2 gap-[2px]" aria-hidden="true">
            <i className="block h-1.5 w-1.5 rounded-[2px] bg-p1" />
            <i className="block h-1.5 w-1.5 rounded-[2px] bg-p2" />
            <i className="block h-1.5 w-1.5 rounded-[2px] bg-p3" />
            <i className="block h-1.5 w-1.5 rounded-[2px] bg-p4" />
          </span>
          {title}
        </span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
        {onReset && (
          <button onClick={onReset} className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm text-muted hover:bg-white hover:text-ink" aria-label="Reset simulator">
            <RotateCcw size={14} /> Reset
          </button>
        )}
      </figcaption>
      <div className="p-5 sm:p-6">{children}</div>
    </figure>
  )
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-full bg-canvas p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`relative rounded-full px-3.5 py-1.5 text-sm font-medium ${value === o.value ? 'text-white' : 'text-ink/70 hover:text-ink'}`}
        >
          {value === o.value && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Slider({ label, value, min, max, step = 1, onChange, format }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-semibold tabular-nums">{format ? format(value) : value}</span>
      </span>
      <input type="range" className="range mt-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

/** Step-through controller with optional autoplay. */
export function useStepper(count: number, ms = 1800) {
  const [step, setStep] = useState(0)
  const [auto, setAuto] = useState(false)
  useEffect(() => {
    if (!auto) return
    if (step >= count - 1) {
      setAuto(false)
      return
    }
    const t = setTimeout(() => setStep((s) => s + 1), ms)
    return () => clearTimeout(t)
  }, [auto, step, count, ms])
  return {
    step,
    setStep,
    auto,
    next: () => setStep((s) => Math.min(s + 1, count - 1)),
    prev: () => setStep((s) => Math.max(s - 1, 0)),
    reset: () => {
      setAuto(false)
      setStep(0)
    },
    play: () => {
      if (step >= count - 1) setStep(0)
      setAuto(true)
    },
    stop: () => setAuto(false),
  }
}

export function StepControls({ s, labels }: { s: ReturnType<typeof useStepper>; labels: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1">
        <button className="btn btn-ghost !px-2.5" onClick={s.prev} disabled={s.step === 0} aria-label="Previous step">
          <ChevronLeft size={18} />
        </button>
        <button className="btn btn-primary" onClick={s.auto ? s.stop : s.play}>
          {s.auto ? <Pause size={16} /> : <Play size={16} />}
          {s.auto ? 'Pause' : s.step >= labels.length - 1 ? 'Replay' : 'Play'}
        </button>
        <button className="btn btn-ghost !px-2.5" onClick={s.next} disabled={s.step >= labels.length - 1} aria-label="Next step">
          <ChevronRight size={18} />
        </button>
      </div>
      <ol className="flex flex-wrap gap-1.5" aria-label="Steps">
        {labels.map((l, i) => (
          <li key={i}>
            <button
              onClick={() => s.setStep(i)}
              aria-current={i === s.step ? 'step' : undefined}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${i === s.step ? 'bg-ink text-white' : i < s.step ? 'bg-p3/15 text-ink' : 'bg-canvas text-muted'}`}
            >
              {i + 1}. {l}
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl bg-canvas px-4 py-3">
      <div className="text-xs text-muted">{label}</div>
      <motion.div key={String(value)} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="font-display text-2xl font-bold tabular-nums" style={{ color: tone }}>
        {value}
      </motion.div>
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="mt-4 rounded-xl bg-p5/20 px-4 py-2.5 text-[0.95rem]">{children}</p>
}
