import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import type { Course, PointsEntry } from '../../lib/types'
import { listPointsForStudent } from '../../services/points'
import { listPublicCourses } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { formatDate, isPointsRedeemable } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { CourseCard } from '../../components/course/CourseCard'
import { ButtonLink, Card, EmptyState, PageLoader, Stat } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

const REASON_LABELS: Record<PointsEntry['reason'], string> = {
  'course-completion': 'Course completed',
  redemption: 'Redeemed',
  'admin-adjustment': 'Adjusted by admin',
  'signup-bonus': 'Welcome bonus',
  expiry: 'Expired',
  refund: 'Refunded',
}

export default function Points() {
  const { user, settings } = useAuth()
  const [entries, setEntries] = useState<PointsEntry[]>([])
  const [redeemable, setRedeemable] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let alive = true
    Promise.all([
      listPointsForStudent(user.id).catch(() => [] as PointsEntry[]),
      listPublicCourses().catch(() => [] as Course[]),
    ])
      .then(([ledger, courses]) => {
        if (!alive) return
        setEntries(ledger)
        setRedeemable(courses.filter(isPointsRedeemable))
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  const totals = useMemo(() => {
    const earned = entries.filter((e) => e.delta > 0).reduce((s, e) => s + e.delta, 0)
    const spent = entries.filter((e) => e.reason === 'redemption').reduce((s, e) => s + Math.abs(e.delta), 0)
    return { earned, spent }
  }, [entries])

  /** Courses the current balance already covers, cheapest first. */
  const affordable = useMemo(
    () =>
      redeemable
        .filter((c) => c.pointsPrice !== null && c.pointsPrice <= (user?.points ?? 0))
        .sort((a, b) => (a.pointsPrice ?? 0) - (b.pointsPrice ?? 0)),
    [redeemable, user],
  )

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="Loyalty points"
        description="Earn points by finishing courses, then spend them on new ones."
      />

      <div className="mb-8 grid gap-5 lg:grid-cols-[1fr_2fr]">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col justify-between rounded-card bg-brand p-6 text-white shadow-brand"
        >
          <div className="flex items-center gap-2 text-white/80">
            <Icon name="gift" size={18} />
            <span className="text-sm font-semibold">Current balance</span>
          </div>
          <p className="mt-4 text-5xl font-extrabold tabular-nums">{user?.points ?? 0}</p>
          <p className="mt-1 text-sm text-white/80">
            point{user?.points === 1 ? '' : 's'} available
          </p>
          <ButtonLink
            to="/courses?pricing=points"
            variant="secondary"
            className="mt-5"
            fullWidth
          >
            Spend your points
          </ButtonLink>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Stat label="Total earned" value={totals.earned} sub="all time" />
          <Stat label="Total spent" value={totals.spent} sub="on courses" />
          <Stat
            label="Per completion"
            value={settings.pointsPerCompletion}
            sub="set by the platform"
          />
          <Stat
            label="Expiry"
            value={settings.pointsExpiryDays ? `${settings.pointsExpiryDays}d` : 'Never'}
            sub={settings.pointsExpiryDays ? 'after earning' : 'points do not expire'}
          />
        </div>
      </div>

      {affordable.length > 0 && (
        <section className="mb-9">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">You can get these for free</h2>
              <p className="mt-0.5 text-sm text-zinc-600">
                Courses your {user?.points} points already cover.
              </p>
            </div>
            <ButtonLink to="/courses?pricing=points" variant="ghost" size="sm">
              See all redeemable
            </ButtonLink>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {affordable.slice(0, 3).map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-lg font-bold text-ink">Points history</h2>

        {entries.length === 0 ? (
          <EmptyState
            icon="gift"
            title="No points activity yet"
            description="Complete a course to earn your first points."
            action={<ButtonLink to="/learn">My courses</ButtonLink>}
          />
        ) : (
          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-zinc-200">
              {entries.map((e) => (
                <li key={e.id} className="flex items-center gap-4 px-5 py-4">
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                      e.delta > 0 ? 'bg-brand-tint text-brand' : 'bg-paper-sunk text-zinc-500'
                    }`}
                  >
                    <Icon name={e.delta > 0 ? 'gift' : 'dollar'} size={16} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{e.note}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {REASON_LABELS[e.reason]} · {formatDate(e.createdAt)}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        e.delta > 0 ? 'text-brand' : 'text-ink'
                      }`}
                    >
                      {e.delta > 0 ? '+' : ''}
                      {e.delta}
                    </p>
                    <p className="text-xs text-zinc-400 tabular-nums">bal {e.balanceAfter}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </>
  )
}
