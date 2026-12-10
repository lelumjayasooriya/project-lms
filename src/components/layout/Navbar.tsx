import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from '../../context/AuthContext'
import { watchConversations, totalUnread } from '../../services/messages'
import { watchNotifications } from '../../services/notifications'
import { HOME_FOR_ROLE } from '../../lib/constants'
import { cn } from '../../lib/utils'
import { Avatar, Badge, ButtonLink } from '../ui'
import { Icon } from '../ui/Icon'
import { Logo } from './Logo'

const PUBLIC_LINKS = [
  { to: '/courses', label: 'Courses' },
  { to: '/instructors', label: 'Instructors' },
]

export function Navbar() {
  const { user, settings, signOut } = useAuth()
  const userId = user?.id
  const navigate = useNavigate()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [alerts, setAlerts] = useState(0)
  const [scrolled, setScrolled] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Condense the header once the page moves. rAF-throttled so fast scrolling
  // (especially on mobile) costs one state check per frame at most.
  useEffect(() => {
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setScrolled(window.scrollY > 8))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [])

  useEffect(() => {
    setDrawerOpen(false)
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!userId) return setUnread(0)
    return watchConversations(userId, (list) => setUnread(totalUnread(list, userId)))
  }, [userId])

  useEffect(() => {
    if (!userId) return setAlerts(0)
    return watchNotifications(userId, (list) => setAlerts(list.filter((n) => !n.read).length))
  }, [userId])

  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [menuOpen])

  const dashboard = user ? HOME_FOR_ROLE[user.role] : '/login'

  async function handleSignOut() {
    await signOut()
    navigate('/')
  }

  return (
    <>
      {settings.banner && (
        <p className="bg-ink px-4 py-2 text-center text-sm font-medium text-white print:hidden">
          {settings.banner}
        </p>
      )}

      {/*
        Wrapping header: flat and full-width at the top of the page; once the
        page scrolls it detaches into a floating pill — inset from the edges,
        fully rounded, blurred and lifted. Heights are balanced (16 = 2 + 14)
        so the sticky element's flow height never changes and content below
        cannot jump when the state flips.
      */}
      <header
        className={cn(
          'sticky top-0 z-40 transition-[padding] duration-300',
          scrolled ? 'px-3 pt-2 sm:px-5 lg:px-8' : 'px-0 pt-0',
        )}
      >
        <nav
          className={cn(
            'mx-auto flex max-w-7xl items-center gap-3 transition-all duration-300',
            scrolled
              ? 'h-14 rounded-full border border-zinc-200/80 bg-white/85 px-3 shadow-lift backdrop-blur-xl sm:px-5'
              : 'h-16 rounded-none border border-transparent bg-white/70 px-4 backdrop-blur-md sm:px-6 lg:px-8',
          )}
        >
          <button
            className="-ml-2 rounded-lg p-2 text-ink lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
          >
            <Icon name="menu" />
          </button>

          <Link to="/" className="mr-2 shrink-0" aria-label="Lumen home">
            <Logo />
          </Link>

          <div className="hidden items-center gap-1 lg:flex">
            {PUBLIC_LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-3.5 py-2 text-sm font-semibold transition-colors',
                    isActive ? 'text-brand' : 'text-ink-muted hover:bg-paper-sunk hover:text-ink',
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </div>

          <div className="flex-1" />

          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              {user.role === 'student' && (
                <Link
                  to="/learn/points"
                  className="hidden items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1.5 text-sm font-bold text-brand transition-colors hover:bg-brand-tint-strong sm:inline-flex"
                  title="Loyalty points balance"
                >
                  <Icon name="gift" size={15} />
                  <span className="tabular-nums">{user.points}</span>
                </Link>
              )}

              <BadgeLink to="/notifications" icon="bell" label="Notifications" count={alerts} />
              <BadgeLink to="/messages" icon="chat" label="Messages" count={unread} />

              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full p-0.5 transition-transform hover:scale-105"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Account menu"
                >
                  <Avatar name={user.name} src={user.avatarUrl} size={34} />
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 top-12 w-60 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1.5 shadow-lift"
                    >
                      <div className="border-b border-zinc-100 px-4 py-3">
                        <p className="truncate text-sm font-bold text-ink">{user.name}</p>
                        <p className="truncate text-xs text-zinc-500">{user.email}</p>
                        <Badge tone="muted" className="mt-2 capitalize">
                          {user.role}
                        </Badge>
                      </div>

                      <MenuLink to={dashboard} icon="chart" label="Dashboard" />
                      {user.role === 'student' && (
                        <>
                          <MenuLink to="/learn/instructors" icon="users" label="My instructors" />
                          <MenuLink to="/learn/points" icon="gift" label={`Points · ${user.points}`} />
                          <MenuLink to="/learn/purchases" icon="dollar" label="Purchase history" />
                        </>
                      )}
                      {user.role === 'instructor' && (
                        <>
                          <MenuLink to="/teach/courses" icon="book" label="My courses" />
                          <MenuLink to="/teach/students" icon="users" label="My students" />
                        </>
                      )}
                      <MenuLink to="/settings" icon="settings" label="Account settings" />

                      <button
                        onClick={handleSignOut}
                        role="menuitem"
                        className="flex w-full items-center gap-3 border-t border-zinc-100 px-4 py-2.5 text-left text-sm font-medium text-brand transition-colors hover:bg-brand-tint"
                      >
                        <Icon name="logout" size={16} />
                        Sign out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-full px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-paper-sunk"
              >
                Log in
              </Link>
              <ButtonLink to="/signup" size="sm">
                Get started
              </ButtonLink>
            </div>
          )}
        </nav>
      </header>

      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  )
}

