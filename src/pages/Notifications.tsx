import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Notification } from '../lib/types'
import { markAllRead, markRead, watchNotifications } from '../services/notifications'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { cn, formatRelative } from '../lib/utils'
import { PageHeader } from '../components/layout/Shell'
import { Button, Card, EmptyState, PageLoader } from '../components/ui'

export default function Notifications() {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const userId = user?.id
  const [list, setList] = useState<Notification[] | null>(null)

  useEffect(() => (userId ? watchNotifications(userId, setList) : undefined), [userId])

  if (!list) return <PageLoader />

  return (
    <>
      <PageHeader
        title="Notifications"
        action={
          list.some((n) => !n.read) && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                markAllRead(list).catch(() => toast('Could not update notifications.', 'error'))
              }
            >
              Mark all as read
            </Button>
          )
        }
      />

      {list.length === 0 ? (
        <EmptyState icon="bell" title="You are all caught up" />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => {
                    if (!n.read) markRead(n.id)
                    navigate(n.link)
                  }}
                  className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-paper-soft"
                >
                  <span
                    className={cn(
                      'mt-1.5 size-2 shrink-0 rounded-full',
                      n.read ? 'bg-zinc-200' : 'bg-brand',
                    )}
                    role="img"
                    aria-label={n.read ? 'Read' : 'Unread'}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">{n.title}</span>
                    <span className="mt-0.5 line-clamp-2 text-sm text-zinc-600">{n.body}</span>
                  </span>
                  <span className="shrink-0 text-xs text-zinc-400">
                    {formatRelative(n.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
