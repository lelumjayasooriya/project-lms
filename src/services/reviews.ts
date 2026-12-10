import { deleteDoc, doc, increment, orderBy, query, updateDoc, where, writeBatch } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Review } from '../lib/types'
import { col, fetchAll } from './db'

export function listReviewsForTarget(target: 'course' | 'instructor', targetId: string) {
  return fetchAll<Review>(
    query(
      col(COLLECTIONS.reviews),
      where('target', '==', target),
      where('targetId', '==', targetId),
      orderBy('createdAt', 'desc'),
    ),
  )
}

export function listReviewsForInstructor(instructorId: string) {
  return fetchAll<Review>(
    query(col(COLLECTIONS.reviews), where('instructorId', '==', instructorId)),
  )
}

export function listReviewsByStudent(studentId: string) {
  return fetchAll<Review>(query(col(COLLECTIONS.reviews), where('studentId', '==', studentId)))
}

export function listAllReviews() {
  return fetchAll<Review>(query(col(COLLECTIONS.reviews), orderBy('createdAt', 'desc')))
}

/**
 * Writes a review and folds it into the course's denormalised rating totals in
 * the same call, so course cards never need to read the reviews collection.
 */
export async function submitReview(review: Omit<Review, 'id' | 'createdAt'>): Promise<void> {
  const batch = writeBatch(db)
  // The id holds each student to one review per target.
  batch.set(doc(db, COLLECTIONS.reviews, `${review.studentId}__${review.targetId}`), {
    ...review,
    createdAt: Date.now(),
  })

  if (review.target === 'course') {
    batch.update(doc(db, COLLECTIONS.courses, review.targetId), {
      ratingSum: increment(review.rating),
      ratingCount: increment(1),
    })
  }
  await batch.commit()
}

export async function replyToReview(reviewId: string, reply: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reviews, reviewId), { reply, repliedAt: Date.now() })
}

/** Recounts a course's rating from its visible reviews, after moderation changed them. */
async function syncCourseRating(review: Review): Promise<void> {
  if (review.target !== 'course') return
  const visible = (await listReviewsForTarget('course', review.targetId)).filter((r) => !r.hidden)
  await updateDoc(doc(db, COLLECTIONS.courses, review.targetId), {
    ratingSum: visible.reduce((sum, r) => sum + r.rating, 0),
    ratingCount: visible.length,
  }).catch(() => {}) // The course itself may be gone.
}

export async function setReviewHidden(review: Review, hidden: boolean): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reviews, review.id), { hidden })
  await syncCourseRating(review)
}

export async function deleteReview(review: Review): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.reviews, review.id))
  await syncCourseRating(review)
}

export interface RatingSummary {
  average: number
  count: number
  /** Index 0 is one star, index 4 is five stars. */
  buckets: number[]
  percentages: number[]
}

export function summarise(reviews: Review[]): RatingSummary {
  const visible = reviews.filter((r) => !r.hidden)
  const buckets = [0, 0, 0, 0, 0]
  for (const r of visible) {
    const i = Math.min(4, Math.max(0, Math.round(r.rating) - 1))
    buckets[i] += 1
  }
  const count = visible.length
  const sum = visible.reduce((s, r) => s + r.rating, 0)
  return {
    average: count ? sum / count : 0,
    count,
    buckets,
    percentages: buckets.map((b) => (count ? Math.round((b / count) * 100) : 0)),
  }
}