function BadgeLink({
  to,
  icon,
  label,
  count,
}: {
  to: string
  icon: 'bell' | 'chat'
  label: string
  count: number
}) {
  return (
    <Link
      to={to}
      className="relative rounded-full p-2.5 text-ink-muted transition-colors hover:bg-paper-sunk hover:text-ink"
      aria-label={count ? `${label}, ${count} unread` : label}
    >
      <Icon name={icon} size={19} />
      {count > 0 && (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}

function MenuLink({ to, icon, label }: { to: string; icon: 'chart' | 'users' | 'gift' | 'dollar' | 'book' | 'settings'; label: string }) {
  return (
    <Link
      to={to}
      role="menuitem"
      className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-paper-sunk hover:text-ink"
    >
      <Icon name={icon} size={16} />
      {label}
    </Link>
  )
}

function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  const links = [
    ...PUBLIC_LINKS,
    ...(user
      ? [
          { to: HOME_FOR_ROLE[user.role], label: 'Dashboard' },
          { to: '/messages', label: 'Messages' },
          ...(user.role === 'student'
            ? [
                { to: '/learn/instructors', label: 'My instructors' },
                { to: '/learn/points', label: `Points · ${user.points}` },
                { to: '/learn/certificates', label: 'Certificates' },
              ]
            : []),
          ...(user.role === 'instructor'
            ? [
                { to: '/teach/courses', label: 'My courses' },
                { to: '/teach/students', label: 'My students' },
                { to: '/teach/earnings', label: 'Earnings' },
              ]
            : []),
          { to: '/settings', label: 'Account settings' },
        ]
      : [
          { to: '/login', label: 'Log in' },
          { to: '/signup', label: 'Create account' },
        ]),
  ]

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <motion.div
            className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            className="absolute inset-y-0 left-0 w-[82%] max-w-xs bg-white shadow-lift"
            aria-label="Navigation"
          >
            <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-4">
              <Logo />
              <button onClick={onClose} aria-label="Close menu" className="rounded-lg p-2">
                <Icon name="close" />
              </button>
            </div>
            <nav className="flex flex-col p-3">
              {links.map((l) => (
                <NavLink
                  key={l.to + l.label}
                  to={l.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-xl px-4 py-3 text-sm font-semibold transition-colors',
                      isActive ? 'bg-brand-tint text-brand' : 'text-ink hover:bg-paper-sunk',
                    )
                  }
                >
                  {l.label}
                </NavLink>
              ))}
            </nav>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
