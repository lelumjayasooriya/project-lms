import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Course, Enrollment, Payout, Review, Transaction, UserProfile } from '../../lib/types'
import { listAllUsers } from '../../services/users'
import { listAllCourses } from '../../services/courses'
import { listAllEnrollments, listAllTransactions } from '../../services/enrollments'
import { listAllReviews } from '../../services/reviews'
import { listPayouts } from '../../services/commerce'
import { useAuth } from '../../context/AuthContext'
import {
  averageRating,
  cn,
  formatCompact,
  formatMoney,
  formatRelative,
  isPaid,
} from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { Avatar, Badge, ButtonLink, Card, PageLoader, Stars, Stat } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

/** Buckets the last 30 days of revenue into a sparkline-friendly series. */
function revenueByDay(transactions: Transaction[], days = 30) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const startMs = start.getTime() - (days - 1) * 86_400_000

  const series = Array.from({ length: days }, (_, i) => ({
    day: startMs + i * 86_400_000,
    amount: 0,
  }))

  for (const t of transactions) {
    const index = Math.floor((t.createdAt - startMs) / 86_400_000)
    if (index >= 0 && index < days) series[index].amount += t.amount
  }

  return series
}

export default function AdminDashboard() {
  const { settings } = useAuth()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  /** Paid ones only; the rest are not revenue. */
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [pendingOrders, setPendingOrders] = useState(0)
  const [pendingPayouts, setPendingPayouts] = useState(0)
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    Promise.all([
      listAllUsers().catch(() => [] as UserProfile[]),
      listAllCourses().catch(() => [] as Course[]),
      listAllEnrollments().catch(() => [] as Enrollment[]),
      listAllTransactions().catch(() => [] as Transaction[]),
      listAllReviews().catch(() => [] as Review[]),
      listPayouts().catch(() => [] as Payout[]),
    ])
      .then(([u, c, e, t, r, p]) => {
        if (!alive) return
        setUsers(u)
        setCourses(c)
        setEnrollments(e)
        setTransactions(t.filter(isPaid))
        setPendingOrders(t.filter((x) => x.status === 'pending').length)
        setPendingPayouts(p.filter((x) => x.status === 'requested').length)
        setReviews(r)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const stats = useMemo(() => {
    const revenue = transactions.reduce((s, t) => s + t.amount, 0)
    const pointsSpent = transactions.reduce((s, t) => s + t.points, 0)
    const students = users.filter((u) => u.role === 'student')
    const instructors = users.filter((u) => u.role === 'instructor')
    const pendingInstructors = instructors.filter((u) => u.status === 'pending').length
    const published = courses.filter((c) => c.status === 'published').length
    const hidden = courses.filter((c) => c.moderation === 'hidden').length
    const completions = enrollments.filter((e) => e.progress === 100).length
    const outstandingPoints = students.reduce((s, u) => s + u.points, 0)

    const monthAgo = Date.now() - 30 * 86_400_000
    const newUsers30 = users.filter((u) => u.createdAt >= monthAgo).length
    const revenue30 = transactions
      .filter((t) => t.createdAt >= monthAgo)
      .reduce((s, t) => s + t.amount, 0)

    return {
      revenue,
      revenue30,
      pointsSpent,
      students: students.length,
      instructors: instructors.length,
      pendingInstructors,
      published,
      hidden,
      completions,
      outstandingPoints,
      newUsers30,
      completionRate: enrollments.length
        ? Math.round((completions / enrollments.length) * 100)
        : 0,
    }
  }, [users, courses, enrollments, transactions])

  const series = useMemo(() => revenueByDay(transactions), [transactions])
  const peak = useMemo(() => Math.max(1, ...series.map((s) => s.amount)), [series])

  const topCourses = useMemo(
    () =>
      [...courses]
        .map((c) => ({
          course: c,
          revenue: transactions
            .filter((t) => t.courseId === c.id)
            .reduce((s, t) => s + t.amount, 0),
        }))
        .sort((a, b) => b.revenue - a.revenue || b.course.enrollmentCount - a.course.enrollmentCount)
        .slice(0, 6),
    [courses, transactions],
  )

  const topInstructors = useMemo(
    () =>
      users
        .filter((u) => u.role === 'instructor')
        .map((u) => {
          const own = courses.filter((c) => c.instructorId === u.id)
          return {
            instructor: u,
            courses: own.length,
            students: new Set(
              enrollments.filter((e) => e.instructorId === u.id).map((e) => e.studentId),
            ).size,
            revenue: transactions
              .filter((t) => t.instructorId === u.id)
              .reduce((s, t) => s + t.amount, 0),
          }
        })
        .sort((a, b) => b.revenue - a.revenue || b.students - a.students)
        .slice(0, 5),
    [users, courses, enrollments, transactions],
  )

  const pendingReviewCount = reviews.filter((r) => r.hidden).length

  const activity = useMemo(() => {
    type Row = { id: string; icon: 'dollar' | 'users' | 'star' | 'book'; text: string; at: number }
    const rows: Row[] = [
      ...transactions.slice(0, 12).map((t) => ({
        id: `t-${t.id}`,
        icon: 'dollar' as const,
        text: `${t.studentName} bought ${t.courseTitle}`,
        at: t.createdAt,
      })),
      ...users.slice(0, 12).map((u) => ({
        id: `u-${u.id}`,
        icon: 'users' as const,
        text: `${u.name} joined as ${u.role}`,
        at: u.createdAt,
      })),
      ...reviews.slice(0, 12).map((r) => ({
        id: `r-${r.id}`,
        icon: 'star' as const,
        text: `${r.studentName} rated ${r.targetTitle} ${r.rating}/5`,
        at: r.createdAt,
      })),
      ...courses.slice(0, 12).map((c) => ({
        id: `c-${c.id}`,
        icon: 'book' as const,
        text: `${c.instructorName} created ${c.title}`,
        at: c.createdAt,
      })),
    ]
    return rows.sort((a, b) => b.at - a.at).slice(0, 10)
  }, [transactions, users, reviews, courses])

  if (loading) return <PageLoader label="Loading platform analytics" />

  return (
    <>
      <PageHeader
        title="Platform analytics"
        description="Everything happening across Lumen at a glance."
      />

      {(stats.pendingInstructors > 0 ||
        pendingReviewCount > 0 ||
        pendingOrders > 0 ||
        pendingPayouts > 0) && (
        <div className="mb-7 flex flex-wrap gap-3">
          {[
            {
              count: pendingOrders,
              to: '/admin/transactions?status=pending',
              label: 'order',
              suffix: 'awaiting approval',
            },
            {
              count: pendingPayouts,
              to: '/admin/payouts',
              label: 'payout',
              suffix: 'requested',
            },
          ]
            .filter((alert) => alert.count > 0)
            .map((alert) => (
              <Link
                key={alert.to}
                to={alert.to}
                className="flex flex-1 items-center gap-3 rounded-card border border-brand-tint-strong bg-brand-tint px-5 py-4 transition-colors hover:bg-brand-tint-strong"
              >
                <Icon name="dollar" size={18} className="shrink-0 text-brand" />
                <span className="text-sm font-semibold text-brand">
                  {alert.count} {alert.label}
                  {alert.count === 1 ? '' : 's'} {alert.suffix}
                </span>
                <Icon name="arrowRight" size={16} className="ml-auto shrink-0 text-brand" />
              </Link>
            ))}
          {stats.pendingInstructors > 0 && (
            <Link
              to="/admin/users?status=pending"
              className="flex flex-1 items-center gap-3 rounded-card border border-brand-tint-strong bg-brand-tint px-5 py-4 transition-colors hover:bg-brand-tint-strong"
            >
              <Icon name="clock" size={18} className="shrink-0 text-brand" />
              <span className="text-sm font-semibold text-brand">
                {stats.pendingInstructors} instructor
                {stats.pendingInstructors === 1 ? '' : 's'} awaiting approval
              </span>
              <Icon name="arrowRight" size={16} className="ml-auto shrink-0 text-brand" />
            </Link>
          )}
          {pendingReviewCount > 0 && (
            <Link
              to="/admin/reviews"
              className="flex flex-1 items-center gap-3 rounded-card border border-zinc-200 bg-white px-5 py-4 transition-colors hover:bg-paper-soft"
            >
              <Icon name="eyeOff" size={18} className="shrink-0 text-ink-muted" />
              <span className="text-sm font-semibold text-ink">
                {pendingReviewCount} hidden review{pendingReviewCount === 1 ? '' : 's'}
              </span>
              <Icon name="arrowRight" size={16} className="ml-auto shrink-0 text-ink-muted" />
            </Link>
          )}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Total revenue"
          value={formatMoney(stats.revenue, settings.currency)}
          sub={`${formatMoney(stats.revenue30, settings.currency)} in 30 days`}
          accent
        />
        <Stat
          label="Students"
          value={formatCompact(stats.students)}
          sub={`${stats.newUsers30} new in 30 days`}
        />
        <Stat
          label="Instructors"
          value={stats.instructors}
          sub={stats.pendingInstructors ? `${stats.pendingInstructors} pending` : 'all approved'}
        />
        <Stat
          label="Courses"
          value={courses.length}
          sub={`${stats.published} published · ${stats.hidden} hidden`}
        />
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Enrollments" value={formatCompact(enrollments.length)} sub="all time" />
        <Stat
          label="Completion rate"
          value={`${stats.completionRate}%`}
          sub={`${stats.completions} finished`}
        />
        <Stat
          label="Points outstanding"
          value={formatCompact(stats.outstandingPoints)}
          sub={`${formatCompact(stats.pointsSpent)} redeemed`}
        />
        <Stat label="Reviews" value={reviews.length} sub={`${pendingReviewCount} hidden`} />
      </div>

      {/* Revenue trend */}
      <Card className="mb-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Revenue, last 30 days</h2>
            <p className="mt-0.5 text-sm text-zinc-600">
              {formatMoney(stats.revenue30, settings.currency)} across{' '}
              {transactions.filter((t) => t.createdAt >= Date.now() - 30 * 86_400_000).length}{' '}
              orders
            </p>
          </div>
          <ButtonLink to="/admin/transactions" variant="ghost" size="sm">
            All transactions
          </ButtonLink>
        </div>

        <div className="flex h-40 items-end gap-1" role="img" aria-label="Daily revenue for the last 30 days">
          {series.map((point) => (
            <div key={point.day} className="group relative flex h-full flex-1 items-end">
              <div
                className={cn(
                  'w-full rounded-t transition-colors',
                  point.amount > 0 ? 'bg-brand group-hover:bg-brand-dark' : 'bg-paper-sunk',
                )}
                style={{ height: `${Math.max(point.amount > 0 ? 4 : 2, (point.amount / peak) * 100)}%` }}
              />
              <span className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[10px] font-semibold text-white group-hover:block">
                {new Date(point.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                {' · '}
                {formatMoney(point.amount, settings.currency)}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Top courses */}
        <section className="lg:col-span-2">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">Top courses</h2>
            <ButtonLink to="/admin/courses" variant="ghost" size="sm">
              Manage
            </ButtonLink>
          </div>

          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-zinc-200">
              {topCourses.map(({ course, revenue }) => (
                <li key={course.id} className="flex items-center gap-3 px-5 py-3.5">
                  <img
                    src={course.thumbnailUrl || undefined}
                    alt=""
                    loading="lazy"
                    className="hidden h-11 w-16 shrink-0 rounded-lg bg-paper-sunk object-cover sm:block"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/courses/${course.id}`}
                      className="block truncate text-sm font-bold text-ink hover:text-brand"
                    >
                      {course.title}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="truncate">{course.instructorName}</span>
                      {course.ratingCount > 0 && (
                        <span className="flex items-center gap-1">
                          <Stars rating={averageRating(course)} size={11} />
                          {averageRating(course).toFixed(1)}
                        </span>
                      )}
                      {course.moderation === 'hidden' && <Badge tone="brand">Hidden</Badge>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums text-ink">
                      {formatMoney(revenue, settings.currency)}
                    </p>
                    <p className="text-xs text-zinc-500">{course.enrollmentCount} enrolled</p>
                  </div>
                </li>
              ))}
              {topCourses.length === 0 && (
                <li className="px-5 py-8 text-center text-sm text-zinc-500">No courses yet.</li>
              )}
            </ul>
          </Card>
        </section>

        {/* Side rail */}
        <div className="space-y-6">
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="text-lg font-bold text-ink">Top instructors</h2>
              <ButtonLink to="/admin/users?role=instructor" variant="ghost" size="sm">
                All
              </ButtonLink>
            </div>

            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-zinc-200">
                {topInstructors.map(({ instructor, students, revenue }) => (
                  <li key={instructor.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={instructor.name} src={instructor.avatarUrl} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{instructor.name}</p>
                      <p className="truncate text-xs text-zinc-500">{students} students</p>
                    </div>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-ink">
                      {formatMoney(revenue, settings.currency)}
                    </span>
                  </li>
                ))}
                {topInstructors.length === 0 && (
                  <li className="px-4 py-8 text-center text-sm text-zinc-500">
                    No instructors yet.
                  </li>
                )}
              </ul>
            </Card>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-bold text-ink">Recent activity</h2>
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-zinc-200">
                {activity.map((row) => (
                  <li key={row.id} className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-paper-sunk text-ink-muted">
                      <Icon name={row.icon} size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm text-ink">{row.text}</p>
                      <p className="mt-0.5 text-xs text-zinc-400">{formatRelative(row.at)}</p>
                    </div>
                  </li>
                ))}
                {activity.length === 0 && (
                  <li className="px-4 py-8 text-center text-sm text-zinc-500">
                    Nothing has happened yet.
                  </li>
                )}
              </ul>
            </Card>
          </section>
        </div>
      </div>
    </>
  )
}
