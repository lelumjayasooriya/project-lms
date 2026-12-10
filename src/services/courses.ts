import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Course, LectureContent, Level } from '../lib/types'
import { chunk, col, fetchAll, fetchOne } from './db'
import { averageRating, isPointsRedeemable, mergeContent, splitContent } from '../lib/utils'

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
  // The rules only let strangers list published courses, so the query must ask
  // for exactly that.
  const courses = await fetchAll<Course>(
    query(
      col(COLLECTIONS.courses),
      where('instructorId', '==', instructorId),
      ...(onlyPublic
        ? [where('status', '==', 'published'), where('moderation', '==', 'approved')]
        : []),
    ),
  )
  return courses.sort((a, b) => b.createdAt - a.createdAt)
}

export async function listCoursesByIds(ids: string[]): Promise<Course[]> {
  // One read each rather than an `in` query: a single course that has since been
  // hidden or deleted would make the rules reject the whole query.
  const courses = await Promise.all([...new Set(ids)].map((id) => getCourse(id).catch(() => null)))
  return courses.filter((c): c is Course => c !== null)
}

export async function listFeatured(max = 8): Promise<Course[]> {
  const featured = await fetchAll<Course>(
    query(
      col(COLLECTIONS.courses),
      where('status', '==', 'published'),
      where('moderation', '==', 'approved'),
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

const contentOf = (courseId: string) =>
  collection(db, COLLECTIONS.courses, courseId, 'content')

/** The locked part of one lecture. Rejects unless the viewer has bought it. */
export function getLectureContent(courseId: string, lectureId: string) {
  return fetchOne<LectureContent>(`${COLLECTIONS.courses}/${courseId}/content`, lectureId)
}

/** A course with its paid content folded back in, for its instructor to edit. */
export async function getCourseForEditing(id: string): Promise<Course | null> {
  const course = await getCourse(id)
  if (!course) return null
  const rows = await fetchAll<LectureContent & { id: string }>(query(contentOf(id)))
  // `id` is the lecture's own id, so merging it back is harmless.
  const content = Object.fromEntries(rows.map((row) => [row.id, row]))
  return { ...course, sections: mergeContent(course.sections, content) }
}

/**
 * Writes a course from the builder and returns its id. Paid content goes to
 * the protected subcollection in the same batch as the public document.
 */
export async function saveCourse(course: Course): Promise<string> {
  const ref = course.id ? doc(db, COLLECTIONS.courses, course.id) : doc(col(COLLECTIONS.courses))
  const { id, instructorId, moderation, featured, ...edits } = course
  const { ratingSum, ratingCount, enrollmentCount, views, ...body } = edits
  const { sections, content } = splitContent(body.sections)
  const batch = writeBatch(db)

  if (id) {
    // The fields left out belong to the admin or to live counters: what the
    // builder loaded may be stale by now, and the rules refuse the write.
    batch.update(ref, { ...body, sections })
    const saved = await fetchAll<{ id: string }>(query(contentOf(id)))
    for (const row of saved) {
      if (!content[row.id]) batch.delete(doc(contentOf(id), row.id))
    }
  } else {
    batch.set(ref, {
      ...body,
      sections,
      instructorId,
      moderation,
      featured,
      ratingSum,
      ratingCount,
      enrollmentCount,
      views,
    })
  }

  for (const [lectureId, data] of Object.entries(content)) {
    batch.set(doc(contentOf(ref.id), lectureId), data)
  }
  await batch.commit()
  return ref.id
}

export async function updateCourse(id: string, patch: Partial<Course>): Promise<void> {
  const { id: _drop, ...body } = patch as Course
  await updateDoc(doc(db, COLLECTIONS.courses, id), { ...body, updatedAt: Date.now() })
}

export async function deleteCourse(id: string): Promise<void> {
  // Content first: once the course is gone nobody owns it, so nobody may delete it.
  const rows = await fetchAll<{ id: string }>(query(contentOf(id)))
  for (const part of chunk(rows, 400)) {
    const batch = writeBatch(db)
    part.forEach((row) => batch.delete(doc(contentOf(id), row.id)))
    await batch.commit()
  }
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
