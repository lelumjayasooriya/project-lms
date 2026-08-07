import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Course } from '../../lib/types'
import { deleteCourse, listCoursesByInstructor, updateCourse } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cldThumb } from '../../lib/cloudinary'
import {
  averageRating,
  formatDuration,
  formatMoney,
  lectureCount,
  totalDuration,
} from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Modal,
  PageLoader,
  Stars,
  Tabs,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function InstructorCourses() {
  const { user, settings } = useAuth()
  const { toast } = useToast()
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [deleting, setDeleting] = useState<Course | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    let alive = true
    listCoursesByInstructor(user.id)
      .catch(() => [] as Course[])
      .then((list) => alive && setCourses(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  const published = courses.filter((c) => c.status === 'published')
  const drafts = courses.filter((c) => c.status === 'draft')
  const shown = tab === 'published' ? published : tab === 'draft' ? drafts : courses

  async function togglePublish(course: Course) {
    if (user?.status === 'pending' && course.status === 'draft') {
      return toast('Your instructor account is still awaiting approval.', 'info')
    }
    const next = course.status === 'published' ? 'draft' : 'published'
    try {
      await updateCourse(course.id, { status: next })
      setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, status: next } : c)))
      toast(next === 'published' ? 'Course published.' : 'Course unpublished.', 'success')
    } catch {
      toast('Could not update the course.', 'error')
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setBusy(true)
    try {
      await deleteCourse(deleting.id)
      setCourses((prev) => prev.filter((c) => c.id !== deleting.id))
      toast('Course deleted.', 'success')
      setDeleting(null)
    } catch {
      toast('Could not delete the course.', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="My courses"
        description="Create, edit and publish. Drafts stay private until you publish them."
        action={
          <ButtonLink to="/teach/courses/new" size="sm">
            <Icon name="plus" size={15} />
            New course
          </ButtonLink>
        }
      />

      <Tabs
        tabs={[
          { id: 'all', label: 'All', count: courses.length },
          { id: 'published', label: 'Published', count: published.length },
          { id: 'draft', label: 'Drafts', count: drafts.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="pt-6">
        {shown.length === 0 ? (
          <EmptyState
            icon="book"
            title={courses.length === 0 ? 'No courses yet' : 'Nothing here'}
            description="Build a curriculum, set your prices, and publish when you're ready."
            action={<ButtonLink to="/teach/courses/new">Create your first course</ButtonLink>}
          />
        ) : (
          <div className="space-y-4">
            {shown.map((course) => (
              <Card key={course.id} className="p-4 sm:p-4">
                <div className="flex flex-col gap-4 sm:flex-row">
                  <Link
                    to={`/teach/courses/${course.id}/edit`}
                    className="aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-paper-sunk sm:w-44"
                  >
                    {course.thumbnailUrl ? (
                      <img
                        src={cldThumb(course.thumbnailUrl, 400)}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center text-zinc-300">
                        <Icon name="image" size={26} />
                      </span>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={course.status === 'published' ? 'dark' : 'outline'}>
                        {course.status}
                      </Badge>
                      {course.moderation === 'hidden' && <Badge tone="brand">Hidden by admin</Badge>}
                      {course.featured && <Badge tone="muted">Featured</Badge>}
                    </div>

                    <Link
                      to={`/teach/courses/${course.id}/edit`}
                      className="mt-2 block text-base font-bold text-ink hover:text-brand"
                    >
                      {course.title}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 text-sm text-zinc-600">{course.subtitle}</p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-500">
                      <span>{lectureCount(course)} lectures</span>
                      <span>{formatDuration(totalDuration(course))}</span>
                      <span>{course.enrollmentCount} students</span>
                      <span>{course.views} views</span>
                      {course.ratingCount > 0 && (
                        <span className="flex items-center gap-1">
                          <Stars rating={averageRating(course)} size={11} />
                          {averageRating(course).toFixed(1)} ({course.ratingCount})
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      <span className="text-sm font-bold text-ink">
                        {course.price === 0 ? 'Free' : formatMoney(course.price, settings.currency)}
                      </span>
                      {course.pointsPrice !== null && (
                        <span className="flex items-center gap-1 text-xs font-bold text-brand">
                          <Icon name="gift" size={12} />
                          {course.pointsPrice} pts
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                    <ButtonLink
                      to={`/teach/courses/${course.id}/edit`}
                      variant="secondary"
                      size="sm"
                    >
                      <Icon name="edit" size={14} />
                      Edit
                    </ButtonLink>
                    <Button size="sm" variant="ghost" onClick={() => togglePublish(course)}>
                      {course.status === 'published' ? 'Unpublish' : 'Publish'}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setDeleting(course)}>
                      <Icon name="trash" size={14} />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete course">
        <p className="text-sm text-zinc-700">
          Delete <strong className="text-ink">{deleting?.title}</strong>? Students who already
          enrolled will lose access to it. This cannot be undone.
        </p>
        <div className="mt-6 flex gap-2.5">
          <Button variant="primary" onClick={confirmDelete} loading={busy}>
            Delete permanently
          </Button>
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  )
}
