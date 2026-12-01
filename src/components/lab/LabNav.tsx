import { Boxes, FlaskConical, Hammer, Briefcase, TerminalSquare } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/lab', label: 'Overview', icon: Boxes, end: true },
  { to: '/lab/playground', label: 'Playground', icon: TerminalSquare },
  { to: '/lab/builder', label: 'Scenario builder', icon: Hammer },
  { to: '/lab/cases', label: 'Case studies', icon: Briefcase },
  { to: '/lab/concepts', label: 'Concept simulators', icon: FlaskConical },
]

export function LabNav() {
  return (
    <nav className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4" aria-label="Lab sections">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) => `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium ${isActive ? 'bg-ink text-white' : 'bg-white text-ink/75 ring-1 ring-line hover:text-ink'}`}
        >
          <t.icon size={15} aria-hidden="true" /> {t.label}
        </NavLink>
      ))}
    </nav>
  )
}
