import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Course, Enrollment, Review, Transaction } from '../../lib/types'
import { listCoursesByInstructor } from '../../services/courses'
import { listEnrollmentsForInstructor, listTransactionsForInstructor } from '../../services/enrollments'
import { listReviewsForInstructor } from '../../services/reviews'
import { useAuth } from '../../context/AuthContext'
import { averageRating, cn, formatCompact, formatMoney, formatRelative } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Avatar,
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  PageLoader,
  Progress,
  Stars,
  Stat,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function InstructorDashboard() {
  const { user, settings } = useAuth()
  const [courses, setCourses] = useState<Course[]>([])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let alive = true
    Promise.all([
      listCoursesByInstructor(user.id).catch(() => [] as Course[]),
      listEnrollmentsForInstructor(user.id).catch(() => [] as Enrollment[]),
      listTransactionsForInstructor(user.id).catch(() => [] as Transaction[]),
      listReviewsForInstructor(user.id).catch(() => [] as Review[]),
    ])
      .then(([c, e, t, r]) => {
        if (!alive) return
        setCourses(c)
        setEnrollments(e)
        setTransactions(t)
        setReviews(r)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  const stats = useMemo(() => {
    const revenue = transactions.reduce((s, t) => s + t.amount, 0)
    const students = new Set(enrollments.map((e) => e.studentId)).size
    const published = courses.filter((c) => c.status === 'published').length
    const visible = reviews.filter((r) => !r.hidden)
    const rating = visible.length
      ? visible.reduce((s, r) => s + r.rating, 0) / visible.length
      : 0
    const completions = enrollments.filter((e) => e.progress === 100).length
    const completionRate = enrollments.length
      ? Math.round((completions / enrollments.length) * 100)
      : 0
    const views = courses.reduce((s, c) => s + c.views, 0)
    return { revenue, students, published, rating, reviewCount: visible.length, completionRate, views }
  }, [transactions, enrollments, courses, reviews])

  /** Per-course analytics, richest first. */
  const courseRows = useMemo(
    () =>
      courses
        .map((c) => {
          const own = enrollments.filter((e) => e.courseId === c.id)
          const done = own.filter((e) => e.progress === 100).length
          const revenue = transactions
            .filter((t) => t.courseId === c.id)
            .reduce((s, t) => s + t.amount, 0)
          return {
            course: c,
            enrolled: own.length,
            completionRate: own.length ? Math.round((done / own.length) * 100) : 0,
            revenue,
          }
        })
        .sort((a, b) => b.revenue - a.revenue || b.enrolled - a.enrolled),
    [courses, enrollments, transactions],
  )

  const recentStudents = useMemo(
    () => [...enrollments].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5),
    [enrollments],
  )

  const recentReviews = useMemo(
    () => [...reviews].filter((r) => !r.hidden).sort((a, b) => b.createdAt - a.createdAt).slice(0, 4),
    [reviews],
  )

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title={`Hello, ${user?.name.split(' ')[0]}`}
        description="How your courses and students are doing."
        action={
          <ButtonLink to="/teach/courses/new" size="sm">
            <Icon name="plus" size={15} />
            New course
          </ButtonLink>
        }
      />

      {user?.status === 'pending' && (
        <div className="mb-7 rounded-card border border-brand-tint-strong bg-brand-tint p-5">
          <p className="flex items-center gap-2 text-sm font-bold text-brand">
            <Icon name="clock" size={16} />
            Your instructor account is awaiting approval
          </p>
          <p className="mt-1.5 text-sm text-zinc-700">
            You can build courses now, but publishing unlocks once an administrator approves your
            account.
          </p>
        </div>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Total earnings"
          value={formatMoney(stats.revenue, settings.currency)}
          sub={`${transactions.length} orders`}
          accent
        />
        <Stat label="Students" value={formatCompact(stats.students)} sub="assigned to you" />
        <Stat label="Published" value={stats.published} sub={`${courses.length} total courses`} />
        <Stat
          label="Rating"
          value={stats.reviewCount ? stats.rating.toFixed(1) : '—'}
          sub={`${stats.reviewCount} reviews`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Course analytics */}
        <section className="lg:col-span-2">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">Course performance</h2>
            <ButtonLink to="/teach/courses" variant="ghost" size="sm">
              Manage courses
            </ButtonLink>
          </div>

          {courseRows.length === 0 ? (
            <EmptyState
              icon="book"
              title="No courses yet"
              description="Create your first course and start teaching."
              action={<ButtonLink to="/teach/courses/new">Create a course</ButtonLink>}
            />
          ) : (
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-zinc-200">
                {courseRows.map(({ course, enrolled, completionRate, revenue }) => (
                  <li key={course.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/teach/courses/${course.id}/edit`}
                          className="block truncate text-sm font-bold text-ink hover:text-brand"
                        >
                          {course.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-zinc-500">
                          <Badge tone={course.status === 'published' ? 'neutral' : 'outline'}>
                            {course.status}
                          </Badge>
                          {course.moderation === 'hidden' && <Badge tone="brand">Hidden</Badge>}
                          <span>{course.views} views</span>
                          {course.ratingCount > 0 && (
                            <span className="flex items-center gap-1">
                              <Stars rating={averageRating(course)} size={11} />
                              {averageRating(course).toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-bold text-ink tabular-nums">
                          {formatMoney(revenue, settings.currency)}
                        </p>
                        <p className="text-xs text-zinc-500">{enrolled} enrolled</p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <Progress value={completionRate} size="sm" className="flex-1" />
                      <span className="w-28 shrink-0 text-right text-xs text-zinc-500">
                        {completionRate}% completion
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>

        {/* Side rail */}
        <div className="space-y-6">
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="text-lg font-bold text-ink">New students</h2>
              <ButtonLink to="/teach/students" variant="ghost" size="sm">
                All
              </ButtonLink>
            </div>

            {recentStudents.length === 0 ? (
              <Card>
                <p className="text-sm text-zinc-500">
                  Students appear here as soon as someone buys one of your courses.
                </p>
              </Card>
            ) : (
              <Card className="p-0 sm:p-0">
                <ul className="divide-y divide-zinc-200">
                  {recentStudents.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                      <Avatar name={e.studentName} src={e.studentAvatar} size={34} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{e.studentName}</p>
                        <p className="truncate text-xs text-zinc-500">{e.courseTitle}</p>
                      </div>
                      <span className="shrink-0 text-xs text-zinc-400">
                        {formatRelative(e.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="text-lg font-bold text-ink">Latest reviews</h2>
              <ButtonLink to="/teach/reviews" variant="ghost" size="sm">
                All
              </ButtonLink>
            </div>

            {recentReviews.length === 0 ? (
              <Card>
                <p className="text-sm text-zinc-500">No reviews yet.</p>
              </Card>
            ) : (
              <div className="space-y-3">
                {recentReviews.map((r) => (
                  <Card key={r.id} className="p-4 sm:p-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.studentName} src={r.studentAvatar} size={28} />
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                        {r.studentName}
                      </p>
                      <Stars rating={r.rating} size={12} />
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-zinc-600">{r.comment}</p>
                    <p
                      className={cn(
                        'mt-2 text-xs font-semibold',
                        r.reply ? 'text-zinc-400' : 'text-brand',
                      )}
                    >
                      {r.reply ? 'Replied' : 'Awaiting your reply'}
                    </p>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
