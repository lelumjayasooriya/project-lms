import { useEffect, useRef, useState } from 'react'
import type { Course, Lecture, Quiz, QuizAnswer, QuizAttempt, UserProfile } from '../../lib/types'
import { listAttempts, saveAttempt } from '../../services/learning'
import { useToast } from '../../context/ToastContext'
import { cn, gradeQuiz } from '../../lib/utils'
import { Badge, Button, EmptyState, Input, Spinner } from '../ui'
import { Icon } from '../ui/Icon'

type Answers = Record<string, QuizAnswer>

/**
 * Takes a student through one quiz lecture. Without a `student` (an instructor
 * or admin previewing) it still grades, but records nothing.
 */
export function QuizPlayer({
  course,
  lecture,
  student,
  onPassed,
}: {
  course: Course
  lecture: Lecture
  student: UserProfile | null
  onPassed: () => void
}) {
  const { toast } = useToast()
  const studentId = student?.id
  const [attempts, setAttempts] = useState<QuizAttempt[] | null>(studentId ? null : [])
  const [answers, setAnswers] = useState<Answers>({})
  const [phase, setPhase] = useState<'intro' | 'taking' | 'result'>('intro')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!studentId) return
    let alive = true
    listAttempts({ studentId, lectureId: lecture.id })
      .then((list) => alive && setAttempts(list))
      .catch(() => {
        if (!alive) return
        toast('Could not load your earlier attempts.', 'error')
        setAttempts([])
      })
    return () => {
      alive = false
    }
  }, [studentId, lecture.id, toast])

  // Also true for a pass from before a refund and re-enrolment, which still counts.
  const hasPassed = attempts?.some((a) => a.passed) ?? false
  useEffect(() => {
    if (hasPassed) onPassed()
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPassed])

  const quiz = lecture.quiz
  if (!quiz?.questions.length) {
    return (
      <div className="p-6">
        <EmptyState icon="question" title="This quiz has no questions yet" />
      </div>
    )
  }
  if (!attempts) {
    return (
      <div className="flex justify-center py-24 text-brand">
        <Spinner className="size-7" />
      </div>
    )
  }

  const left = quiz.maxAttempts ? quiz.maxAttempts - attempts.length : Infinity
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null
  const result = gradeQuiz(quiz, answers)

  function start() {
    setAnswers({})
    setPhase('taking')
  }

  async function submit() {
    if (saving) return
    setSaving(true)
    try {
      if (student) {
        const attempt = await saveAttempt(student, course, lecture, result)
        setAttempts((prev) => [attempt, ...(prev ?? [])])
      }
      setPhase('result')
    } catch {
      toast('Could not save your attempt. Try submitting again.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h2 className="text-2xl font-bold text-ink">{lecture.title}</h2>

      {phase === 'intro' && (
        <>
          <p className="mt-2 text-sm text-zinc-600">
            {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'} · pass at{' '}
            {quiz.passPercent}%
            {quiz.timeLimitMinutes > 0 && ` · ${quiz.timeLimitMinutes} minutes`}
            {quiz.maxAttempts > 0 && ` · ${Math.max(0, left)} of ${quiz.maxAttempts} attempts left`}
          </p>
          {best !== null && (
            <p className="mt-4 flex items-center gap-2 text-sm text-ink">
              Your best score is <strong className="tabular-nums">{best}%</strong>
              <Badge tone={best >= quiz.passPercent ? 'brand' : 'outline'}>
                {best >= quiz.passPercent ? 'Passed' : 'Not passed yet'}
              </Badge>
            </p>
          )}
          <Button size="lg" className="mt-6" disabled={left <= 0} onClick={start}>
            {left <= 0 ? 'No attempts left' : best === null ? 'Start quiz' : 'Try again'}
          </Button>
        </>
      )}

      {phase === 'taking' && (
        <form
          className="mt-6 space-y-8"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          {quiz.timeLimitMinutes > 0 && (
            <Countdown minutes={quiz.timeLimitMinutes} onTimeUp={submit} />
          )}
          {quiz.questions.map((q, i) => (
            <QuestionField
              key={q.id}
              question={q}
              number={i + 1}
              value={answers[q.id]}
              onChange={(value) => setAnswers((prev) => ({ ...prev, [q.id]: value }))}
            />
          ))}
          <Button type="submit" size="lg" loading={saving}>
            Submit answers
          </Button>
        </form>
      )}

      {phase === 'result' && (
        <>
          <div
            role="status"
            className={cn(
              'mt-6 rounded-card p-6 text-center',
              result.passed ? 'bg-ink text-white' : 'bg-brand-tint text-brand',
            )}
          >
            <p className="text-4xl font-extrabold tabular-nums">{result.score}%</p>
            <p className="mt-1 text-sm font-semibold">
              {result.passed ? 'You passed' : `You need ${quiz.passPercent}% to pass`}
            </p>
          </div>

          <ol className="mt-8 space-y-5">
            {quiz.questions.map((q, i) => {
              const right = result.correctIds.includes(q.id)
              return (
                <li key={q.id} className="flex gap-3 text-sm">
                  <Icon
                    name={right ? 'check' : 'close'}
                    size={16}
                    className={cn('mt-0.5 shrink-0', right ? 'text-ink' : 'text-brand')}
                    strokeWidth={2.4}
                  />
                  <div>
                    <p className="font-semibold text-ink">
                      {i + 1}. {q.text}
                      <span className="sr-only">{right ? ' — correct' : ' — incorrect'}</span>
                    </p>
                    {q.explanation && <p className="mt-1 text-zinc-600">{q.explanation}</p>}
                  </div>
                </li>
              )
            })}
          </ol>

          {!result.passed && left > 0 && (
            <Button className="mt-8" onClick={start}>
              Try again
            </Button>
          )}
        </>
      )}
    </div>
  )
}

/** Counts down and submits whatever has been answered when it reaches zero. */
function Countdown({ minutes, onTimeUp }: { minutes: Quiz['timeLimitMinutes']; onTimeUp: () => void }) {
  const [endsAt] = useState(() => Date.now() + minutes * 60_000)
  const [now, setNow] = useState(() => Date.now())
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000))

  // The latest answers, not the ones from when the clock started.
  const latest = useRef(onTimeUp)
  useEffect(() => {
    latest.current = onTimeUp
  })

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (seconds === 0) latest.current()
  }, [seconds])

  return (
    <p
      role="timer"
      className={cn(
        'sticky top-20 z-10 w-fit rounded-full px-4 py-1.5 text-sm font-bold tabular-nums',
        seconds < 60 ? 'bg-brand text-white' : 'bg-paper-sunk text-ink',
      )}
    >
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} left
    </p>
  )
}

