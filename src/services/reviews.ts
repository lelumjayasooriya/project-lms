import { addDoc, deleteDoc, doc, increment, orderBy, query, updateDoc, where } from 'firebase/firestore'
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
  await addDoc(col(COLLECTIONS.reviews), { ...review, createdAt: Date.now() })

  if (review.target === 'course') {
    await updateDoc(doc(db, COLLECTIONS.courses, review.targetId), {
      ratingSum: increment(review.rating),
      ratingCount: increment(1),
    })
  }
}

export async function replyToReview(reviewId: string, reply: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reviews, reviewId), { reply, repliedAt: Date.now() })
}

export async function setReviewHidden(reviewId: string, hidden: boolean): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reviews, reviewId), { hidden })
}

export async function deleteReview(review: Review): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.reviews, review.id))

  if (review.target === 'course') {
    await updateDoc(doc(db, COLLECTIONS.courses, review.targetId), {
      ratingSum: increment(-review.rating),
      ratingCount: increment(-1),
    }).catch(() => {})
  }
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
