import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Review } from '../../lib/types'
import { deleteReview, listAllReviews, setReviewHidden, summarise } from '../../services/reviews'
import { useToast } from '../../context/ToastContext'
import { cn, formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import {
  Avatar,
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
  Tabs,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

type Visibility = 'all' | 'visible' | 'hidden'

export default function AdminReviews() {
  const { toast } = useToast()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'all' | 'course' | 'instructor'>('all')
  const [visibility, setVisibility] = useState<Visibility>('all')
  const [minRating, setMinRating] = useState('')
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState('')
  const [removeTarget, setRemoveTarget] = useState<Review | null>(null)

  useEffect(() => {
    let alive = true
    listAllReviews()
      .catch(() => [] as Review[])
      .then((list) => alive && setReviews(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const summary = useMemo(() => summarise(reviews), [reviews])
  const hiddenCount = reviews.filter((r) => r.hidden).length

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const floor = Number(minRating) || 0
    return reviews.filter((r) => {
      if (tab !== 'all' && r.target !== tab) return false
      if (visibility === 'visible' && r.hidden) return false
      if (visibility === 'hidden' && !r.hidden) return false
      if (floor && r.rating < floor) return false
      if (term && !`${r.studentName} ${r.targetTitle} ${r.comment}`.toLowerCase().includes(term)) {
        return false
      }
      return true
    })
  }, [reviews, tab, visibility, minRating, search])

  async function toggleHidden(review: Review) {
    setBusyId(review.id)
    try {
      await setReviewHidden(review.id, !review.hidden)
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, hidden: !review.hidden } : r)),
      )
      toast(review.hidden ? 'Review is visible again' : 'Review is hidden', 'success')
    } catch {
      toast('Could not update that review.', 'error')
    } finally {
      setBusyId('')
    }
  }

  async function remove(review: Review) {
    setBusyId(review.id)
    try {
      await deleteReview(review)
      setReviews((prev) => prev.filter((r) => r.id !== review.id))
      toast('Review deleted', 'success')
    } catch {
      toast('Could not delete that review.', 'error')
    } finally {
      setBusyId('')
      setRemoveTarget(null)
    }
  }

  if (loading) return <PageLoader label="Loading reviews" />

  return (
    <>
      <PageHeader
        title="Reviews"
        description="Moderate feedback left on courses and instructors."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Average rating"
          value={summary.count ? summary.average.toFixed(1) : '—'}
          sub={`${summary.count} visible reviews`}
          accent
        />
        <Stat label="All reviews" value={reviews.length} />
        <Stat
          label="Hidden"
          value={hiddenCount}
          sub={hiddenCount ? 'excluded from averages' : 'nothing hidden'}
        />
        <Stat
          label="Awaiting reply"
          value={reviews.filter((r) => !r.reply && !r.hidden).length}
          sub="instructor has not responded"
        />
      </div>

      {/* Rating distribution */}
      <Card className="mb-6">
        <h2 className="mb-4 text-lg font-bold text-ink">Rating distribution</h2>
        <div className="space-y-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const index = star - 1
            return (
              <div key={star} className="flex items-center gap-3">
                <span className="flex w-12 shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-ink-muted">
                  {star}
                  <Icon name="star" size={12} filled className="text-brand" />
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-sunk">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-500"
                    style={{ width: `${summary.percentages[index]}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-xs tabular-nums text-zinc-500">
                  {summary.buckets[index]} · {summary.percentages[index]}%
                </span>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="mb-5">
        <Tabs
          tabs={[
            { id: 'all', label: 'All', count: reviews.length },
            {
              id: 'course',
              label: 'Course reviews',
              count: reviews.filter((r) => r.target === 'course').length,
            },
            {
              id: 'instructor',
              label: 'Instructor reviews',
              count: reviews.filter((r) => r.target === 'instructor').length,
            },
          ]}
          active={tab}
          onChange={(id) => setTab(id as typeof tab)}
        />
      </div>

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Search" htmlFor="review-search">
            <Input
              id="review-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Student, course, or comment text"
            />
          </Field>
          <Field label="Visibility" htmlFor="review-visibility">
            <Select
              id="review-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as Visibility)}
            >
              <option value="all">All reviews</option>
              <option value="visible">Visible only</option>
              <option value="hidden">Hidden only</option>
            </Select>
          </Field>
          <Field label="Minimum rating" htmlFor="review-rating">
            <Select
              id="review-rating"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
            >
              <option value="">Any rating</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} star{n > 1 ? 's' : ''} and up
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon="star"
          title="No reviews match those filters"
          description="Try clearing the search or widening the rating filter."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((r) => (
            <Card key={r.id} className={cn('p-4 sm:p-5', r.hidden && 'bg-paper-soft')}>
              <div className="flex flex-wrap items-start gap-3">
                <Avatar name={r.studentName} src={r.studentAvatar} size={40} />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink">{r.studentName}</p>
                    <Stars rating={r.rating} size={13} />
                    <Badge tone="outline" className="capitalize">
                      {r.target}
                    </Badge>
                    {r.hidden && <Badge tone="brand">Hidden</Badge>}
                  </div>

                  <p className="mt-1 text-xs text-zinc-500">
                    on{' '}
                    <Link
                      to={
                        r.target === 'course'
                          ? `/courses/${r.targetId}`
                          : `/instructors/${r.targetId}`
                      }
                      className="font-semibold text-ink-muted hover:text-brand"
                    >
                      {r.targetTitle}
                    </Link>{' '}
                    · {formatDate(r.createdAt)}
                  </p>

                  <p className="mt-2.5 whitespace-pre-wrap text-sm text-zinc-700">{r.comment}</p>

                  {r.reply && (
                    <div className="mt-3 rounded-xl border-l-2 border-brand bg-paper-sunk px-4 py-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-brand">
                        Instructor reply
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">{r.reply}</p>
                      {r.repliedAt && (
                        <p className="mt-1 text-xs text-zinc-400">{formatDate(r.repliedAt)}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3.5">
                <Button
                  size="sm"
                  variant={r.hidden ? 'primary' : 'secondary'}
                  loading={busyId === r.id}
                  onClick={() => toggleHidden(r)}
                >
                  <Icon name={r.hidden ? 'eye' : 'eyeOff'} size={14} />
                  {r.hidden ? 'Show review' : 'Hide review'}
                </Button>

                <div className="flex-1" />

                <Button size="sm" variant="danger" onClick={() => setRemoveTarget(r)}>
                  <Icon name="trash" size={14} />
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Delete this review?"
      >
        <p className="text-sm text-zinc-600">
          The review by{' '}
          <span className="font-semibold text-ink">{removeTarget?.studentName}</span> will be
          removed permanently
          {removeTarget?.target === 'course' &&
            ", and the course's rating average will be recalculated"}
          .
        </p>
        <p className="mt-3 rounded-xl bg-brand-tint px-4 py-3 text-xs font-medium text-brand">
          Hiding the review keeps it out of public view and out of the averages, and can be undone.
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
