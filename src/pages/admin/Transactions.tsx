import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Transaction } from '../../lib/types'
import { listAllTransactions } from '../../services/enrollments'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cn, formatCompact, formatDate, formatMoney } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageLoader,
  Select,
  Stat,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

type Range = '' | '7' | '30' | '90'

/** Escapes a value for CSV: quotes wrap it and inner quotes are doubled. */
function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadCsv(rows: Transaction[], currency: string) {
  const header = [
    'Date',
    'Student',
    'Course',
    'Instructor',
    'Method',
    `Amount (${currency})`,
    'Points',
    'Scope',
    'Lectures',
  ]

  const body = rows.map((t) => [
    new Date(t.createdAt).toISOString(),
    t.studentName,
    t.courseTitle,
    t.instructorName,
    t.method,
    t.amount,
    t.points,
    t.scope,
    t.scope === 'partial' ? t.lectureIds.length : 'all',
  ])

  const csv = [header, ...body].map((row) => row.map(csvCell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `lumen-transactions-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export default function AdminTransactions() {
  const { settings } = useAuth()
  const { toast } = useToast()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [method, setMethod] = useState<'' | 'money' | 'points'>('')
  const [range, setRange] = useState<Range>('')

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
  }, [transactions, search, method, range])

  const totals = useMemo(() => {
    const revenue = filtered.reduce((s, t) => s + t.amount, 0)
    const points = filtered.reduce((s, t) => s + t.points, 0)
    const moneyOrders = filtered.filter((t) => t.method === 'money').length
    return {
      revenue,
      points,
      moneyOrders,
      pointOrders: filtered.length - moneyOrders,
      average: moneyOrders ? revenue / moneyOrders : 0,
    }
  }, [filtered])

  function handleExport() {
    if (filtered.length === 0) {
      toast('Nothing to export with these filters.', 'info')
      return
    }
    downloadCsv(filtered, settings.currency)
    toast(`Exported ${filtered.length} transactions`, 'success')
  }

  if (loading) return <PageLoader label="Loading transactions" />

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every purchase and points redemption on the platform."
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
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Search" htmlFor="tx-search">
            <Input
              id="tx-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Student, course, or instructor"
            />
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
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-paper-soft">
                <tr className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Instructor</th>
                  <th className="px-5 py-3">Scope</th>
                  <th className="px-5 py-3 text-right">Value</th>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  )
}
