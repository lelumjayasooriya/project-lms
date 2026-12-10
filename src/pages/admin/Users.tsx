import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { AccountStatus, Role, UserProfile } from '../../lib/types'
import { deleteUserProfile, listAllUsers, setUserRole, setUserStatus } from '../../services/users'
import { adjustPoints } from '../../services/points'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cn, formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Avatar,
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
  Textarea,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

const STATUS_TONE: Record<AccountStatus, 'neutral' | 'brand' | 'outline'> = {
  active: 'neutral',
  pending: 'brand',
  suspended: 'outline',
}

export default function AdminUsers() {
  const { user: admin } = useAuth()
  const { toast } = useToast()
  const [params, setParams] = useSearchParams()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState('')
  const [pointsTarget, setPointsTarget] = useState<UserProfile | null>(null)
  const [removeTarget, setRemoveTarget] = useState<UserProfile | null>(null)
  const [roleChange, setRoleChange] = useState<{ user: UserProfile; role: Role } | null>(null)

  const role = (params.get('role') ?? '') as Role | ''
  const status = (params.get('status') ?? '') as AccountStatus | ''

  useEffect(() => {
    let alive = true
    listAllUsers()
      .catch(() => [] as UserProfile[])
      .then((list) => alive && setUsers(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  function setFilter(key: 'role' | 'status', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const counts = useMemo(
    () => ({
      total: users.length,
      students: users.filter((u) => u.role === 'student').length,
      instructors: users.filter((u) => u.role === 'instructor').length,
      pending: users.filter((u) => u.status === 'pending').length,
    }),
    [users],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return users.filter((u) => {
      if (role && u.role !== role) return false
      if (status && u.status !== status) return false
      if (term && !`${u.name} ${u.email}`.toLowerCase().includes(term)) return false
      return true
    })
  }, [users, role, status, search])

  /** Applies a status change locally so the row updates without a refetch. */
  async function changeStatus(target: UserProfile, next: AccountStatus) {
    setBusyId(target.id)
    try {
      await setUserStatus(target.id, next)
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, status: next } : u)))
      toast(
        next === 'active'
          ? `${target.name} is now active`
          : next === 'suspended'
            ? `${target.name} has been suspended`
            : `${target.name} is pending again`,
        'success',
      )
    } catch {
      toast('Could not update that account.', 'error')
    } finally {
      setBusyId('')
    }
  }

  async function changeRole({ user: target, role: next }: { user: UserProfile; role: Role }) {
    setBusyId(target.id)
    try {
      await setUserRole(target.id, next)
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: next } : u)))
      toast(`${target.name} is now ${next === 'student' ? 'a' : 'an'} ${next}`, 'success')
    } catch {
      toast('Could not change that role.', 'error')
    } finally {
      setBusyId('')
      setRoleChange(null)
    }
  }

  async function removeUser(target: UserProfile) {
    setBusyId(target.id)
    try {
      await deleteUserProfile(target.id)
      setUsers((prev) => prev.filter((u) => u.id !== target.id))
      toast(`${target.name}'s profile was removed`, 'success')
    } catch {
      toast('Could not remove that profile.', 'error')
    } finally {
      setBusyId('')
      setRemoveTarget(null)
    }
  }

  if (loading) return <PageLoader label="Loading users" />

  return (
    <>
      <PageHeader
        title="Users"
        description="Approve instructors, manage access, and adjust loyalty balances."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="All users" value={counts.total} />
        <Stat label="Students" value={counts.students} />
        <Stat label="Instructors" value={counts.instructors} />
        <Stat
          label="Pending approval"
          value={counts.pending}
          sub={counts.pending ? 'needs your attention' : 'nothing waiting'}
          accent={counts.pending > 0}
        />
      </div>

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Search" htmlFor="user-search">
            <Input
              id="user-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or email"
            />
          </Field>
          <Field label="Role" htmlFor="user-role">
            <Select id="user-role" value={role} onChange={(e) => setFilter('role', e.target.value)}>
              <option value="">All roles</option>
              <option value="student">Students</option>
              <option value="instructor">Instructors</option>
              <option value="admin">Admins</option>
            </Select>
          </Field>
          <Field label="Status" htmlFor="user-status">
            <Select
              id="user-status"
              value={status}
              onChange={(e) => setFilter('status', e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
            </Select>
          </Field>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon="users"
          title="No users match those filters"
          description="Try widening the search or clearing the role and status filters."
        />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {filtered.map((u) => {
              const isSelf = u.id === admin?.id
              const busy = busyId === u.id
              return (
                <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
                  <Avatar name={u.name} src={u.avatarUrl} size={40} />

                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-bold text-ink">
                      {u.name}
                      {isSelf && <span className="text-xs font-medium text-zinc-400">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-zinc-500">{u.email}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isSelf ? (
                      <Badge tone="outline" className="capitalize">
                        {u.role}
                      </Badge>
                    ) : (
                      <Select
                        value={u.role}
                        onChange={(e) => setRoleChange({ user: u, role: e.target.value as Role })}
                        aria-label={`Role of ${u.name}`}
                        className="w-32"
                      >
                        <option value="student">Student</option>
                        <option value="instructor">Instructor</option>
                        <option value="admin">Admin</option>
                      </Select>
                    )}
                    <Badge tone={STATUS_TONE[u.status]} className="capitalize">
                      {u.status}
                    </Badge>
                  </div>

                  <div className="hidden w-32 shrink-0 text-right text-xs text-zinc-500 lg:block">
                    {u.role === 'student' && (
                      <p className="font-bold tabular-nums text-brand">{u.points} pts</p>
                    )}
                    <p>Joined {formatDate(u.createdAt)}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {u.status === 'pending' && (
                      <Button size="sm" loading={busy} onClick={() => changeStatus(u, 'active')}>
                        <Icon name="check" size={14} />
                        Approve
                      </Button>
                    )}

                    {u.role === 'student' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setPointsTarget(u)}
                        aria-label={`Adjust points for ${u.name}`}
                      >
                        <Icon name="gift" size={14} />
                        Points
                      </Button>
                    )}

                    {!isSelf && (
                      <>
                        <Button
                          size="sm"
                          variant={u.status === 'suspended' ? 'secondary' : 'danger'}
                          loading={busy}
                          onClick={() =>
                            changeStatus(u, u.status === 'suspended' ? 'active' : 'suspended')
                          }
                        >
                          <Icon name={u.status === 'suspended' ? 'check' : 'lock'} size={14} />
                          {u.status === 'suspended' ? 'Restore' : 'Suspend'}
                        </Button>

                        <button
                          onClick={() => setRemoveTarget(u)}
                          aria-label={`Remove ${u.name}`}
                          className="rounded-full p-2 text-zinc-400 transition-colors hover:bg-brand-tint hover:text-brand"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <PointsModal
        target={pointsTarget}
        onClose={() => setPointsTarget(null)}
        onApplied={(id, balance) =>
          setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, points: balance } : u)))
        }
      />

      <Modal open={roleChange !== null} onClose={() => setRoleChange(null)} title="Change this role?">
        <p className="text-sm text-zinc-600">
          <span className="font-semibold text-ink">{roleChange?.user.name}</span> will become{' '}
          {roleChange?.role === 'admin'
            ? 'an admin, with full control over every account, order and setting.'
            : roleChange?.role === 'instructor'
              ? 'an instructor, and lose access to the student area.'
              : 'a student, and lose access to the courses they teach.'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRoleChange(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busyId === roleChange?.user.id}
            onClick={() => roleChange && changeRole(roleChange)}
          >
            Change role
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove this profile?"
      >
        <p className="text-sm text-zinc-600">
          <span className="font-semibold text-ink">{removeTarget?.name}</span> will lose access to
          the platform and disappear from every directory. Their courses, enrollments, and
          transactions are kept for your records.
        </p>
        <p className="mt-3 rounded-xl bg-paper-sunk px-4 py-3 text-xs text-zinc-600">
          Their sign-in credentials can only be removed by a platform operator; until then the
          account simply cannot load a profile.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busyId === removeTarget?.id}
            onClick={() => removeTarget && removeUser(removeTarget)}
          >
            Remove profile
          </Button>
        </div>
      </Modal>
    </>
  )
}

