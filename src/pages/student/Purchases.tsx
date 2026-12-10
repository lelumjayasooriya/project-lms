import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Transaction } from '../../lib/types'
import { listTransactionsForStudent } from '../../services/enrollments'
import { useAuth } from '../../context/AuthContext'
import { formatDate, formatMoney, isPaid } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { Badge, ButtonLink, Card, EmptyState, PageLoader, Stat } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function Purchases() {
  const { user, settings } = useAuth()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let alive = true
    listTransactionsForStudent(user.id)
      .catch(() => [] as Transaction[])
      .then((list) => alive && setTransactions(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  const totals = useMemo(() => {
    const paid = transactions.filter(isPaid)
    const money = paid.reduce((s, t) => s + t.amount, 0)
    const points = paid.reduce((s, t) => s + t.points, 0)
    return { money, points }
  }, [transactions])

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader title="Purchase history" description="Every course and lecture you've bought." />

      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <Stat label="Purchases" value={transactions.length} sub="orders placed" />
        <Stat label="Total spent" value={formatMoney(totals.money, settings.currency)} sub="lifetime" />
        <Stat label="Points redeemed" value={totals.points} sub="across all orders" accent />
      </div>

      {transactions.length === 0 ? (
        <EmptyState
          icon="receipt"
          title="No purchases yet"
          description="When you buy a course or a lecture it shows up here."
          action={<ButtonLink to="/courses">Browse courses</ButtonLink>}
        />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {transactions.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                    t.method === 'points' ? 'bg-brand-tint text-brand' : 'bg-paper-sunk text-ink'
                  }`}
                >
                  <Icon name={t.method === 'points' ? 'gift' : 'dollar'} size={17} />
                </span>

                <div className="min-w-0 flex-1">
                  <Link
                    to={`/courses/${t.courseId}`}
                    className="block truncate text-sm font-bold text-ink hover:text-brand"
                  >
                    {t.courseTitle}
                  </Link>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {t.instructorName} · {formatDate(t.createdAt)}
                  </p>
                </div>

                {!isPaid(t) && (
                  <Badge tone={t.status === 'pending' ? 'brand' : 'outline'}>
                    {t.status === 'pending'
                      ? 'Awaiting approval'
                      : t.status === 'refunded'
                        ? 'Refunded'
                        : 'Declined'}
                  </Badge>
                )}

                <Badge tone={t.scope === 'full' ? 'neutral' : 'outline'}>
                  {t.scope === 'full' ? 'Full course' : `${t.lectureIds.length} lectures`}
                </Badge>

                <div className="shrink-0 text-right">
                  {t.method === 'points' ? (
                    <p className="flex items-center justify-end gap-1 text-sm font-bold text-brand">
                      <Icon name="gift" size={13} />
                      {t.points} pts
                    </p>
                  ) : (
                    <p className="text-sm font-bold text-ink tabular-nums">
                      {t.amount === 0 ? 'Free' : formatMoney(t.amount, settings.currency)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
