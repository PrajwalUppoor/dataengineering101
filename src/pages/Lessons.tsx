import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { modules, tracks } from '../content'
import { useProgress } from '../lib/progress'

export default function Lessons() {
  const p = useProgress()
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-[clamp(2.2rem,5vw,3.4rem)] font-extrabold">Lessons</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink/75">Each lesson is one course document, explained with its own simulator. Facts are quoted from the document, so you can trust what you memorise. The tools lessons quote our research notes, which cite the O'Reilly books they come from.</p>
      {tracks.map((t) => (
        <section key={t.id} className="mt-12" aria-labelledby={`t-${t.id}`}>
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-[3px]" style={{ background: t.color }} aria-hidden="true" />
            <h2 id={`t-${t.id}`} className="text-2xl font-bold">
              {t.title}
            </h2>
          </div>
          <p className="mt-1 text-muted">{t.blurb}</p>
          <ol className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
            {t.modules.map((n) => {
              const m = modules.find((x) => x.num === n)!
              const done = p.completed.includes(n)
              return (
                <li key={n}>
                  <Link to={`/learn/${m.slug}`} className="flex items-start gap-4 px-5 py-4 hover:bg-canvas/60">
                    <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full font-display font-bold ${done ? 'text-white' : 'bg-canvas'}`} style={done ? { background: t.color } : undefined}>
                      {done ? <Check size={16} aria-label="completed" /> : n}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-lg font-semibold">{m.title}</span>
                      <span className="line-clamp-2 text-[0.95rem] text-muted">{m.summary}</span>
                    </span>
                    <span className="hidden shrink-0 text-sm text-muted sm:block">{m.minutes} min</span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