/** Credits or debits a student's balance and writes the matching ledger row. */
function PointsModal({
  target,
  onClose,
  onApplied,
}: {
  target: UserProfile | null
  onClose: () => void
  onApplied: (id: string, balance: number) => void
}) {
  const { toast } = useToast()
  const [delta, setDelta] = useState('10')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (target) {
      setDelta('10')
      setNote('')
    }
  }, [target])

  const amount = Number(delta)
  const valid = Number.isFinite(amount) && amount !== 0
  const projected = target ? Math.max(0, target.points + (valid ? amount : 0)) : 0

  async function apply() {
    if (!target || !valid) return
    setSaving(true)
    try {
      const balance = await adjustPoints({
        studentId: target.id,
        studentName: target.name,
        delta: amount,
        currentBalance: target.points,
        reason: 'admin-adjustment',
        note: note.trim() || (amount > 0 ? 'Granted by admin' : 'Deducted by admin'),
      })
      onApplied(target.id, balance)
      toast(`${target.name} now has ${balance} points`, 'success')
      onClose()
    } catch {
      toast('Could not adjust that balance.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={Boolean(target)} onClose={onClose} title={`Adjust points — ${target?.name ?? ''}`}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-paper-sunk px-4 py-3">
          <span className="text-sm text-zinc-600">Current balance</span>
          <span className="text-lg font-bold tabular-nums text-ink">{target?.points ?? 0}</span>
        </div>

        <Field
          label="Adjustment"
          htmlFor="points-delta"
          hint="Use a negative number to deduct points."
          required
        >
          <Input
            id="points-delta"
            type="number"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
          />
        </Field>

        <div className="flex flex-wrap gap-2">
          {[-50, -10, 10, 50, 100].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setDelta(String(n))}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                Number(delta) === n
                  ? 'bg-ink text-white'
                  : 'bg-paper-sunk text-ink-muted hover:bg-zinc-200',
              )}
            >
              {n > 0 ? `+${n}` : n}
            </button>
          ))}
        </div>

        <Field label="Note" htmlFor="points-note" hint="Shown to the student in their history.">
          <Textarea
            id="points-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Compensation for the checkout issue"
          />
        </Field>

        <div className="flex items-center justify-between rounded-xl bg-brand-tint px-4 py-3">
          <span className="text-sm font-semibold text-brand">New balance</span>
          <span className="text-lg font-bold tabular-nums text-brand">{projected}</span>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} disabled={!valid} onClick={apply}>
            Apply adjustment
          </Button>
        </div>
      </div>
    </Modal>
  )
}
