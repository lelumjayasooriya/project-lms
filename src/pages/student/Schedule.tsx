import type { LiveSession } from '../../lib/types'
import { listLiveSessions } from '../../services/community'
import { listEnrollmentsForStudent } from '../../services/enrollments'
import { useRows } from '../../lib/useRows'
import { downloadFile, icsEvent } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { SessionRow } from '../../components/course/SessionRow'
import { Button, EmptyState, PageLoader } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

async function loadUpcoming(studentId: string): Promise<LiveSession[]> {
  const enrollments = await listEnrollmentsForStudent(studentId)
  const lists = await Promise.all(
    enrollments.map((e) => listLiveSessions({ courseId: e.courseId })),
  )
  return lists
    .flat()
    .filter((s) => s.startsAt + s.durationMinutes * 60_000 > Date.now())
    .sort((a, b) => a.startsAt - b.startsAt)
}

export default function Schedule() {
  const [sessions] = useRows(loadUpcoming)
  if (!sessions) return <PageLoader />

  return (
    <>
      <PageHeader title="Live classes" description="Upcoming sessions in your courses." />
      {sessions.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No live classes coming up"
          description="When an instructor schedules one, you will get a notification."
        />
      ) : (
        <div className="space-y-4">
          {sessions.map((s) => (
            <SessionRow key={s.id} session={s}>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => downloadFile('live-class.ics', 'text/calendar', icsEvent(s))}
              >
                <Icon name="calendar" size={14} />
                Add to calendar
              </Button>
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
              >
                Join
              </a>
            </SessionRow>
          ))}
        </div>
      )}
    </>
  )
}
