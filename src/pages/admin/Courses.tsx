import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Course } from '../../lib/types'
import { deleteCourse, listAllCourses, updateCourse } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { CATEGORIES } from '../../lib/constants'
import {
  averageRating,
  formatDate,
  formatDuration,
  formatMoney,
  lectureCount,
  totalDuration,
} from '../../lib/utils'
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
  Select,
  Stars,
  Stat,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

type StatusFilter = '' | 'published' | 'draft' | 'hidden' | 'featured'

export default function AdminCourses() {
  const { settings } = useAuth()
  const { toast } = useToast()
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('')
  const [category, setCategory] = useState('')
  const [busyId, setBusyId] = useState('')
  const [removeTarget, setRemoveTarget] = useState<Course | null>(null)

  useEffect(() => {
    let alive = true
    listAllCourses()
      .catch(() => [] as Course[])
      .then((list) => alive && setCourses(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const counts = useMemo(
    () => ({
      total: courses.length,
      published: courses.filter((c) => c.status === 'published').length,
      hidden: courses.filter((c) => c.moderation === 'hidden').length,
      featured: courses.filter((c) => c.featured).length,
    }),
    [courses],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return courses.filter((c) => {
      if (term && !`${c.title} ${c.instructorName} ${c.category}`.toLowerCase().includes(term)) {
        return false
      }
      if (category && c.category !== category) return false
      if (status === 'published' && c.status !== 'published') return false
      if (status === 'draft' && c.status !== 'draft') return false
      if (status === 'hidden' && c.moderation !== 'hidden') return false
      if (status === 'featured' && !c.featured) return false
      return true
    })
  }, [courses, search, status, category])

  /** Writes one field and mirrors it locally so the row reflects it instantly. */
  async function patch(course: Course, body: Partial<Course>, message: string) {
    setBusyId(course.id)
    try {
      await updateCourse(course.id, body)
      setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, ...body } : c)))
      toast(message, 'success')
    } catch {
      toast('Could not update that course.', 'error')
    } finally {
      setBusyId('')
    }
  }

  async function remove(course: Course) {
    setBusyId(course.id)
    try {
      await deleteCourse(course.id)
      setCourses((prev) => prev.filter((c) => c.id !== course.id))
      toast(`${course.title} was deleted`, 'success')
    } catch {
      toast('Could not delete that course.', 'error')
    } finally {
      setBusyId('')
      setRemoveTarget(null)
    }
  }

  if (loading) return <PageLoader label="Loading courses" />

  return (
    <>
      <PageHeader
        title="Courses"
        description="Moderate the catalog, feature standout courses, and remove violations."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="All courses" value={counts.total} />
        <Stat label="Published" value={counts.published} sub="live in the catalog" />
        <Stat
          label="Hidden"
          value={counts.hidden}
          sub={counts.hidden ? 'removed from the catalog' : 'nothing hidden'}
          accent={counts.hidden > 0}
        />
        <Stat label="Featured" value={counts.featured} sub="on the home page" />
      </div>

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Search" htmlFor="course-search">
            <Input
              id="course-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, instructor, or category"
            />
          </Field>
          <Field label="Show" htmlFor="course-status">
            <Select
              id="course-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
            >
              <option value="">Everything</option>
              <option value="published">Published</option>
              <option value="draft">Drafts</option>
              <option value="hidden">Hidden</option>
              <option value="featured">Featured</option>
            </Select>
          </Field>
          <Field label="Category" htmlFor="course-category">
            <Select
              id="course-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon="book"
          title="No courses match those filters"
          description="Try a different search term or clear the filters."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((c) => {
            const busy = busyId === c.id
            return (
              <Card key={c.id} className="p-4 sm:p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <img
                    src={c.thumbnailUrl}
                    alt=""
                    loading="lazy"
                    className="h-20 w-32 shrink-0 rounded-xl bg-paper-sunk object-cover"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/courses/${c.id}`}
                        className="text-sm font-bold text-ink hover:text-brand"
                      >
                        {c.title}
                      </Link>
                      <Badge tone={c.status === 'published' ? 'neutral' : 'outline'}>
                        {c.status}
                      </Badge>
                      {c.moderation === 'hidden' && <Badge tone="brand">Hidden</Badge>}
                      {c.featured && <Badge tone="dark">Featured</Badge>}
                    </div>

                    <p className="mt-1 line-clamp-1 text-xs text-zinc-600">{c.subtitle}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                      <Link
                        to={`/instructors/${c.instructorId}`}
                        className="font-semibold text-ink-muted hover:text-brand"
                      >
                        {c.instructorName}
                      </Link>
                      <span>{c.category}</span>
                      <span className="capitalize">{c.level}</span>
                      <span>{lectureCount(c)} lectures</span>
                      <span>{formatDuration(totalDuration(c))}</span>
                      <span>{c.enrollmentCount} enrolled</span>
                      <span>{c.views} views</span>
                      {c.ratingCount > 0 && (
                        <span className="flex items-center gap-1">
                          <Stars rating={averageRating(c)} size={11} />
                          {averageRating(c).toFixed(1)} ({c.ratingCount})
                        </span>
                      )}
                      <span>Created {formatDate(c.createdAt)}</span>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums text-ink">
                      {c.price === 0 ? 'Free' : formatMoney(c.price, settings.currency)}
                    </p>
                    {c.pointsPrice !== null && (
                      <p className="text-xs font-semibold text-brand tabular-nums">
                        or {c.pointsPrice} pts
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3.5">
                  <Button
                    size="sm"
                    variant={c.moderation === 'hidden' ? 'primary' : 'secondary'}
                    loading={busy}
                    onClick={() =>
                      patch(
                        c,
                        { moderation: c.moderation === 'hidden' ? 'approved' : 'hidden' },
                        c.moderation === 'hidden'
                          ? `${c.title} is visible again`
                          : `${c.title} is hidden from the catalog`,
                      )
                    }
                  >
                    <Icon name={c.moderation === 'hidden' ? 'eye' : 'eyeOff'} size={14} />
                    {c.moderation === 'hidden' ? 'Unhide' : 'Hide'}
                  </Button>

                  <Button
                    size="sm"
                    variant={c.featured ? 'dark' : 'secondary'}
                    loading={busy}
                    onClick={() =>
                      patch(
                        c,
                        { featured: !c.featured },
                        c.featured
                          ? `${c.title} is no longer featured`
                          : `${c.title} is featured on the home page`,
                      )
                    }
                  >
                    <Icon name="star" size={14} filled={c.featured} />
                    {c.featured ? 'Unfeature' : 'Feature'}
                  </Button>

                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy}
                    onClick={() =>
                      patch(
                        c,
                        { status: c.status === 'published' ? 'draft' : 'published' },
                        c.status === 'published'
                          ? `${c.title} was unpublished`
                          : `${c.title} is now published`,
                      )
                    }
                  >
                    <Icon name={c.status === 'published' ? 'lock' : 'check'} size={14} />
                    {c.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>

                  <div className="flex-1" />

                  <Button size="sm" variant="danger" onClick={() => setRemoveTarget(c)}>
                    <Icon name="trash" size={14} />
                    Delete
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Delete this course?"
      >
        <p className="text-sm text-zinc-600">
          <span className="font-semibold text-ink">{removeTarget?.title}</span> will be removed
          permanently. Students who already bought it will lose access to its lectures.
        </p>
        <p className="mt-3 rounded-xl bg-brand-tint px-4 py-3 text-xs font-medium text-brand">
          Hiding the course instead keeps it out of the catalog without breaking existing
          enrollments.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busyId === removeTarget?.id}
            onClick={() => removeTarget && remove(removeTarget)}
          >
            Delete permanently
          </Button>
        </div>
      </Modal>
    </>
  )
}
