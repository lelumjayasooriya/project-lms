import type { ReactNode } from 'react'
import type { LiveSession } from '../../lib/types'
import { Card } from '../ui'

/** One live class, with whatever the viewer can do about it in `children`. */
export function SessionRow({ session, children }: { session: LiveSession; children: ReactNode }) {
  const start = new Date(session.startsAt)

  return (
    <Card className="flex flex-wrap items-center gap-4">
      <div className="w-14 shrink-0 rounded-xl bg-brand-tint py-2 text-center text-brand" aria-hidden>
        <p className="text-xs font-bold uppercase">
          {start.toLocaleDateString('en-US', { month: 'short' })}
        </p>
        <p className="text-xl font-extrabold tabular-nums">{start.getDate()}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{session.title}</p>
        <p className="mt-0.5 text-xs text-zinc-500">
          {start.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' })} ·{' '}
          {session.durationMinutes} min
        </p>
        <p className="mt-0.5 text-xs text-zinc-500">
          {session.courseTitle} · {session.instructorName}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </Card>
  )
}
