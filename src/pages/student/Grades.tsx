import { Link } from 'react-router'
import type { QuizAttempt } from '../../lib/types'
import { listAttempts, listSubmissions } from '../../services/learning'
import { useRows } from '../../lib/useRows'
import { formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { Badge, Card, EmptyState, PageLoader, Stat } from '../../components/ui'

const loadAttempts = (studentId: string) => listAttempts({ studentId })
const loadSubmissions = (studentId: string) => listSubmissions({ studentId })

export default function Grades() {
  const [attempts] = useRows(loadAttempts)
  const [submissions] = useRows(loadSubmissions)

  if (!attempts || !submissions) return <PageLoader />

  /** The best attempt at each quiz. */
  const quizzes = new Map<string, QuizAttempt>()
  for (const a of attempts) {
    const best = quizzes.get(a.lectureId)
    if (!best || a.score > best.score) quizzes.set(a.lectureId, a)
  }

  const rows = [
    ...[...quizzes.values()].map((q) => ({
      id: q.id,
      work: q,
      type: 'Quiz',
      at: q.createdAt,
      score: q.score as number | undefined,
      status: q.passed ? 'Passed' : 'Not passed',
      feedback: '',
    })),
    ...submissions.map((s) => ({
      id: s.id,
      work: s,
      type: 'Assignment',
      at: s.updatedAt,
      score: s.status === 'graded' ? s.grade : undefined,
      status:
        s.status === 'graded' ? 'Graded' : s.status === 'returned' ? 'Needs changes' : 'Handed in',
      feedback: s.feedback ?? '',
    })),
  ].sort((a, b) => b.at - a.at)

  const scores = rows.map((r) => r.score).filter((s): s is number => s !== undefined)
  const average = scores.length
    ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length)
    : null

  return (
    <>
      <PageHeader title="Grades" description="Your quiz scores and graded assignments." />

      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <Stat label="Average" value={average === null ? '—' : `${average}%`} accent />
        <Stat label="Quizzes taken" value={quizzes.size} sub="best score counts" />
        <Stat label="Assignments" value={submissions.length} sub="handed in" />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="clipboard"
          title="No grades yet"
          description="Quizzes and assignments from your courses show up here."
        />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/learn/${r.work.courseId}/player?lecture=${r.work.lectureId}`}
                    className="block truncate text-sm font-bold text-ink hover:text-brand"
                  >
                    {r.work.lectureTitle}
                  </Link>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {r.type} · {r.work.courseTitle} · {formatDate(r.at)}
                  </p>
                  {r.feedback && <p className="mt-1.5 text-sm text-zinc-600">{r.feedback}</p>}
                </div>
                <Badge tone="outline">{r.status}</Badge>
                <span className="w-14 shrink-0 text-right text-sm font-bold tabular-nums text-ink">
                  {r.score === undefined ? '—' : `${r.score}%`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