function QuestionField({
  question: q,
  number,
  value,
  onChange,
}: {
  question: Quiz['questions'][number]
  number: number
  value: QuizAnswer | undefined
  onChange: (value: QuizAnswer) => void
}) {
  const picked = Array.isArray(value) ? value : []

  return (
    <fieldset>
      <legend className="text-base font-semibold text-ink">
        {number}. {q.text}
      </legend>
      {q.type === 'multiple' && <p className="mt-0.5 text-xs text-zinc-500">Pick all that apply.</p>}

      {q.type === 'text' ? (
        <Input
          className="mt-3"
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your answer"
          aria-label={`Answer to question ${number}`}
        />
      ) : (
        <div className="mt-3 space-y-2">
          {q.options.map((option, i) => (
            <label
              key={i}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 text-sm transition-colors',
                picked.includes(i)
                  ? 'border-brand bg-brand-tint'
                  : 'border-zinc-200 hover:border-zinc-300',
              )}
            >
              <input
                type={q.type === 'single' ? 'radio' : 'checkbox'}
                name={q.id}
                checked={picked.includes(i)}
                onChange={() =>
                  onChange(
                    q.type === 'single'
                      ? [i]
                      : picked.includes(i)
                        ? picked.filter((x) => x !== i)
                        : [...picked, i],
                  )
                }
                className="size-4 shrink-0 accent-brand"
              />
              {option}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  )
}
