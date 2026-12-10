import { useEffect, useState, type FormEvent } from 'react'
import type { Announcement, Course, Lecture, Note, Question } from '../../lib/types'
import { askQuestion, listAnnouncements, listQuestions } from '../../services/community'
import { addNote, deleteNote, listNotes } from '../../services/learning'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { findLecture, formatRelative } from '../../lib/utils'
import { Button, Card, EmptyState, Tabs, Textarea } from '../ui'
import { Icon } from '../ui/Icon'
import { QuestionThread } from './QuestionThread'

interface Props {
  course: Course
  lecture: Lecture
  /** False for an instructor or admin looking around. */
  isStudent: boolean
  tab: string
  onTab: (tab: string) => void
  /** Where the video is now, in seconds; undefined when nothing can be seeked. */
  getTime: () => number | undefined
  onSeek: (lectureId: string, seconds: number) => void
}

/** Everything around a lecture: its details, Q&A, the student's notes, course news. */
export function PlayerTabs(props: Props) {
  const { course, lecture, isStudent, tab, onTab } = props

  return (
    <div className="flex-1 bg-white">
      <Tabs
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'qa', label: 'Q&A' },
          ...(isStudent ? [{ id: 'notes', label: 'Notes' }] : []),
          { id: 'news', label: 'Announcements' },
        ]}
        active={tab}
        onChange={onTab}
      />

      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        {tab === 'qa' ? (
          <QuestionsTab course={course} lecture={lecture} isStudent={isStudent} />
        ) : tab === 'notes' && isStudent ? (
          <NotesTab {...props} />
        ) : tab === 'news' ? (
          <NewsTab course={course} />
        ) : (
          <Overview lecture={lecture} />
        )}
      </div>
    </div>
  )
}

function Overview({ lecture }: { lecture: Lecture }) {
  return (
    <>
      <p className="text-sm leading-relaxed text-zinc-700">
        {lecture.description || 'No description for this lecture.'}
      </p>

      {lecture.resources.length > 0 && (
        <>
          <h2 className="mt-6 text-sm font-bold text-ink">Resources for this lecture</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {lecture.resources.map((r) => (
              <li key={r.id}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-full bg-paper-sunk px-3.5 py-2 text-sm text-ink transition-colors hover:bg-zinc-200"
                >
                  <Icon name="file" size={14} />
                  {r.label || r.url}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/**
 * The filter for a course's shared lists. An instructor's has to name them:
 * the rules only allow a query that proves it is for their own course.
 */
function useCourseScope(course: Course) {
  const { user } = useAuth()
  return {
    courseId: course.id,
    ...(user?.id === course.instructorId ? { instructorId: course.instructorId } : {}),
  }
}

function QuestionsTab({ course, lecture, isStudent }: Pick<Props, 'course' | 'lecture' | 'isStudent'>) {
  const { user } = useAuth()
  const { toast } = useToast()
  const { courseId, instructorId } = useCourseScope(course)
  const [questions, setQuestions] = useState<Question[]>([])
  const [onlyThis, setOnlyThis] = useState(true)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    listQuestions(instructorId ? { courseId, instructorId } : { courseId })
      .then((list) => alive && setQuestions(list))
      .catch(() => alive && toast('Could not load the questions.', 'error'))
    return () => {
      alive = false
    }
  }, [courseId, instructorId, toast])

  async function ask(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    try {
      const question = await askQuestion(user, course, lecture, text.trim())
      setQuestions((prev) => [question, ...prev])
      setText('')
    } catch {
      toast('Could not post your question.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const shown = onlyThis ? questions.filter((q) => q.lectureId === lecture.id) : questions

  return (
    <div className="space-y-5">
      {isStudent && (
        <form onSubmit={ask} className="space-y-2.5">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Stuck on something? Ask the class and your instructor."
            aria-label="Your question"
            rows={3}
          />
          <Button type="submit" size="sm" loading={busy} disabled={!text.trim()}>
            Ask question
          </Button>
        </form>
      )}

      <label className="flex w-fit items-center gap-2 text-sm text-zinc-600">
        <input
          type="checkbox"
          checked={onlyThis}
          onChange={(e) => setOnlyThis(e.target.checked)}
          className="size-4 accent-brand"
        />
        Only this lecture
      </label>

      {shown.length === 0 ? (
        <EmptyState icon="question" title="No questions yet" />
      ) : (
        shown.map((q) => (
          <QuestionThread
            key={q.id}
            question={q}
            onChange={(next) =>
              setQuestions((prev) =>
                next ? prev.map((x) => (x.id === q.id ? next : x)) : prev.filter((x) => x.id !== q.id),
              )
            }
          />
        ))
      )}
    </div>
  )
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function NotesTab({ course, lecture, getTime, onSeek }: Props) {
  const { user } = useAuth()
  const { toast } = useToast()
  const userId = user?.id
  const [notes, setNotes] = useState<Note[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!userId) return
    let alive = true
    listNotes(userId, course.id)
      .then((list) => alive && setNotes(list))
      .catch(() => alive && toast('Could not load your notes.', 'error'))
    return () => {
      alive = false
    }
  }, [userId, course.id, toast])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!userId) return
    setBusy(true)
    try {
      const at = getTime()
      const note = await addNote({
        studentId: userId,
        courseId: course.id,
        lectureId: lecture.id,
        text: text.trim(),
        ...(at === undefined ? {} : { at }),
      })
      setNotes((prev) => [note, ...prev])
      setText('')
    } catch {
      toast('Could not save your note.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    try {
      await deleteNote(id)
      setNotes((prev) => prev.filter((n) => n.id !== id))
    } catch {
      toast('Could not delete that note.', 'error')
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={save} className="space-y-2.5">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Only you can see your notes."
          aria-label="New note"
          rows={3}
        />
        <Button type="submit" size="sm" loading={busy} disabled={!text.trim()}>
          Save note
        </Button>
      </form>

      {notes.map((n) => (
        <Card key={n.id} className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-zinc-500">
              {findLecture(course, n.lectureId)?.lecture.title ?? 'Removed lecture'}
              {n.at !== undefined && (
                <button
                  type="button"
                  onClick={() => onSeek(n.lectureId, n.at ?? 0)}
                  className="ml-2 font-bold tabular-nums text-brand hover:underline"
                >
                  {clock(n.at)}
                </button>
              )}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{n.text}</p>
          </div>
          <button
            type="button"
            onClick={() => remove(n.id)}
            aria-label="Delete note"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-brand-tint hover:text-brand"
          >
            <Icon name="trash" size={14} />
          </button>
        </Card>
      ))}
    </div>
  )
}

function NewsTab({ course }: { course: Course }) {
  const { toast } = useToast()
  const { courseId, instructorId } = useCourseScope(course)
  const [news, setNews] = useState<Announcement[]>([])

  useEffect(() => {
    let alive = true
    listAnnouncements(instructorId ? { courseId, instructorId } : { courseId })
      .then((list) => alive && setNews(list))
      .catch(() => alive && toast('Could not load the announcements.', 'error'))
    return () => {
      alive = false
    }
  }, [courseId, instructorId, toast])

  if (news.length === 0) return <EmptyState icon="megaphone" title="No announcements yet" />

  return (
    <div className="space-y-4">
      {news.map((n) => (
        <Card key={n.id}>
          <p className="text-xs text-zinc-500">{formatRelative(n.createdAt)}</p>
          <h3 className="mt-1 text-base font-bold text-ink">{n.title}</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">{n.body}</p>
        </Card>
      ))}
    </div>
  )
}
