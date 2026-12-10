import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import type { Payout, Transaction } from '../../lib/types'
import { listTransactionsForInstructor } from '../../services/enrollments'
import { listPayouts, requestPayout } from '../../services/commerce'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatDate, formatMoney, payoutBalance } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageLoader,
  Stat,
  Textarea,
} from '../../components/ui'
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
          label="Total sales"
          value={formatMoney(summary.total, settings.currency)}
          sub="all time, before fees"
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

      <Payouts transactions={transactions} />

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

function Payouts({ transactions }: { transactions: Transaction[] }) {
  const { user, settings } = useAuth()
  const { toast } = useToast()
  const userId = user?.id
  const [payouts, setPayouts] = useState<Payout[] | null>(null)
  const [amount, setAmount] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!userId) return
    let alive = true
    listPayouts(userId)
      .then((list) => alive && setPayouts(list))
      .catch(() => alive && toast('Could not load your payouts.', 'error'))
    return () => {
      alive = false
    }
  }, [userId, toast])

  // Without the payouts the balance would be overstated, so show nothing.
  if (!user || !payouts) return null
  const instructor = user
  const { net, available } = payoutBalance(transactions, payouts, settings.platformFeePercent)
  const money = (n: number) => formatMoney(n, settings.currency)

  async function request(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const saved = await requestPayout(instructor, Number(amount), details.trim())
      setPayouts((prev) => [saved, ...(prev ?? [])])
      setAmount('')
      toast('Payout requested.', 'success')
    } catch {
      toast('Could not request that payout.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-7">
      <h2 className="text-base font-bold text-ink">Payouts</h2>
      <p className="mt-1 text-sm text-zinc-600">
        You have earned {money(net)}
        {settings.platformFeePercent > 0 && ' after platform fees'}.{' '}
        <strong className="text-ink">{money(available)}</strong> is ready to withdraw.
      </p>

      {available > 0 && (
        <form onSubmit={request} className="mt-5 grid gap-4 sm:grid-cols-[10rem_1fr]">
          <Field label="Amount" htmlFor="payout-amount" required>
            <Input
              id="payout-amount"
              type="number"
              min={0.01}
              max={available}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </Field>
          <Field label="Where should we send it?" htmlFor="payout-details" required>
            <Textarea
              id="payout-details"
              rows={2}
              className="min-h-0"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Bank account, PayPal address…"
              required
            />
          </Field>
          <Button type="submit" loading={busy} className="sm:w-fit">
            Request payout
          </Button>
        </form>
      )}

      {payouts.length > 0 && (
        <ul className="mt-5 divide-y divide-zinc-200 border-t border-zinc-200">
          {payouts.map((p) => (
            <li key={p.id} className="flex items-center gap-4 py-3 text-sm">
              <span className="font-bold tabular-nums text-ink">{money(p.amount)}</span>
              <span className="flex-1 text-xs text-zinc-500">{formatDate(p.createdAt)}</span>
              <Badge tone={p.status === 'paid' ? 'neutral' : 'outline'}>
                {p.status === 'paid'
                  ? 'Paid'
                  : p.status === 'rejected'
                    ? 'Declined'
                    : 'Requested'}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
