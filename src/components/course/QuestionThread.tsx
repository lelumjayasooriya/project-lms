import { useState, type FormEvent } from 'react'
import type { Question } from '../../lib/types'
import { answerQuestion, deleteQuestion, setResolved } from '../../services/community'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatRelative } from '../../lib/utils'
import { Avatar, Badge, Button, Card, Textarea } from '../ui'

/** One question with its answers. `onChange` gets null once it is deleted. */
export function QuestionThread({
  question,
  showCourse,
  onChange,
}: {
  question: Question
  showCourse?: boolean
  onChange: (next: Question | null) => void
}) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user) return null
  const me = user
  const owns = me.id === question.studentId || me.id === question.instructorId

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch {
      toast('That did not save. Please try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  function answer(e: FormEvent) {
    e.preventDefault()
    run(async () => {
      onChange(await answerQuestion(question, me, text.trim()))
      setText('')
    })
  }

  return (
    <Card>
      <div className="flex gap-3.5">
        <Avatar name={question.studentName} size={36} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-bold text-ink">{question.studentName}</span>
            <span className="text-xs text-zinc-500">
              {formatRelative(question.createdAt)} · {showCourse && `${question.courseTitle} · `}
              {question.lectureTitle}
            </span>
            {question.resolved && <Badge tone="dark">Resolved</Badge>}
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-zinc-700">{question.text}</p>

          {question.answers.length > 0 && (
            <ul className="mt-4 space-y-3 border-l-2 border-zinc-200 pl-4">
              {question.answers.map((a) => (
                <li key={a.id}>
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-bold text-ink">{a.authorName}</span>
                    {a.isInstructor && <Badge tone="muted">Instructor</Badge>}
                    <span className="text-xs text-zinc-500">{formatRelative(a.createdAt)}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">{a.text}</p>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={answer} className="mt-4 space-y-2.5">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              className="min-h-0"
              placeholder="Write an answer…"
              aria-label={`Answer ${question.studentName}'s question`}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" loading={busy} disabled={!text.trim()}>
                Answer
              </Button>
              {owns && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await setResolved(question.id, !question.resolved)
                        onChange({ ...question, resolved: !question.resolved })
                      })
                    }
                  >
                    {question.resolved ? 'Reopen' : 'Mark resolved'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await deleteQuestion(question.id)
                        onChange(null)
                      })
                    }
                  >
                    Delete
                  </Button>
                </>
              )}
            </div>
          </form>
        </div>
      </div>
    </Card>
  )
}
