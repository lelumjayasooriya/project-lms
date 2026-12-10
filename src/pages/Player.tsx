import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import type { Course, Enrollment, Lecture, LectureContent } from '../lib/types'
import { getCourse, getLectureContent } from '../services/courses'
import { getEnrollment, setLastLecture, setLectureComplete } from '../services/enrollments'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { accessibleLectureIds, allLectures, cn, findLecture } from '../lib/utils'
import { usePageTitle } from '../lib/usePageTitle'
import { MediaPlayer } from '../components/course/MediaPlayer'
import { Curriculum } from '../components/course/Curriculum'
import { QuizPlayer } from '../components/course/QuizPlayer'
import { AssignmentPanel } from '../components/course/AssignmentPanel'
import { PlayerTabs } from '../components/course/PlayerTabs'
import { Button, ButtonLink, PageLoader, Progress, Spinner } from '../components/ui'
import { Icon } from '../components/ui/Icon'

export default function Player() {
  const { courseId } = useParams<{ courseId: string }>()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, settings } = useAuth()
  const userId = user?.id
  const { toast } = useToast()
  const videoRef = useRef<HTMLVideoElement>(null)

  const [course, setCourse] = useState<Course | null>(null)
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [loading, setLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [celebrate, setCelebrate] = useState<{ points: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [content, setContent] = useState<{
    lectureId: string
    data: LectureContent | null
  } | null>(null)
  usePageTitle(course?.title ?? '')

  /* The instructor and admins can audit their own course without enrolling. */
  const isOwnerView =
    user?.role === 'admin' || (user?.role === 'instructor' && course?.instructorId === user.id)

  useEffect(() => {
    if (!courseId || !userId) return
    let alive = true
    setLoading(true)
    Promise.all([
      getCourse(courseId).catch(() => null),
      getEnrollment(userId, courseId).catch(() => null),
    ])
      .then(([c, e]) => {
        if (!alive) return
        setCourse(c)
        setEnrollment(e)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // Keyed on the id: points and streaks change the profile mid-lesson.
  }, [courseId, userId])

  const accessible = useMemo(
    () =>
      course
        ? isOwnerView
          ? new Set(allLectures(course).map((l) => l.id))
          : accessibleLectureIds(course, enrollment)
        : new Set<string>(),
    [course, enrollment, isOwnerView],
  )

  const flat = useMemo(() => (course ? allLectures(course) : []), [course])

  /* Chosen lecture: the URL wins, then the saved resume point, then the first
     lecture the viewer can actually open. */
  const activeId = useMemo(() => {
    const fromUrl = params.get('lecture')
    if (fromUrl && accessible.has(fromUrl)) return fromUrl
    if (enrollment?.lastLectureId && accessible.has(enrollment.lastLectureId)) {
      return enrollment.lastLectureId
    }
    return flat.find((l) => accessible.has(l.id))?.id ?? flat[0]?.id ?? ''
  }, [params, accessible, enrollment, flat])

  const active = useMemo(
    () => (course && activeId ? findLecture(course, activeId) : null),
    [course, activeId],
  )

  /* Paid content sits apart from the public course and is fetched as it is
     opened. Free lectures, and courses saved before the split, carry theirs
     inline. */
  const canOpen = accessible.has(activeId)
  useEffect(() => {
    if (!courseId || !activeId || !canOpen) return
    let alive = true
    getLectureContent(courseId, activeId)
      .catch(() => null)
      .then((data) => alive && setContent({ lectureId: activeId, data }))
    return () => {
      alive = false
    }
  }, [courseId, activeId, canOpen])

  const lecture: Lecture | null =
    active && content?.lectureId === activeId ? { ...active.lecture, ...content.data } : null

  const completed = useMemo(
    () => new Set(enrollment?.completedLectureIds ?? []),
    [enrollment],
  )

  const index = flat.findIndex((l) => l.id === activeId)
  const nextLecture = flat.slice(index + 1).find((l) => accessible.has(l.id))
  const prevLecture = [...flat.slice(0, Math.max(0, index))].reverse().find((l) => accessible.has(l.id))

  const select = useCallback(
    (lecture: Lecture, locked: boolean) => {
      if (locked) {
        toast('That lecture is locked. Buy it to unlock.', 'info')
        return
      }
      setParams(
        (prev) => {
          prev.set('lecture', lecture.id)
          return prev
        },
        { replace: true },
      )
      setSidebarOpen(false)
      if (enrollment) setLastLecture(enrollment.id, lecture.id)
    },
    [enrollment, setParams, toast],
  )

  const toggleComplete = useCallback(
    async (complete: boolean, advance = true) => {
      if (!enrollment || !course || !user || !activeId) return
      setSaving(true)
      try {
        const result = await setLectureComplete({
          enrollment,
          course,
          lectureId: activeId,
          complete,
          student: user,
          settings,
        })
        setEnrollment(result.enrollment)

        if (result.justCompleted) {
          setCelebrate({ points: result.pointsEarned })
        } else if (complete && advance && nextLecture) {
          // Advance automatically so a finished video flows into the next one.
          setParams({ lecture: nextLecture.id }, { replace: true })
        }
      } catch {
        toast('Could not save your progress.', 'error')
      } finally {
        setSaving(false)
      }
    },
    [enrollment, course, user, activeId, settings, nextLecture, setParams, toast],
  )

  if (loading) return <PageLoader label="Loading course" />

  if (!course) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink">Course not found</h1>
        <ButtonLink to="/courses" className="mt-6">
          Browse courses
        </ButtonLink>
      </div>
    )
  }

  if (!enrollment && !isOwnerView) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <Icon name="lock" size={40} className="mx-auto text-zinc-300" />
        <h1 className="mt-5 text-2xl font-bold text-ink">You don't have access yet</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Buy the full course or pick the lectures you want.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink to={`/checkout/${course.id}`}>Get access</ButtonLink>
          <ButtonLink to={`/courses/${course.id}`} variant="secondary">
            Course details
          </ButtonLink>
        </div>
      </div>
    )
  }

  const isDone = activeId ? completed.has(activeId) : false
  /** Quizzes complete by passing and assignments by handing in. */
  const isTask = active?.lecture.kind === 'quiz' || active?.lecture.kind === 'assignment'
  // The profile above is the viewer's; work is only recorded for students.
  const student = enrollment ? user : null
  const finishTask = () => {
    if (!isDone) toggleComplete(true, false)
  }

  function seek(lectureId: string, seconds: number) {
    if (lectureId === activeId && videoRef.current) {
      videoRef.current.currentTime = seconds
      return
    }
    // The video player resumes from here once it opens.
    localStorage.setItem(`lumen-position-${lectureId}`, String(seconds))
    if (accessible.has(lectureId)) setParams({ lecture: lectureId, tab: 'notes' }, { replace: true })
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col bg-ink lg:flex-row">
      {/* --------------------------------------------------------- Stage */}
      <div className="flex min-w-0 flex-1 flex-col">
        {lecture && isTask ? (
          <div className="bg-white">
            {lecture.kind === 'quiz' ? (
              <QuizPlayer
                key={lecture.id}
                course={course}
                lecture={lecture}
                student={student}
                onPassed={finishTask}
              />
            ) : (
              <AssignmentPanel
                key={lecture.id}
                course={course}
                lecture={lecture}
                student={student}
                onSubmitted={finishTask}
              />
            )}
          </div>
        ) : (
          <div className="relative w-full bg-black" style={{ aspectRatio: '16/9' }}>
            {lecture ? (
              <MediaPlayer
                lecture={lecture}
                videoRef={videoRef}
                onEnded={() => !isDone && toggleComplete(true)}
              />
            ) : (
              <div className="flex size-full items-center justify-center text-zinc-500">
                {flat.length === 0 ? (
                  'This course has no lectures yet.'
                ) : (
                  <Spinner className="size-7" />
                )}
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        <div className="border-b border-white/10 bg-ink-soft px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-bright">
                {active?.section.title}
              </p>
              <h1 className="mt-1 text-lg font-bold text-white sm:text-xl">
                {active?.lecture.title ?? course.title}
              </h1>
            </div>

            {enrollment && canOpen && !isTask && (
              <Button
                variant={isDone ? 'secondary' : 'primary'}
                onClick={() => toggleComplete(!isDone)}
                loading={saving}
              >
                <Icon name="check" size={16} strokeWidth={2.6} />
                {isDone ? 'Completed' : 'Mark as complete'}
              </Button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/10"
              disabled={!prevLecture}
              onClick={() => prevLecture && select(prevLecture, false)}
            >
              <Icon name="chevronLeft" size={15} />
              Previous
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/10"
              disabled={!nextLecture}
              onClick={() => nextLecture && select(nextLecture, false)}
            >
              Next
              <Icon name="chevronRight" size={15} />
            </Button>

            <button
              onClick={() => setSidebarOpen(true)}
              className="ml-auto flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 lg:hidden"
            >
              <Icon name="menu" size={15} />
              Curriculum
            </button>
          </div>
        </div>

        {lecture && (
          <PlayerTabs
            course={course}
            lecture={lecture}
            isStudent={student !== null}
            tab={params.get('tab') ?? 'overview'}
            onTab={(tab) =>
              setParams(
                (prev) => {
                  prev.set('tab', tab)
                  return prev
                },
                { replace: true },
              )
            }
            getTime={() =>
              lecture.kind === 'video' && videoRef.current
                ? Math.floor(videoRef.current.currentTime)
                : undefined
            }
            onSeek={seek}
          />
        )}

        <div className="flex flex-wrap items-center gap-4 px-4 py-5 text-sm text-zinc-400 sm:px-6">
          <Link
            to={`/courses/${course.id}`}
            className="inline-flex items-center gap-1 hover:text-white"
          >
            <Icon name="chevronLeft" size={14} />
            Course page
          </Link>
          <span aria-hidden>·</span>
          <Link to={`/instructors/${course.instructorId}`} className="hover:text-white">
            {course.instructorName}
          </Link>
          {enrollment?.progress === 100 && enrollment.certificateId && (
            <>
              <span aria-hidden>·</span>
              <Link
                to={`/certificates/${enrollment.id}`}
                className="font-semibold text-brand-bright hover:underline"
              >
                View certificate
              </Link>
            </>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------- Sidebar */}
      <aside
        className={cn(
          'w-full shrink-0 border-l border-white/10 bg-white lg:w-96',
          'fixed inset-y-0 right-0 z-50 overflow-y-auto transition-transform duration-300 lg:static lg:z-auto lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0',
        )}
      >
        <div className="sticky top-0 z-10 border-b border-zinc-200 bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-ink">Course content</h2>
            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-paper-sunk lg:hidden"
              aria-label="Close curriculum"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          {enrollment && (
            <div className="mt-3">
              <Progress value={enrollment.progress} showLabel size="sm" />
              <p className="mt-1.5 text-xs text-zinc-500">
                {completed.size} of{' '}
                {enrollment.scope === 'full' ? flat.length : enrollment.lectureIds.length} lectures
                complete
              </p>
            </div>
          )}

          {isOwnerView && !enrollment && (
            <p className="mt-2 rounded-lg bg-paper-sunk px-3 py-2 text-xs text-zinc-600">
              Previewing as {user?.role}. Progress is not tracked.
            </p>
          )}
        </div>

        <div className="p-3">
          <Curriculum
            course={course}
            accessible={accessible}
            completed={completed}
            activeLectureId={activeId}
            onSelect={select}
            showPrices={false}
          />

          {enrollment?.scope === 'partial' && (
            <div className="mt-3 rounded-xl bg-brand-tint p-4">
              <p className="text-sm font-bold text-brand">Want the whole course?</p>
              <p className="mt-1 text-xs text-zinc-600">
                You own {enrollment.lectureIds.length} of {flat.length} lectures.
              </p>
              <ButtonLink to={`/checkout/${course.id}`} size="sm" className="mt-3">
                Unlock everything
              </ButtonLink>
            </div>
          )}
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden
        />
      )}

      {/* ---------------------------------------------------- Celebration */}
      <AnimatePresence>
        {celebrate && (
          <CompletionOverlay
            points={celebrate.points}
            courseTitle={course.title}
            certificateHref={enrollment ? `/certificates/${enrollment.id}` : '/learn'}
            onClose={() => setCelebrate(null)}
            onBrowse={() => navigate('/courses')}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function CompletionOverlay({
  points,
  courseTitle,
  certificateHref,
  onClose,
  onBrowse,
}: {
  points: number
  courseTitle: string
  certificateHref: string
  onClose: () => void
  onBrowse: () => void
}) {
  return (
    <motion.div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/85 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <Confetti />

      <motion.div
        initial={{ scale: 0.9, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className="relative w-full max-w-md rounded-card bg-white p-8 text-center shadow-lift"
      >
        <motion.div
          initial={{ scale: 0, rotate: -25 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.12, type: 'spring', stiffness: 220, damping: 14 }}
          className="mx-auto flex size-20 items-center justify-center rounded-full bg-brand text-white"
        >
          <Icon name="award" size={38} />
        </motion.div>

        <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">
          Course complete!
        </h2>
        <p className="mt-2 text-sm text-zinc-600">
          You finished <strong className="text-ink">{courseTitle}</strong>. Your certificate is
          ready.
        </p>

        {points > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-brand-tint py-3 text-brand"
          >
            <Icon name="gift" size={18} />
            <span className="text-sm font-bold">
              +{points} loyalty point{points === 1 ? '' : 's'} earned
            </span>
          </motion.div>
        )}

        <div className="mt-7 space-y-2.5">
          <ButtonLink to={certificateHref} fullWidth size="lg">
            View my certificate
          </ButtonLink>
          <Button variant="secondary" fullWidth onClick={onBrowse}>
            Find your next course
          </Button>
          <Button variant="ghost" fullWidth onClick={onClose}>
            Keep reviewing this course
          </Button>
        </div>
      </motion.div>
    </motion.div>
  )
}

/** Lightweight CSS-transform confetti — no canvas, no library. */
function Confetti() {
  const pieces = Array.from({ length: 46 }, (_, i) => i)
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {pieces.map((i) => {
        const left = (i * 37) % 100
        const delay = (i % 11) * 0.09
        const dark = i % 3 === 0
        return (
          <motion.span
            key={i}
            initial={{ y: -40, opacity: 0, rotate: 0 }}
            animate={{ y: '105vh', opacity: [0, 1, 1, 0], rotate: 540 }}
            transition={{ duration: 2.6 + (i % 5) * 0.35, delay, ease: 'easeIn' }}
            className="absolute top-0 block rounded-sm"
            style={{
              left: `${left}%`,
              width: i % 4 === 0 ? 6 : 9,
              height: i % 4 === 0 ? 12 : 7,
              backgroundColor: dark ? '#0a0a0a' : i % 2 ? '#d01128' : '#ffffff',
            }}
          />
        )
      })}
    </div>
  )
}
