import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Course, Enrollment } from '../../lib/types'
import { listEnrollmentsForStudent, mostRecentActive } from '../../services/enrollments'
import { listCoursesByIds } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { cldThumb } from '../../lib/cloudinary'
import { achievements, currentStreak, formatRelative } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { CourseCard } from '../../components/course/CourseCard'
import {
  Badge,
  ButtonLink,
  CardSkeleton,
  EmptyState,
  Progress,
  Stat,
  Tabs,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function StudentDashboard() {
  const { user, settings } = useAuth()
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('active')

  useEffect(() => {
    if (!user) return
    let alive = true
    ;(async () => {
      try {
        const list = await listEnrollmentsForStudent(user.id)
        if (!alive) return
        setEnrollments(list)
        const full = await listCoursesByIds(list.map((e) => e.courseId))
        if (alive) setCourses(full)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [user])

  const byId = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])

  const progressById = useMemo(
    () => Object.fromEntries(enrollments.map((e) => [e.courseId, e.progress])),
    [enrollments],
  )

  const active = enrollments.filter((e) => e.progress < 100)
  const done = enrollments.filter((e) => e.progress === 100)
  const resume = mostRecentActive(enrollments)
  const resumeCourse = resume ? byId.get(resume.courseId) : null

  const shown = tab === 'active' ? active : tab === 'completed' ? done : enrollments
  const shownCourses = shown
    .map((e) => byId.get(e.courseId))
    .filter((c): c is Course => Boolean(c))

  const streak = user ? currentStreak(user) : 0
  const badges = achievements(done.length, streak)

  const instructorCount = new Set(enrollments.map((e) => e.instructorId)).size

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user?.name.split(' ')[0]}`}
        description="Your courses, progress and rewards in one place."
        action={
          <ButtonLink to="/courses" variant="secondary" size="sm">
            <Icon name="search" size={15} />
            Find a course
          </ButtonLink>
        }
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Enrolled" value={enrollments.length} sub="courses in your library" />
        <Stat label="In progress" value={active.length} sub="keep going" />
        <Stat label="Completed" value={done.length} sub="certificates earned" />
        <Stat
          label="Loyalty points"
          value={user?.points ?? 0}
          sub={`${settings.pointsPerCompletion} per completed course`}
          accent
        />
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-3 rounded-card border border-zinc-200/80 bg-white p-5 shadow-soft">
        <Icon name="flame" size={22} className={streak > 0 ? 'text-brand' : 'text-zinc-300'} />
        <p className="text-sm font-bold text-ink">
          {streak > 0
            ? `${streak}-day learning streak`
            : 'Finish a lecture today to start a streak'}
        </p>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {badges.map((name) => (
            <Badge key={name} tone="dark">
              {name}
            </Badge>
          ))}
        </div>
      </div>

      {/* Continue where you left off */}
      {resume && resumeCourse && (
        <section className="mb-9">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-zinc-500">
            Continue where you left off
          </h2>

          <Link
            to={`/learn/${resume.courseId}/player${resume.lastLectureId ? `?lecture=${resume.lastLectureId}` : ''}`}
            className="group flex flex-col gap-5 overflow-hidden rounded-card border border-zinc-200/80 bg-white p-4 shadow-soft transition-shadow hover:shadow-lift sm:flex-row sm:items-center sm:p-5"
          >
            <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-paper-sunk sm:w-56">
              {resume.courseThumbnail && (
                <img
                  src={cldThumb(resume.courseThumbnail, 480)}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-ink/35 transition-colors group-hover:bg-ink/50">
                <span className="flex size-12 items-center justify-center rounded-full bg-white text-ink transition-transform group-hover:scale-110">
                  <Icon name="play" size={17} filled className="ml-0.5" />
                </span>
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                {resumeCourse.category}
              </p>
              <h3 className="mt-1 text-lg font-bold text-ink">{resume.courseTitle}</h3>
              <p className="mt-0.5 text-sm text-zinc-500">{resume.instructorName}</p>

              <div className="mt-3 max-w-md">
                <Progress value={resume.progress} showLabel size="sm" />
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                Last opened {formatRelative(resume.updatedAt)}
              </p>
            </div>

            <Icon
              name="arrowRight"
              size={22}
              className="hidden shrink-0 text-zinc-300 transition-all group-hover:translate-x-1 group-hover:text-brand sm:block"
            />
          </Link>
        </section>
      )}

      {/* Course library */}
      <section>
        <Tabs
          tabs={[
            { id: 'active', label: 'In progress', count: active.length },
            { id: 'completed', label: 'Completed', count: done.length },
            { id: 'all', label: 'All courses', count: enrollments.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        <div className="pt-6">
          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : shownCourses.length === 0 ? (
            <EmptyState
              icon="book"
              title={
                tab === 'completed'
                  ? 'No completed courses yet'
                  : enrollments.length === 0
                    ? 'Your library is empty'
                    : 'Nothing in progress'
              }
              description={
                enrollments.length === 0
                  ? `Browse the catalogue and enrol — you have ${user?.points ?? 0} points to spend.`
                  : 'Finish a course to see it here with its certificate.'
              }
              action={<ButtonLink to="/courses">Browse courses</ButtonLink>}
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {shownCourses.map((c) => (
                <CourseCard
                  key={c.id}
                  course={c}
                  progress={progressById[c.id] ?? 0}
                  href={`/learn/${c.id}/player`}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {instructorCount > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-card border border-zinc-200/80 bg-white p-5 shadow-soft">
          <div>
            <p className="text-sm font-bold text-ink">
              You're learning from {instructorCount} instructor
              {instructorCount === 1 ? '' : 's'}
            </p>
            <p className="mt-0.5 text-sm text-zinc-600">
              Message any of them directly with questions about their courses.
            </p>
          </div>
          <ButtonLink to="/learn/instructors" variant="secondary" size="sm">
            My instructors
          </ButtonLink>
        </div>
      )}
    </>
  )
}
