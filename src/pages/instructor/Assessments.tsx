import { useState, type FormEvent } from 'react'
import type { Submission } from '../../lib/types'
import { gradeSubmission, listAttempts, listSubmissions } from '../../services/learning'
import { useToast } from '../../context/ToastContext'
import { useRows } from '../../lib/useRows'
import { downloadCsv, formatDate, formatRelative } from '../../lib/utils'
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
  Tabs,
  Textarea,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

const loadSubmissions = (instructorId: string) => listSubmissions({ instructorId })
const loadAttempts = (instructorId: string) => listAttempts({ instructorId })

export default function Assessments() {
  const { toast } = useToast()
  const [submissions, setSubmissions] = useRows(loadSubmissions)
  const [attempts] = useRows(loadAttempts)
  const [tab, setTab] = useState('todo')
  const [grading, setGrading] = useState<Submission | null>(null)

  if (!submissions || !attempts) return <PageLoader />

  const todo = submissions.filter((s) => s.status === 'submitted')
  const done = submissions.filter((s) => s.status !== 'submitted')
  const shown = tab === 'todo' ? todo : done

  function exportScores() {
    downloadCsv('quiz-results', [
      ['Date', 'Student', 'Course', 'Quiz', 'Score', 'Passed'],
      ...(attempts ?? []).map((a) => [
        new Date(a.createdAt).toISOString(),
        a.studentName,
        a.courseTitle,
        a.lectureTitle,
        a.score,
        a.passed ? 'yes' : 'no',
      ]),
    ])
    toast(`Exported ${attempts?.length} results.`, 'success')
  }

  return (
    <>
      <PageHeader
        title="Assessments"
        description="Grade assignments and see how quizzes are going."
        action={
          tab === 'quizzes' && attempts.length > 0 ? (
            <Button size="sm" variant="secondary" onClick={exportScores}>
              <Icon name="file" size={15} />
              Export CSV
            </Button>
          ) : undefined
        }
      />

      <Tabs
        tabs={[
          { id: 'todo', label: 'To grade', count: todo.length },
          { id: 'done', label: 'Graded', count: done.length },
          { id: 'quizzes', label: 'Quiz results', count: attempts.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="pt-6">
        {tab === 'quizzes' ? (
          attempts.length === 0 ? (
            <EmptyState icon="question" title="Nobody has taken a quiz yet" />
          ) : (
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-zinc-200">
                {attempts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink">{a.studentName}</p>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {a.lectureTitle} · {a.courseTitle} · {formatDate(a.createdAt)}
                      </p>
                    </div>
                    <Badge tone={a.passed ? 'neutral' : 'brand'}>
                      {a.passed ? 'Passed' : 'Not passed'}
                    </Badge>
                    <span className="w-12 text-right text-sm font-bold tabular-nums text-ink">
                      {a.score}%
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )
        ) : shown.length === 0 ? (
          <EmptyState
            icon="clipboard"
            title={tab === 'todo' ? 'Nothing to grade' : 'Nothing graded yet'}
          />
        ) : (
          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-zinc-200">
              {shown.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">{s.studentName}</p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {s.lectureTitle} · {s.courseTitle} · {formatRelative(s.updatedAt)}
                    </p>
                  </div>
                  {s.status === 'graded' && (
                    <span className="text-sm font-bold tabular-nums text-ink">{s.grade}%</span>
                  )}
                  {s.status === 'returned' && <Badge tone="outline">Sent back</Badge>}
                  <Button
                    size="sm"
                    variant={s.status === 'submitted' ? 'primary' : 'secondary'}
                    onClick={() => setGrading(s)}
                  >
                    {s.status === 'submitted' ? 'Grade' : 'Review'}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      {grading && (
        <GradeModal
          key={grading.id}
          submission={grading}
          onClose={() => setGrading(null)}
          onGraded={(next) => {
            setSubmissions(submissions.map((s) => (s.id === next.id ? next : s)))
            setGrading(null)
          }}
        />
      )}
    </>
  )
}

function GradeModal({
  submission,
  onClose,
  onGraded,
}: {
  submission: Submission
  onClose: () => void
  onGraded: (next: Submission) => void
}) {
  const { toast } = useToast()
  const [grade, setGrade] = useState(String(submission.grade ?? ''))
  const [feedback, setFeedback] = useState(submission.feedback ?? '')
  const [busy, setBusy] = useState(false)

  async function save(status: 'graded' | 'returned') {
    if (status === 'returned' && !feedback.trim()) {
      return toast('Say what needs to change.', 'info')
    }
    setBusy(true)
    try {
      onGraded(
        await gradeSubmission(submission, {
          status,
          grade: Number(grade) || 0,
          feedback: feedback.trim(),
        }),
      )
      toast(status === 'graded' ? 'Grade saved.' : 'Sent back to the student.', 'success')
    } catch {
      toast('Could not save that grade.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={`${submission.studentName} — ${submission.lectureTitle}`}>
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          save('graded')
        }}
      >
        {submission.text && (
          <p className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-paper-sunk p-4 text-sm text-ink">
            {submission.text}
          </p>
        )}
        {submission.fileUrl && (
          <a
            href={submission.fileUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline"
          >
            <Icon name="file" size={15} />
            Open attached file
          </a>
        )}

        <Field label="Grade (%)" htmlFor="grade" required>
          <Input
            id="grade"
            type="number"
            min={0}
            max={100}
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            required
          />
        </Field>
        <Field label="Feedback" htmlFor="feedback">
          <Textarea
            id="feedback"
            rows={4}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </Field>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => save('returned')}
          >
            Ask for changes
          </Button>
          <Button type="submit" loading={busy}>
            Save grade
          </Button>
        </div>
      </form>
    </Modal>
  )
}
