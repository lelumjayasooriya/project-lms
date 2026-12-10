import { useState, type FormEvent } from 'react'
import type { Enrollment } from '../../lib/types'
import { grantAccess, listAllEnrollments, revokeAccess } from '../../services/enrollments'
import { listAllCourses } from '../../services/courses'
import { listUsersByRole } from '../../services/users'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useRows } from '../../lib/useRows'
import { formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { CourseSelect } from '../../components/course/CourseSelect'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Progress,
  Select,
} from '../../components/ui'

const loadEnrollments = async () =>
  (await listAllEnrollments()).sort((a, b) => b.createdAt - a.createdAt)
const loadStudents = () => listUsersByRole('student')

export default function AdminEnrollments() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [enrollments, setEnrollments] = useRows(loadEnrollments)
  const [students] = useRows(loadStudents)
  const [courses] = useRows(listAllCourses)
  const [studentId, setStudentId] = useState('')
  const [courseId, setCourseId] = useState('')
  const [search, setSearch] = useState('')
  const [revoking, setRevoking] = useState<Enrollment | null>(null)
  const [busy, setBusy] = useState(false)

  if (!enrollments || !students || !courses) return <PageLoader />

  const term = search.trim().toLowerCase()
  const shown = enrollments.filter((e) =>
    `${e.studentName} ${e.courseTitle} ${e.instructorName}`.toLowerCase().includes(term),
  )

  async function grant(e: FormEvent) {
    e.preventDefault()
    const student = students?.find((s) => s.id === studentId)
    const course = courses?.find((c) => c.id === courseId)
    if (!user || !student || !course) return
    setBusy(true)
    try {
      await grantAccess(student, course, user.id)
      setEnrollments(await loadEnrollments())
      toast(`${student.name} now has ${course.title}.`, 'success')
    } catch {
      toast('Could not grant access.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function revoke(enrollment: Enrollment) {
    setBusy(true)
    try {
      await revokeAccess(enrollment)
      setEnrollments((prev) => prev?.filter((x) => x.id !== enrollment.id) ?? null)
      toast('Access removed.', 'success')
    } catch {
      toast('Could not remove access.', 'error')
    } finally {
      setBusy(false)
      setRevoking(null)
    }
  }

  return (
    <>
      <PageHeader title="Enrollments" description="Who can open which course." />

      <Card className="mb-7">
        <form onSubmit={grant} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Student" htmlFor="grant-student" required>
            <Select
              id="grant-student"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              required
            >
              <option value="">Choose a student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.email})
                </option>
              ))}
            </Select>
          </Field>
          <CourseSelect courses={courses} value={courseId} onChange={setCourseId} />
          <Button type="submit" loading={busy}>
            Give access
          </Button>
        </form>
      </Card>

      <div className="mb-5">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search students, courses or instructors"
          aria-label="Search enrollments"
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState icon="users" title="No enrollments found" />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {shown.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">{e.studentName}</p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {e.courseTitle} · {formatDate(e.createdAt)}
                  </p>
                </div>
                <Badge tone="outline">
                  {e.scope === 'full' ? 'Full course' : `${e.lectureIds.length} lectures`}
                </Badge>
                <Progress value={e.progress} size="sm" showLabel className="w-32" />
                <Button size="sm" variant="ghost" onClick={() => setRevoking(e)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal open={revoking !== null} onClose={() => setRevoking(null)} title="Remove access?">
        <p className="text-sm text-zinc-600">
          <strong className="text-ink">{revoking?.studentName}</strong> will lose{' '}
          {revoking?.courseTitle} and their progress in it. Refund a paid order from Transactions
          instead.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRevoking(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={() => revoking && revoke(revoking)}
          >
            Remove access
          </Button>
        </div>
      </Modal>
    </>
  )
}
