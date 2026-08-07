import { useState } from 'react'
import { motion } from 'motion/react'
import type { Review } from '../../lib/types'
import { summarise } from '../../services/reviews'
import { formatRelative } from '../../lib/utils'
import { Avatar, Button, EmptyState, StarPicker, Stars, Textarea } from '../ui'

export function RatingBreakdown({ reviews }: { reviews: Review[] }) {
  const { average, count, buckets, percentages } = summarise(reviews)

  return (
    <div className="grid gap-8 sm:grid-cols-[auto_1fr] sm:items-center">
      <div className="text-center sm:text-left">
        <p className="text-5xl font-extrabold text-ink tabular-nums">{average.toFixed(1)}</p>
        <Stars rating={average} size={18} className="mt-2 justify-center sm:justify-start" />
        <p className="mt-1.5 text-sm text-zinc-500">
          {count} review{count === 1 ? '' : 's'}
        </p>
      </div>

      <div className="space-y-1.5">
        {[5, 4, 3, 2, 1].map((star) => {
          const i = star - 1
          return (
            <div key={star} className="flex items-center gap-3">
              <span className="w-11 shrink-0 text-xs font-medium text-zinc-600">{star} star</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-sunk">
                <motion.div
                  className="h-full rounded-full bg-brand"
                  initial={{ width: 0 }}
                  whileInView={{ width: `${percentages[i]}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              <span className="w-12 shrink-0 text-right text-xs tabular-nums text-zinc-500">
                {percentages[i]}%
              </span>
              <span className="w-8 shrink-0 text-right text-xs tabular-nums text-zinc-400">
                {buckets[i]}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ReviewList({
  reviews,
  emptyMessage = 'No reviews yet.',
  canReply,
  onReply,
}: {
  reviews: Review[]
  emptyMessage?: string
  canReply?: boolean
  onReply?: (review: Review, text: string) => Promise<void>
}) {
  const visible = reviews.filter((r) => !r.hidden)

  if (!visible.length) {
    return <EmptyState icon="star" title={emptyMessage} description="Reviews appear here once students share their experience." />
  }

  return (
    <ul className="space-y-5">
      {visible.map((r) => (
        <ReviewItem key={r.id} review={r} canReply={canReply} onReply={onReply} />
      ))}
    </ul>
  )
}

function ReviewItem({
  review,
  canReply,
  onReply,
}: {
  review: Review
  canReply?: boolean
  onReply?: (review: Review, text: string) => Promise<void>
}) {
  const [replying, setReplying] = useState(false)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!text.trim() || !onReply) return
    setSaving(true)
    try {
      await onReply(review, text.trim())
      setReplying(false)
      setText('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="border-b border-zinc-200 pb-5 last:border-0">
      <div className="flex gap-3.5">
        <Avatar name={review.studentName} src={review.studentAvatar} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-ink">{review.studentName}</p>
            <span className="text-xs text-zinc-400">{formatRelative(review.createdAt)}</span>
          </div>
          <Stars rating={review.rating} className="mt-1" />
          <p className="mt-2 text-sm leading-relaxed text-zinc-700">{review.comment}</p>

          {review.reply && (
            <div className="mt-3 rounded-xl border-l-2 border-brand bg-paper-soft px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wide text-brand">
                Instructor response
              </p>
              <p className="mt-1.5 text-sm text-zinc-700">{review.reply}</p>
            </div>
          )}

          {canReply && !review.reply && (
            <div className="mt-3">
              {replying ? (
                <div className="space-y-2.5">
                  <Textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Write a public response…"
                    rows={3}
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={submit} loading={saving} disabled={!text.trim()}>
                      Post response
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setReplying(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setReplying(true)}
                  className="text-sm font-semibold text-brand hover:underline"
                >
                  Reply to this review
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

export function ReviewForm({
  title,
  onSubmit,
  existing,
}: {
  title: string
  onSubmit: (rating: number, comment: string) => Promise<void>
  existing?: Review
}) {
  const [rating, setRating] = useState(existing?.rating ?? 0)
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [saving, setSaving] = useState(false)

  if (existing) {
    return (
      <div className="rounded-card border border-zinc-200 bg-paper-soft p-5">
        <p className="text-sm font-semibold text-ink">You already reviewed this</p>
        <Stars rating={existing.rating} className="mt-1.5" />
        <p className="mt-2 text-sm text-zinc-600">{existing.comment}</p>
      </div>
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!rating) return
    setSaving(true)
    try {
      await onSubmit(rating, comment.trim())
      setRating(0)
      setComment('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-card border border-zinc-200 bg-white p-5 shadow-soft">
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <div className="mt-3">
        <StarPicker value={rating} onChange={setRating} />
      </div>
      <Textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="What stood out? What could be better?"
        rows={4}
        className="mt-3"
      />
      <Button type="submit" className="mt-3" loading={saving} disabled={!rating}>
        Submit review
      </Button>
    </form>
  )
}
