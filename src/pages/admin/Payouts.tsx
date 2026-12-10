import { useState } from 'react'
import type { Payout } from '../../lib/types'
import { listPayouts, settlePayout } from '../../services/commerce'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useRows } from '../../lib/useRows'
import { formatDate, formatMoney } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { Badge, Button, Card, EmptyState, PageLoader, Tabs } from '../../components/ui'

const load = () => listPayouts()

export default function AdminPayouts() {
  const { user, settings } = useAuth()
  const { toast } = useToast()
  const [payouts, setPayouts] = useRows(load)
  const [tab, setTab] = useState('requested')
  const [busyId, setBusyId] = useState('')

  if (!payouts) return <PageLoader />

  const waiting = payouts.filter((p) => p.status === 'requested')
  const shown = tab === 'requested' ? waiting : payouts

  async function settle(payout: Payout, status: 'paid' | 'rejected') {
    if (!user) return
    setBusyId(payout.id)
    try {
      await settlePayout(payout, status, user.id)
      setPayouts((prev) => prev?.map((p) => (p.id === payout.id ? { ...p, status } : p)) ?? null)
      toast(status === 'paid' ? 'Marked as paid.' : 'Payout declined.', 'success')
    } catch {
      toast('Could not update that payout.', 'error')
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <PageHeader
        title="Payouts"
        description="Send the money yourself, then mark the request as paid."
      />
      <Tabs
        tabs={[
          { id: 'requested', label: 'Waiting', count: waiting.length },
          { id: 'all', label: 'All', count: payouts.length },
        ]}
        active={tab}
        onChange={setTab}
      />
      <div className="pt-6">
        {shown.length === 0 ? (
          <EmptyState icon="card" title="No payouts waiting" />
        ) : (
          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-zinc-200">
              {shown.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">
                      {p.instructorName} · {formatMoney(p.amount, settings.currency)}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-zinc-600">{p.details}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{formatDate(p.createdAt)}</p>
                  </div>
                  {p.status === 'requested' ? (
                    <>
                      <Button
                        size="sm"
                        loading={busyId === p.id}
                        onClick={() => settle(p, 'paid')}
                      >
                        Mark as paid
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === p.id}
                        onClick={() => settle(p, 'rejected')}
                      >
                        Decline
                      </Button>
                    </>
                  ) : (
                    <Badge tone={p.status === 'paid' ? 'neutral' : 'outline'}>
                      {p.status === 'paid' ? 'Paid' : 'Declined'}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  )
}
