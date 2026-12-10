import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { OrderStatus, Transaction } from '../../lib/types'
import {
  approveOrder,
  listAllTransactions,
  PurchaseError,
  refundOrder,
  rejectOrder,
} from '../../services/enrollments'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cn, downloadCsv, formatCompact, formatDate, formatMoney, isPaid } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  Stat,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

type Range = '' | '7' | '30' | '90'

const STATUS: Record<OrderStatus, { label: string; tone: 'brand' | 'neutral' | 'outline' }> = {
  pending: { label: 'Waiting', tone: 'brand' },
  paid: { label: 'Paid', tone: 'neutral' },
  rejected: { label: 'Declined', tone: 'outline' },
  refunded: { label: 'Refunded', tone: 'outline' },
}

/** Orders placed before statuses existed were all paid. */
const statusOf = (t: Transaction): OrderStatus => t.status ?? 'paid'

export default function AdminTransactions() {
  const { user, settings } = useAuth()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const { toast } = useToast()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [method, setMethod] = useState<'' | 'money' | 'points'>('')
  const [range, setRange] = useState<Range>('')
  const [busyId, setBusyId] = useState('')
  const [refunding, setRefunding] = useState<Transaction | null>(null)

  useEffect(() => {
    let alive = true
    listAllTransactions()
      .catch(() => [] as Transaction[])
      .then((list) => alive && setTransactions(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const cutoff = range ? Date.now() - Number(range) * 86_400_000 : 0
    return transactions.filter((t) => {
      if (status && statusOf(t) !== status) return false
      if (method && t.method !== method) return false
      if (cutoff && t.createdAt < cutoff) return false
      if (
        term &&
        !`${t.studentName} ${t.courseTitle} ${t.instructorName}`.toLowerCase().includes(term)
      ) {
        return false
      }
      return true
    })
  }, [transactions, search, status, method, range])

  const totals = useMemo(() => {
    const paid = filtered.filter(isPaid)
    const revenue = paid.reduce((s, t) => s + t.amount, 0)
    const points = paid.reduce((s, t) => s + t.points, 0)
    const moneyOrders = paid.filter((t) => t.method === 'money').length
    return {
      revenue,
      points,
      moneyOrders,
      pointOrders: paid.length - moneyOrders,
      average: moneyOrders ? revenue / moneyOrders : 0,
    }
  }, [filtered])

  async function run(order: Transaction, next: OrderStatus, action: () => Promise<void>) {
    setBusyId(order.id)
    try {
      await action()
      setTransactions((prev) => prev.map((t) => (t.id === order.id ? { ...t, status: next } : t)))
      toast(`Order ${STATUS[next].label.toLowerCase()}.`, 'success')
    } catch (err) {
      toast(err instanceof PurchaseError ? err.message : 'Could not update that order.', 'error')
    } finally {
      setBusyId('')
      setRefunding(null)
    }
  }

  function handleExport() {
    if (filtered.length === 0) {
      toast('Nothing to export with these filters.', 'info')
      return
    }
    downloadCsv('transactions', [
      [
        'Date',
        'Student',
        'Course',
        'Instructor',
        'Status',
        'Method',
        `Amount (${settings.currency})`,
        'Points',
        'Scope',
        'Lectures',
        'Coupon',
        'Reference',
      ],
      ...filtered.map((t) => [
        new Date(t.createdAt).toISOString(),
        t.studentName,
        t.courseTitle,
        t.instructorName,
        statusOf(t),
        t.method,
        t.amount,
        t.points,
        t.scope,
        t.scope === 'partial' ? t.lectureIds.length : 'all',
        t.couponCode ?? '',
        t.reference ?? '',
      ]),
    ])
    toast(`Exported ${filtered.length} transactions`, 'success')
  }

  if (loading) return <PageLoader label="Loading transactions" />

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every order and points redemption. Approve the ones waiting once you are paid."
        action={
          <Button size="sm" variant="secondary" onClick={handleExport}>
            <Icon name="file" size={15} />
            Export CSV
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Revenue"
          value={formatMoney(totals.revenue, settings.currency)}
          sub={`${totals.moneyOrders} paid orders`}
          accent
        />
        <Stat
          label="Average order"
          value={formatMoney(totals.average, settings.currency)}
          sub="money purchases only"
        />
        <Stat
          label="Points redeemed"
          value={formatCompact(totals.points)}
          sub={`${totals.pointOrders} redemptions`}
        />
        <Stat
          label="Transactions"
          value={filtered.length}
          sub={
            filtered.length === transactions.length
              ? 'all time'
              : `of ${transactions.length} total`
          }
        />
      </div>

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <Field label="Search" htmlFor="tx-search">
            <Input
              id="tx-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Student, course, or instructor"
            />
          </Field>
          <Field label="Status" htmlFor="tx-status">
            <Select
              id="tx-status"
              value={status}
              onChange={(e) =>
                setParams(e.target.value ? { status: e.target.value } : {}, { replace: true })
              }
            >
              <option value="">All statuses</option>
              {Object.entries(STATUS).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Method" htmlFor="tx-method">
            <Select
              id="tx-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as typeof method)}
            >
              <option value="">All methods</option>
              <option value="money">Money</option>
              <option value="points">Points</option>
            </Select>
          </Field>
          <Field label="Period" htmlFor="tx-range">
            <Select id="tx-range" value={range} onChange={(e) => setRange(e.target.value as Range)}>
              <option value="">All time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </Select>
          </Field>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon="card"
          title="No transactions match those filters"
          description="Try widening the period or clearing the search."
        />
      ) : (
        <Card className="p-0 sm:p-0">
          {/* Table on wide screens, stacked rows on narrow ones. */}
          <div className="scrollbar-thin relative overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-paper-soft">
                <tr className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Instructor</th>
                  <th className="px-5 py-3">Scope</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Value</th>
                  <th className="px-5 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((t) => (
                  <tr key={t.id} className="transition-colors hover:bg-paper-soft">
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-500">
                      {formatDate(t.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-ink">{t.studentName}</td>
                    <td className="max-w-[16rem] px-5 py-3.5">
                      <Link
                        to={`/courses/${t.courseId}`}
                        className="block truncate text-ink-muted hover:text-brand"
                      >
                        {t.courseTitle}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/instructors/${t.instructorId}`}
                        className="text-ink-muted hover:text-brand"
                      >
                        {t.instructorName}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone="outline">
                        {t.scope === 'full' ? 'Full course' : `${t.lectureIds.length} lectures`}
                      </Badge>
                    </td>
                    <td className="max-w-[12rem] px-5 py-3.5">
                      <Badge tone={STATUS[statusOf(t)].tone}>{STATUS[statusOf(t)].label}</Badge>
                      {t.couponCode && (
                        <p className="mt-1 text-xs text-zinc-500">Coupon {t.couponCode}</p>
                      )}
                      {t.reference && (
                        <p className="mt-1 truncate text-xs text-zinc-500" title={t.reference}>
                          Ref {t.reference}
                        </p>
                      )}
                      {t.receiptUrl && (
                        <a
                          href={t.receiptUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="mt-1 block text-xs font-semibold text-brand hover:underline"
                        >
                          View receipt
                        </a>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <span
                        className={cn(
                          'font-bold tabular-nums',
                          t.method === 'points' ? 'text-brand' : 'text-ink',
                        )}
                      >
                        {t.method === 'points'
                          ? `${t.points} pts`
                          : formatMoney(t.amount, settings.currency)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        {statusOf(t) === 'pending' && user && (
                          <>
                            <Button
                              size="sm"
                              loading={busyId === t.id}
                              onClick={() =>
                                run(t, 'paid', () => approveOrder(t, settings, user.id))
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busyId === t.id}
                              onClick={() => run(t, 'rejected', () => rejectOrder(t, user.id))}
                            >
                              Decline
                            </Button>
                          </>
                        )}
                        {statusOf(t) === 'paid' && (
                          <Button size="sm" variant="ghost" onClick={() => setRefunding(t)}>
                            Refund
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={refunding !== null} onClose={() => setRefunding(null)} title="Refund this order?">
        <p className="text-sm text-zinc-600">
          <strong className="text-ink">{refunding?.studentName}</strong> will lose what this order
          opened in {refunding?.courseTitle}.{' '}
          {refunding?.points
            ? `Their ${refunding.points} points will be returned.`
            : 'Any money has to be returned by you, outside the site.'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRefunding(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busyId !== '' && busyId === refunding?.id}
            onClick={() =>
              refunding &&
              user &&
              run(refunding, 'refunded', () => refundOrder(refunding, user.id))
            }
          >
            Refund
          </Button>
        </div>
      </Modal>
    </>
  )
}
