import { BookOpen, Clapperboard, FlaskConical, Home, Layers, ListChecks, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useProgress } from '../lib/progress'
import { CommandPalette } from './CommandPalette'
import { MiniPlayer } from './MiniPlayer'
import { Logo } from './ui'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/learn', label: 'Lessons', icon: BookOpen },
  { to: '/lab', label: 'Lab', icon: FlaskConical },
  { to: '/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/reels', label: 'Reels', icon: Clapperboard },
  { to: '/quiz', label: 'Quiz', icon: ListChecks },
]

export function Layout() {
  const [palette, setPalette] = useState(false)
  const p = useProgress()
  const loc = useLocation()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!loc.hash) window.scrollTo({ top: 0 })
  }, [loc.pathname, loc.hash])

  return (
    <div className="min-h-dvh pb-20 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <NavLink to="/" className="flex items-center gap-2.5" aria-label="Data Engineering 101 home">
            <Logo />
            <span className="truncate font-display text-lg font-bold tracking-tight">Data Engineering 101</span>
          </NavLink>
          <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.slice(1).map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) => `rounded-full px-3.5 py-1.5 text-[0.95rem] font-medium ${isActive ? 'bg-ink text-white' : 'text-ink/75 hover:bg-white hover:text-ink'}`}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setPalette(true)}
              className="flex h-10 items-center gap-2 rounded-full px-3 text-sm text-muted ring-1 ring-line hover:bg-white"
              aria-label="Search the course (Ctrl K)"
            >
              <Search size={17} aria-hidden="true" />
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden rounded bg-canvas px-1.5 text-xs lg:inline">Ctrl K</kbd>
            </button>
            <span className="hidden h-10 items-center rounded-full px-3 text-sm font-semibold ring-1 ring-line sm:flex" title="Experience points earned">
              {p.xp} XP
            </span>
            <MiniPlayer />
          </div>
        </div>
      </header>

      <main id="main">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-white/95 backdrop-blur lg:hidden" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[0.7rem] ${isActive ? 'text-ink font-semibold' : 'text-muted'}`}>
            <n.icon size={20} aria-hidden="true" />
            {n.label}
          </NavLink>
        ))}
      </nav>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  )
}
