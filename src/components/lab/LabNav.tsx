import { Boxes, FlaskConical, Hammer, Briefcase, TerminalSquare, Code2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

const TABS = [
  { to: '/lab', label: 'Overview', icon: Boxes, end: true },
  { to: '/lab/playground', label: 'Playground', icon: TerminalSquare },
  { to: '/lab/builder', label: 'Scenario builder', icon: Hammer },
  { to: '/lab/cases', label: 'Case studies', icon: Briefcase },
  { to: '/lab/code', label: 'Code labs', icon: Code2 },
  { to: '/lab/concepts', label: 'Concept simulators', icon: FlaskConical },
]

export function LabNav() {
  const ref = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    // on narrow screens the tab row scrolls: keep the current tab visible
    const nav = ref.current
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (nav && active) nav.scrollLeft = Math.max(0, active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2)
  }, [pathname])
  return (
    <nav ref={ref} className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4" aria-label="Lab sections">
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
