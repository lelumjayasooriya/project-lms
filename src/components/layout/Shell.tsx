import { Suspense, useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { PageLoader } from '../ui'
import { Icon, type IconName } from '../ui/Icon'
import { cn } from '../../lib/utils'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../lib/usePageTitle'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])
  return null
}

/** Public/marketing chrome: navbar + footer. */
export function SiteShell() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}

/** Full-bleed chrome for the course player and chat — no footer, no scroll. */
export function BareShell() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <Navbar />
      <main className="flex flex-1 flex-col">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

export interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

const STUDENT_NAV: NavItem[] = [
  { to: '/learn', label: 'My learning', icon: 'book', end: true },
  { to: '/learn/schedule', label: 'Live classes', icon: 'calendar' },
  { to: '/learn/grades', label: 'Grades', icon: 'clipboard' },
  { to: '/learn/wishlist', label: 'Wishlist', icon: 'heart' },
  { to: '/learn/instructors', label: 'My instructors', icon: 'users' },
  { to: '/learn/points', label: 'Loyalty points', icon: 'gift' },
  { to: '/learn/purchases', label: 'Purchases', icon: 'dollar' },
  { to: '/learn/certificates', label: 'Certificates', icon: 'award' },
  { to: '/messages', label: 'Messages', icon: 'chat' },
]

const INSTRUCTOR_NAV: NavItem[] = [
  { to: '/teach', label: 'Overview', icon: 'chart', end: true },
  { to: '/teach/courses', label: 'My courses', icon: 'book' },
  { to: '/teach/students', label: 'My students', icon: 'users' },
  { to: '/teach/assessments', label: 'Assessments', icon: 'clipboard' },
  { to: '/teach/questions', label: 'Q&A', icon: 'question' },
  { to: '/teach/announcements', label: 'Announcements', icon: 'megaphone' },
  { to: '/teach/live', label: 'Live classes', icon: 'calendar' },
  { to: '/teach/coupons', label: 'Coupons', icon: 'tag' },
  { to: '/teach/earnings', label: 'Earnings', icon: 'dollar' },
  { to: '/teach/reviews', label: 'Reviews', icon: 'star' },
  { to: '/messages', label: 'Messages', icon: 'chat' },
]

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Analytics', icon: 'chart', end: true },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/courses', label: 'Courses', icon: 'book' },
  { to: '/admin/enrollments', label: 'Enrollments', icon: 'clipboard' },
  { to: '/admin/transactions', label: 'Transactions', icon: 'dollar' },
  { to: '/admin/payouts', label: 'Payouts', icon: 'card' },
  { to: '/admin/coupons', label: 'Coupons', icon: 'tag' },
  { to: '/admin/reviews', label: 'Reviews', icon: 'star' },
  { to: '/admin/loyalty', label: 'Loyalty points', icon: 'gift' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
]

export const NAV_BY_ROLE = {
  student: STUDENT_NAV,
  instructor: INSTRUCTOR_NAV,
  admin: ADMIN_NAV,
}

/**
 * Dashboard chrome. The sidebar collapses into a horizontal scrolling rail on
 * small screens so every destination stays one tap away.
 */
export function DashboardShell() {
  const { user } = useAuth()
  const items = user ? NAV_BY_ROLE[user.role] : []

  return (
    <div className="flex min-h-dvh flex-col bg-paper-soft">
      <ScrollToTop />
      <Navbar />

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav className="sticky top-24 space-y-1">
            {items.map((item) => (
              <SideLink key={item.to} item={item} />
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <nav className="scrollbar-thin -mx-4 mb-6 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:hidden">
            {items.map((item) => (
              <SideLink key={item.to} item={item} compact />
            ))}
          </nav>

          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  )
}

function SideLink({ item, compact }: { item: NavItem; compact?: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 rounded-xl text-sm font-semibold transition-all duration-200',
          compact ? 'shrink-0 whitespace-nowrap px-3.5 py-2' : 'px-3.5 py-2.5',
          isActive
            ? 'bg-brand text-white shadow-brand/30'
            : 'text-ink-muted hover:bg-white hover:text-ink',
        )
      }
    >
      <Icon name={item.icon} size={17} />
      {item.label}
    </NavLink>
  )
}

/** Standard heading block for dashboard pages. */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: React.ReactNode
}) {
  usePageTitle(title)

  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-zinc-600">{description}</p>}
      </div>
      {action}
    </div>
  )
}
