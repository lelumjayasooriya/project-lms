import { Link } from 'react-router'
import { Logo } from './Logo'

const COLUMNS = [
  {
    title: 'Learn',
    links: [
      { to: '/courses', label: 'Browse courses' },
      { to: '/courses?pricing=free', label: 'Free courses' },
      { to: '/courses?pricing=points', label: 'Redeem with points' },
      { to: '/instructors', label: 'Find an instructor' },
    ],
  },
  {
    title: 'Teach',
    links: [
      { to: '/signup?role=instructor', label: 'Become an instructor' },
      { to: '/teach', label: 'Instructor dashboard' },
      { to: '/teach/courses/new', label: 'Create a course' },
    ],
  },
  {
    title: 'Account',
    links: [
      { to: '/login', label: 'Log in' },
      { to: '/signup', label: 'Sign up' },
      { to: '/messages', label: 'Messages' },
      { to: '/admin/login', label: 'Admin' },
    ],
  },
]

export function Footer() {
  return (
    <footer className="mt-20 bg-ink text-zinc-400">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div>
          <Logo inverted />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            Buy a whole course or just the lecture you need. Track progress, earn points, redeem
            them for something new.
          </p>
        </div>

        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-white">
              {col.title}
            </h3>
            <ul className="space-y-2.5">
              {col.links.map((l) => (
                <li key={l.to + l.label}>
                  <Link to={l.to} className="text-sm transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Lumen. All rights reserved.</p>
          <nav aria-label="Legal" className="flex gap-5">
            <Link to="/help" className="hover:text-white">
              Help
            </Link>
            <Link to="/terms" className="hover:text-white">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-white">
              Privacy
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
