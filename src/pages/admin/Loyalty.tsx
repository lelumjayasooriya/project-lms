import { useEffect, useMemo, useState } from 'react'
import type { PointsEntry, UserProfile } from '../../lib/types'
import { adjustPoints, listAllPoints } from '../../services/points'
import { listAllUsers } from '../../services/users'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cn, expiredPoints, formatCompact, formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  Stat,
  Textarea,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

const REASON_LABELS: Record<PointsEntry['reason'], string> = {
  'course-completion': 'Course completed',
  redemption: 'Redeemed',
  'admin-adjustment': 'Admin adjustment',
  'signup-bonus': 'Welcome bonus',
  expiry: 'Expired',
  refund: 'Refunded',
}

export default function AdminLoyalty() {
  const { settings } = useAuth()
  const { toast } = useToast()
  const [entries, setEntries] = useState<PointsEntry[]>([])
  const [students, setStudents] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [reason, setReason] = useState<'' | PointsEntry['reason']>('')
  const [search, setSearch] = useState('')
  const [grantOpen, setGrantOpen] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([
      listAllPoints().catch(() => [] as PointsEntry[]),
      listAllUsers().catch(() => [] as UserProfile[]),
    ])
      .then(([ledger, users]) => {
        if (!alive) return
        setEntries(ledger)
        setStudents(users.filter((u) => u.role === 'student'))
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const totals = useMemo(() => {
    const issued = entries.filter((e) => e.delta > 0).reduce((s, e) => s + e.delta, 0)
    const redeemed = entries.filter((e) => e.delta < 0).reduce((s, e) => s + Math.abs(e.delta), 0)
    const outstanding = students.reduce((s, u) => s + u.points, 0)
    const expiring = students.reduce(
      (sum, u) =>
        sum +
        Math.min(
          u.points,
          expiredPoints(
            entries.filter((e) => e.studentId === u.id),
            settings.pointsExpiryDays,
          ),
        ),
      0,
    )
    return { issued, redeemed, outstanding, expiring }
  }, [entries, students, settings.pointsExpiryDays])

  const byReason = useMemo(() => {
    const map = new Map<PointsEntry['reason'], number>()
    for (const e of entries) {
      if (e.delta > 0) map.set(e.reason, (map.get(e.reason) ?? 0) + e.delta)
    }
    const peak = Math.max(1, ...map.values())
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, value]) => ({ key, value, percent: Math.round((value / peak) * 100) }))
  }, [entries])

  const topHolders = useMemo(
    () => [...students].sort((a, b) => b.points - a.points).slice(0, 6),
    [students],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return entries.filter((e) => {
      if (reason && e.reason !== reason) return false
      if (term && !`${e.studentName} ${e.note}`.toLowerCase().includes(term)) return false
      return true
    })
  }, [entries, reason, search])

  function applyGrant(studentId: string, balance: number, entry: PointsEntry) {
    setStudents((prev) => prev.map((u) => (u.id === studentId ? { ...u, points: balance } : u)))
    setEntries((prev) => [entry, ...prev])
  }

  if (loading) return <PageLoader label="Loading the loyalty ledger" />

  return (
    <>
      <PageHeader
        title="Loyalty points"
        description="Every point issued, redeemed, and still outstanding."
        action={
          <Button size="sm" onClick={() => setGrantOpen(true)}>
            <Icon name="gift" size={15} />
            Grant points
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Outstanding"
          value={formatCompact(totals.outstanding)}
          sub="held by students right now"
          accent
        />
        <Stat label="Issued" value={formatCompact(totals.issued)} sub="all time" />
        <Stat label="Redeemed" value={formatCompact(totals.redeemed)} sub="spent on courses" />
        <Stat
          label={settings.pointsExpiryDays ? 'Past expiry' : 'Expiry'}
          value={settings.pointsExpiryDays ? formatCompact(totals.expiring) : 'Off'}
          sub={
            settings.pointsExpiryDays
              ? `earned over ${settings.pointsExpiryDays} days ago`
              : 'points never expire'
          }
        />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold text-ink">Where points come from</h2>
          {byReason.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">No points issued yet.</p>
          ) : (
            <div className="space-y-3">
              {byReason.map(({ key, value, percent }) => (
                <div key={key} className="flex items-center gap-3">
                  <span className="w-36 shrink-0 truncate text-xs font-semibold text-ink-muted">
                    {REASON_LABELS[key]}
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper-sunk">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-xs font-bold tabular-nums text-ink">
                    {formatCompact(value)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 grid gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Per completion
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                {settings.pointsPerCompletion}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Signup bonus
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                {settings.signupBonusPoints}
              </p>
            </div>
            <div className="flex items-end">
              <ButtonLink to="/admin/settings" variant="ghost" size="sm">
                Change the rules
              </ButtonLink>
            </div>
          </div>
        </Card>

        <Card className="p-0 sm:p-0">
          <h2 className="border-b border-zinc-200 px-5 py-4 text-lg font-bold text-ink">
            Largest balances
          </h2>
          <ul className="divide-y divide-zinc-200">
            {topHolders.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={u.name} src={u.avatarUrl} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{u.name}</p>
                  <p className="truncate text-xs text-zinc-500">{u.email}</p>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-brand">
                  {u.points}
                </span>
              </li>
            ))}
            {topHolders.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-zinc-500">No students yet.</li>
            )}
          </ul>
        </Card>
      </div>

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <Field label="Search" htmlFor="points-search">
            <Input
              id="points-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Student name or note"
            />
          </Field>
          <Field label="Reason" htmlFor="points-reason">
            <Select
              id="points-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as typeof reason)}
            >
              <option value="">All reasons</option>
              {Object.entries(REASON_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <h2 className="mb-4 text-lg font-bold text-ink">Ledger</h2>

      {filtered.length === 0 ? (
        <EmptyState
          icon="gift"
          title="No ledger entries match"
          description="Try a different search term or reason."
        />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {filtered.map((e) => (
              <li key={e.id} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full',
                    e.delta > 0 ? 'bg-brand-tint text-brand' : 'bg-paper-sunk text-zinc-500',
                  )}
                >
                  <Icon name={e.delta > 0 ? 'gift' : 'dollar'} size={16} />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{e.studentName}</p>
                  <p className="truncate text-xs text-zinc-500">{e.note}</p>
                </div>

                <Badge tone="outline" className="hidden shrink-0 sm:inline-flex">
                  {REASON_LABELS[e.reason]}
                </Badge>

                <span className="hidden w-24 shrink-0 text-right text-xs text-zinc-400 lg:block">
                  {formatDate(e.createdAt)}
                </span>

                <div className="w-20 shrink-0 text-right">
                  <p
                    className={cn(
                      'text-sm font-bold tabular-nums',
                      e.delta > 0 ? 'text-brand' : 'text-ink',
                    )}
                  >
                    {e.delta > 0 ? '+' : ''}
                    {e.delta}
                  </p>
                  <p className="text-xs tabular-nums text-zinc-400">bal {e.balanceAfter}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <GrantModal
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        students={students}
        onGranted={applyGrant}
        notify={toast}
      />
    </>
  )
}

/** Bulk-friendly grant: pick a student, an amount, and a note for their history. */
function GrantModal({
  open,
  onClose,
  students,
  onGranted,
  notify,
}: {
  open: boolean
  onClose: () => void
  students: UserProfile[]
  onGranted: (studentId: string, balance: number, entry: PointsEntry) => void
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void
}) {
  const [studentId, setStudentId] = useState('')
  const [delta, setDelta] = useState('25')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setStudentId('')
      setDelta('25')
      setNote('')
    }
  }, [open])

  const student = students.find((u) => u.id === studentId) ?? null
  const amount = Number(delta)
  const valid = Boolean(student) && Number.isFinite(amount) && amount !== 0

  async function submit() {
    if (!student || !valid) return
    setSaving(true)
    try {
      const balance = await adjustPoints({
        studentId: student.id,
        studentName: student.name,
        delta: amount,
        currentBalance: student.points,
        reason: 'admin-adjustment',
        note: note.trim() || (amount > 0 ? 'Granted by admin' : 'Deducted by admin'),
      })

      onGranted(student.id, balance, {
        id: `local_${Date.now()}`,
        studentId: student.id,
        studentName: student.name,
        delta: amount,
        balanceAfter: balance,
        reason: 'admin-adjustment',
        note: note.trim() || (amount > 0 ? 'Granted by admin' : 'Deducted by admin'),
        createdAt: Date.now(),
      })

      notify(`${student.name} now has ${balance} points`, 'success')
      onClose()
    } catch {
      notify('Could not adjust that balance.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Grant or deduct points">
      <div className="space-y-4">
        <Field label="Student" htmlFor="grant-student" required>
          <Select
            id="grant-student"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
          >
            <option value="">Select a student…</option>
            {students.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} — {u.points} pts
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Amount"
          htmlFor="grant-delta"
          hint="Negative numbers deduct from the balance."
          required
        >
          <Input
            id="grant-delta"
            type="number"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
          />
        </Field>

        <Field label="Note" htmlFor="grant-note" hint="Appears in the student's points history.">
          <Textarea
            id="grant-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Loyalty campaign — spring cohort"
          />
        </Field>

        {student && (
          <div className="flex items-center justify-between rounded-xl bg-brand-tint px-4 py-3">
            <span className="text-sm font-semibold text-brand">New balance</span>
            <span className="text-lg font-bold tabular-nums text-brand">
              {Math.max(0, student.points + (Number.isFinite(amount) ? amount : 0))}
            </span>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} disabled={!valid} onClick={submit}>
            Apply
          </Button>
        </div>
      </div>
    </Modal>
  )
}
