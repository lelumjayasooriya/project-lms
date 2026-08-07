import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import type { Transaction } from '../../lib/types'
import { listTransactionsForInstructor } from '../../services/enrollments'
import { useAuth } from '../../context/AuthContext'
import { formatDate, formatMoney } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { Badge, Card, EmptyState, PageLoader, Stat } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function Earnings() {
  const { user, settings } = useAuth()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let alive = true
    listTransactionsForInstructor(user.id)
      .catch(() => [] as Transaction[])
      .then((list) =>
        alive && setTransactions([...list].sort((a, b) => b.createdAt - a.createdAt)),
      )
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  const summary = useMemo(() => {
    const total = transactions.reduce((s, t) => s + t.amount, 0)
    const monthAgo = Date.now() - 30 * 86_400_000
    const recent = transactions
      .filter((t) => t.createdAt >= monthAgo)
      .reduce((s, t) => s + t.amount, 0)
    const pointsRedemptions = transactions.filter((t) => t.method === 'points').length
    return {
      total,
      recent,
      pointsRedemptions,
      average: transactions.length ? total / transactions.length : 0,
    }
  }, [transactions])

  /** Revenue bucketed by month, oldest first, for the bar chart. */
  const monthly = useMemo(() => {
    const buckets = new Map<string, number>()
    for (const t of transactions) {
      const d = new Date(t.createdAt)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      buckets.set(key, (buckets.get(key) ?? 0) + t.amount)
    }
    const rows = [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-6)
    const peak = Math.max(1, ...rows.map(([, v]) => v))
    return rows.map(([key, value]) => {
      const [year, month] = key.split('-')
      return {
        key,
        label: new Date(Number(year), Number(month) - 1).toLocaleDateString('en-US', {
          month: 'short',
        }),
        value,
        height: (value / peak) * 100,
      }
    })
  }, [transactions])

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="Earnings"
        description="Every order placed on your courses, including points redemptions."
      />

      <div className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Total earnings"
          value={formatMoney(summary.total, settings.currency)}
          sub="all time"
          accent
        />
        <Stat
          label="Last 30 days"
          value={formatMoney(summary.recent, settings.currency)}
          sub="recent revenue"
        />
        <Stat label="Orders" value={transactions.length} sub="purchases and redemptions" />
        <Stat
          label="Average order"
          value={formatMoney(summary.average, settings.currency)}
          sub={`${summary.pointsRedemptions} paid with points`}
        />
      </div>

      {monthly.length > 1 && (
        <Card className="mb-7">
          <h2 className="text-base font-bold text-ink">Revenue by month</h2>
          <div className="mt-6 flex h-44 items-end gap-3">
            {monthly.map((m, i) => (
              <div key={m.key} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-xs font-semibold text-zinc-600 tabular-nums">
                  {m.value ? formatMoney(m.value, settings.currency) : ''}
                </span>
                <motion.div
                  className="w-full rounded-t-lg bg-brand"
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(3, m.height)}%` }}
                  transition={{ duration: 0.6, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                />
                <span className="text-xs text-zinc-500">{m.label}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <h2 className="mb-4 text-lg font-bold text-ink">Transactions</h2>

      {transactions.length === 0 ? (
        <EmptyState
          icon="card"
          title="No sales yet"
          description="Orders appear here as soon as a student buys one of your courses."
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
                  <p className="truncate text-sm font-bold text-ink">{t.courseTitle}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {t.studentName} · {formatDate(t.createdAt)}
                  </p>
                </div>

                <Badge tone={t.scope === 'full' ? 'neutral' : 'outline'}>
                  {t.scope === 'full' ? 'Full course' : `${t.lectureIds.length} lectures`}
                </Badge>

                <p className="shrink-0 text-sm font-bold tabular-nums text-ink">
                  {t.method === 'points' ? (
                    <span className="text-brand">{t.points} pts</span>
                  ) : t.amount === 0 ? (
                    'Free'
                  ) : (
                    formatMoney(t.amount, settings.currency)
                  )}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
