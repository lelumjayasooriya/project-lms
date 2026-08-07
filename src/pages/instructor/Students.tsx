import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Enrollment } from '../../lib/types'
import { listEnrollmentsForInstructor } from '../../services/enrollments'
import { getUser } from '../../services/users'
import { openConversation } from '../../services/messages'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Input,
  PageLoader,
  Progress,
  Select,
  Stat,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function InstructorStudents() {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [loading, setLoading] = useState(true)
  const [term, setTerm] = useState('')
  const [courseFilter, setCourseFilter] = useState('')

  useEffect(() => {
    if (!user) return
    let alive = true
    listEnrollmentsForInstructor(user.id)
      .catch(() => [] as Enrollment[])
      .then((list) => alive && setEnrollments(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  /** One card per student, with every course they bought from this instructor. */
  const students = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; avatar?: string; enrollments: Enrollment[] }
    >()
    for (const e of enrollments) {
      const entry = map.get(e.studentId) ?? {
        id: e.studentId,
        name: e.studentName,
        avatar: e.studentAvatar,
        enrollments: [],
      }
      entry.enrollments.push(e)
      map.set(e.studentId, entry)
    }
    return [...map.values()].sort((a, b) => b.enrollments.length - a.enrollments.length)
  }, [enrollments])

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const e of enrollments) map.set(e.courseId, e.courseTitle)
    return [...map.entries()]
  }, [enrollments])

  const filtered = useMemo(() => {
    const t = term.trim().toLowerCase()
    return students.filter((s) => {
      if (t && !s.name.toLowerCase().includes(t)) return false
      if (courseFilter && !s.enrollments.some((e) => e.courseId === courseFilter)) return false
      return true
    })
  }, [students, term, courseFilter])

  const completions = enrollments.filter((e) => e.progress === 100).length

  async function message(studentId: string) {
    if (!user) return
    try {
      const profile = await getUser(studentId)
      if (!profile) return toast('Could not load that student.', 'error')
      const id = await openConversation(user, profile)
      navigate(`/messages/${id}`)
    } catch {
      toast('Could not open the conversation.', 'error')
    }
  }

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="My students"
        description="Everyone assigned to you. Students are assigned automatically when they buy your courses."
      />

      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <Stat label="Students" value={students.length} sub="assigned to you" />
        <Stat label="Enrollments" value={enrollments.length} sub="across all courses" />
        <Stat
          label="Completions"
          value={completions}
          sub={
            enrollments.length
              ? `${Math.round((completions / enrollments.length) * 100)}% completion rate`
              : 'no data yet'
          }
          accent
        />
      </div>

      {students.length > 0 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <Input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search students…"
              aria-label="Search students"
              className="pl-10"
            />
          </div>

          <Select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filter by course"
          >
            <option value="">All courses</option>
            {courseOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </Select>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon="users"
          title={students.length === 0 ? 'No students yet' : 'No students match'}
          description={
            students.length === 0
              ? 'Publish a course — students are assigned to you the moment they buy.'
              : 'Try a different search or clear the course filter.'
          }
          action={
            students.length === 0 ? <ButtonLink to="/teach/courses/new">Create a course</ButtonLink> : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((student) => (
            <Card key={student.id}>
              <div className="flex flex-wrap items-start gap-4">
                <Avatar name={student.name} src={student.avatar} size={52} />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-bold text-ink">{student.name}</h3>
                    <Badge tone="neutral">
                      {student.enrollments.length} course
                      {student.enrollments.length === 1 ? '' : 's'}
                    </Badge>
                  </div>

                  <ul className="mt-3.5 space-y-3">
                    {student.enrollments.map((e) => (
                      <li key={e.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-ink">{e.courseTitle}</span>
                          <span className="flex items-center gap-2 text-xs text-zinc-500">
                            {e.scope === 'partial' && (
                              <Badge tone="outline">{e.lectureIds.length} lectures</Badge>
                            )}
                            {e.progress === 100 && <Badge tone="muted">Completed</Badge>}
                            <span>Joined {formatDate(e.createdAt)}</span>
                          </span>
                        </div>
                        <Progress value={e.progress} showLabel size="sm" className="mt-1.5" />
                      </li>
                    ))}
                  </ul>
                </div>

                <Button size="sm" variant="secondary" onClick={() => message(student.id)}>
                  <Icon name="chat" size={15} />
                  Message
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
