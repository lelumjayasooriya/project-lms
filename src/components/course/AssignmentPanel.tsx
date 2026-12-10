import { useEffect, useState, type FormEvent } from 'react'
import type { Course, Lecture, Submission, UserProfile } from '../../lib/types'
import { getSubmission, submitAssignment } from '../../services/learning'
import { useToast } from '../../context/ToastContext'
import { Badge, Button, Field, Textarea } from '../ui'
import { MediaUpload } from './MediaUpload'

/** Instructions plus the hand-in form. Without a `student` it is a preview. */
export function AssignmentPanel({
  course,
  lecture,
  student,
  onSubmitted,
}: {
  course: Course
  lecture: Lecture
  student: UserProfile | null
  onSubmitted: () => void
}) {
  const { toast } = useToast()
  const studentId = student?.id
  const [submission, setSubmission] = useState<Submission | null>(null)
  const [text, setText] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!studentId) return
    let alive = true
    getSubmission(studentId, lecture.id)
      .then((found) => {
        if (!alive || !found) return
        setSubmission(found)
        setText(found.text)
        setFileUrl(found.fileUrl)
      })
      .catch(() => alive && toast('Could not load your submission.', 'error'))
    return () => {
      alive = false
    }
  }, [studentId, lecture.id, toast])

  // Also true for work from before a refund and re-enrolment, which still counts.
  const handedIn = submission !== null
  useEffect(() => {
    if (handedIn) onSubmitted()
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [handedIn])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!student) return
    if (!text.trim() && !fileUrl) return toast('Write an answer or attach a file.', 'info')

    setSaving(true)
    try {
      setSubmission(
        await submitAssignment(student, course, lecture, { text: text.trim(), fileUrl }, submission),
      )
      toast('Assignment handed in.', 'success')
    } catch {
      toast('Could not hand in your assignment.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h2 className="text-2xl font-bold text-ink">{lecture.title}</h2>
      <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-700">
        {lecture.body || 'No instructions yet.'}
      </p>

      {submission?.status === 'graded' ? (
        <div className="mt-8 rounded-card bg-ink p-6 text-white">
          <p className="text-sm text-zinc-400">Your grade</p>
          <p className="text-4xl font-extrabold tabular-nums">{submission.grade}%</p>
          {submission.feedback && (
            <p className="mt-3 whitespace-pre-wrap text-sm text-zinc-300">{submission.feedback}</p>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-5 border-t border-zinc-200 pt-8">
          {submission?.status === 'submitted' && (
            <Badge tone="dark">Handed in — waiting for a grade</Badge>
          )}
          {submission?.status === 'returned' && (
            <div className="rounded-xl bg-brand-tint p-4">
              <p className="text-sm font-bold text-brand">Your instructor asked for changes</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">
                {submission.feedback}
              </p>
            </div>
          )}

          <Field label="Your answer" htmlFor="assignment-answer">
            <Textarea
              id="assignment-answer"
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!student}
            />
          </Field>

          {student && (
            <MediaUpload
              label="Attach a file (optional)"
              kind="file"
              value={fileUrl}
              onChange={setFileUrl}
            />
          )}

          <Button type="submit" loading={saving} disabled={!student}>
            {!student ? 'Students hand in here' : submission ? 'Hand in again' : 'Hand in'}
          </Button>
        </form>
      )}
    </div>
  )
}
