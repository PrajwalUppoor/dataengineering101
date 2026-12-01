import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-xl place-items-center px-6 py-24 text-center">
      <div className="flex gap-1.5" aria-hidden="true">
        {['p1', 'p2', 'p3'].map((c, i) => (
          <span key={c} className={`h-8 w-8 rounded-lg ${i === 1 ? 'opacity-25' : ''}`} style={{ background: `var(--color-${c})` }} />
        ))}
      </div>
      <h1 className="mt-6 text-4xl font-extrabold">This partition is empty</h1>
      <p className="mt-3 text-muted">There is no page at this address. Pick a lesson from the course map instead.</p>
      <Link to="/learn" className="btn btn-primary mt-6">
        Browse lessons
      </Link>
    </div>
  )
}
