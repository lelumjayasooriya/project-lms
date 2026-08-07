import {
  addDoc,
  deleteDoc,
  doc,
  documentId,
  increment,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Course, Level } from '../lib/types'
import { chunk, col, fetchAll, fetchOne } from './db'
import { averageRating, isPointsRedeemable } from '../lib/utils'

export type SortKey = 'popular' | 'newest' | 'rating' | 'price-asc' | 'price-desc'

export interface CatalogFilters {
  search?: string
  category?: string
  level?: Level | ''
  minRating?: number
  /** 'free' includes courses whose entire curriculum is free. */
  pricing?: '' | 'free' | 'paid' | 'points'
  sort?: SortKey
}

export function getCourse(id: string) {
  return fetchOne<Course>(COLLECTIONS.courses, id)
}

/**
 * Loads every publicly visible course. The catalog then filters and sorts in
 * memory — Firestore cannot combine full-text search with range filters, and
 * the dataset is small enough that a single read beats a dozen index-bound
 * queries.
 */
export async function listPublicCourses(): Promise<Course[]> {
  return fetchAll<Course>(
    query(
      col(COLLECTIONS.courses),
      where('status', '==', 'published'),
      where('moderation', '==', 'approved'),
    ),
  )
}

export async function listAllCourses(): Promise<Course[]> {
  return fetchAll<Course>(query(col(COLLECTIONS.courses), orderBy('createdAt', 'desc')))
}

export async function listCoursesByInstructor(
  instructorId: string,
  onlyPublic = false,
): Promise<Course[]> {
  const courses = await fetchAll<Course>(
    query(col(COLLECTIONS.courses), where('instructorId', '==', instructorId)),
  )
  const visible = onlyPublic
    ? courses.filter((c) => c.status === 'published' && c.moderation === 'approved')
    : courses
  return visible.sort((a, b) => b.createdAt - a.createdAt)
}

export async function listCoursesByIds(ids: string[]): Promise<Course[]> {
  if (!ids.length) return []
  const groups = await Promise.all(
    chunk([...new Set(ids)]).map((part) =>
      fetchAll<Course>(query(col(COLLECTIONS.courses), where(documentId(), 'in', part))),
    ),
  )
  return groups.flat()
}

export async function listFeatured(max = 8): Promise<Course[]> {
  const featured = await fetchAll<Course>(
    query(
      col(COLLECTIONS.courses),
      where('status', '==', 'published'),
      where('featured', '==', true),
      limit(max),
    ),
  )
  if (featured.length >= max) return featured

  // Backfill with the most popular published courses so the shelf is never thin.
  const rest = (await listPublicCourses())
    .filter((c) => !featured.some((f) => f.id === c.id))
    .sort((a, b) => b.enrollmentCount - a.enrollmentCount)

  return [...featured, ...rest].slice(0, max)
}

export function applyFilters(courses: Course[], f: CatalogFilters): Course[] {
  const term = f.search?.trim().toLowerCase() ?? ''

  let out = courses.filter((c) => {
    if (term) {
      const haystack = [c.title, c.subtitle, c.category, c.instructorName, ...(c.tags ?? [])]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    if (f.category && c.category !== f.category) return false
    if (f.level && c.level !== f.level) return false
    if (f.minRating && averageRating(c) < f.minRating) return false

    if (f.pricing === 'free' && c.price !== 0) return false
    if (f.pricing === 'paid' && c.price === 0) return false
    if (f.pricing === 'points' && !isPointsRedeemable(c)) return false

    return true
  })

  const sort = f.sort ?? 'popular'
  out = [...out].sort((a, b) => {
    switch (sort) {
      case 'newest':
        return b.createdAt - a.createdAt
      case 'rating':
        return averageRating(b) - averageRating(a) || b.ratingCount - a.ratingCount
      case 'price-asc':
        return a.price - b.price
      case 'price-desc':
        return b.price - a.price
      default:
        return b.enrollmentCount - a.enrollmentCount || b.views - a.views
    }
  })

  return out
}

export async function createCourse(course: Omit<Course, 'id'>): Promise<string> {
  const ref = await addDoc(col(COLLECTIONS.courses), course)
  return ref.id
}

export async function updateCourse(id: string, patch: Partial<Course>): Promise<void> {
  const { id: _drop, ...body } = patch as Course
  await updateDoc(doc(db, COLLECTIONS.courses, id), { ...body, updatedAt: Date.now() })
}

export async function deleteCourse(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.courses, id))
}

/** Fire-and-forget: a failed view count must never break the page. */
export function bumpViews(id: string): void {
  updateDoc(doc(db, COLLECTIONS.courses, id), { views: increment(1) }).catch(() => {})
}

export function relatedCourses(all: Course[], course: Course, max = 4): Course[] {
  return all
    .filter((c) => c.id !== course.id)
    .map((c) => {
      let score = 0
      if (c.category === course.category) score += 3
      if (c.instructorId === course.instructorId) score += 2
      score += (c.tags ?? []).filter((t) => (course.tags ?? []).includes(t)).length
      return { c, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.c.enrollmentCount - a.c.enrollmentCount)
    .slice(0, max)
    .map((x) => x.c)
}

/** Search suggestions for the catalog's autocomplete. */
export function suggest(courses: Course[], term: string, max = 6) {
  const t = term.trim().toLowerCase()
  if (!t) return []
  return courses
    .filter((c) => `${c.title} ${c.subtitle} ${c.category}`.toLowerCase().includes(t))
    .slice(0, max)
}
