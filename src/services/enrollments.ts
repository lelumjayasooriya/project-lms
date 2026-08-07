import {
  addDoc,
  arrayUnion,
  doc,
  getDocs,
  increment,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type {
  Course,
  Enrollment,
  PaymentMethod,
  PlatformSettings,
  Transaction,
  UserProfile,
} from '../lib/types'
import { col, fetchAll, withId } from './db'
import { computeProgress, uid } from '../lib/utils'
import { adjustPoints } from './points'

/** Deterministic id keeps one enrollment row per student↔course pair. */
export const enrollmentId = (studentId: string, courseId: string) => `${studentId}__${courseId}`

export function listEnrollmentsForStudent(studentId: string) {
  return fetchAll<Enrollment>(
    query(col(COLLECTIONS.enrollments), where('studentId', '==', studentId)),
  )
}

export function listEnrollmentsForInstructor(instructorId: string) {
  return fetchAll<Enrollment>(
    query(col(COLLECTIONS.enrollments), where('instructorId', '==', instructorId)),
  )
}

export function listEnrollmentsForCourse(courseId: string) {
  return fetchAll<Enrollment>(
    query(col(COLLECTIONS.enrollments), where('courseId', '==', courseId)),
  )
}

export function listAllEnrollments() {
  return fetchAll<Enrollment>(query(col(COLLECTIONS.enrollments)))
}

export async function getEnrollment(
  studentId: string,
  courseId: string,
): Promise<Enrollment | null> {
  const snap = await getDocs(
    query(
      col(COLLECTIONS.enrollments),
      where('studentId', '==', studentId),
      where('courseId', '==', courseId),
    ),
  )
  return snap.empty ? null : withId<Enrollment>(snap.docs[0])
}

export interface PurchaseInput {
  student: UserProfile
  course: Course
  method: PaymentMethod
  scope: 'full' | 'partial'
  /** Required when scope is 'partial'. */
  lectureIds?: string[]
  amount: number
  points: number
}

export class PurchaseError extends Error {}

/**
 * Completes a checkout: debits points if needed, writes the transaction,
 * creates or widens the enrollment, and assigns the student to the course's
 * instructor. Buying more lectures later merges into the same enrollment.
 */
export async function purchase(input: PurchaseInput): Promise<Enrollment> {
  const { student, course, method, scope, amount, points } = input
  const lectureIds = scope === 'partial' ? (input.lectureIds ?? []) : []

  if (scope === 'partial' && lectureIds.length === 0) {
    throw new PurchaseError('Select at least one lecture to buy.')
  }
  if (method === 'points' && student.points < points) {
    throw new PurchaseError(`You need ${points - student.points} more points.`)
  }

  const existing = await getEnrollment(student.id, course.id)
  const now = Date.now()

  if (method === 'points' && points > 0) {
    await adjustPoints({
      studentId: student.id,
      studentName: student.name,
      delta: -points,
      currentBalance: student.points,
      reason: 'redemption',
      note: `Redeemed ${scope === 'full' ? course.title : `${lectureIds.length} lecture(s) from ${course.title}`}`,
      courseId: course.id,
    })
  }

  const tx: Omit<Transaction, 'id'> = {
    studentId: student.id,
    studentName: student.name,
    courseId: course.id,
    courseTitle: course.title,
    instructorId: course.instructorId,
    instructorName: course.instructorName,
    method,
    amount: method === 'money' ? amount : 0,
    points: method === 'points' ? points : 0,
    scope,
    lectureIds,
    createdAt: now,
  }
  await addDoc(col(COLLECTIONS.transactions), tx)

  const id = existing?.id ?? enrollmentId(student.id, course.id)
  const ref = doc(db, COLLECTIONS.enrollments, id)

  if (existing) {
    // Upgrading to full access, or adding more individual lectures.
    const nextScope = scope === 'full' || existing.scope === 'full' ? 'full' : 'partial'
    const nextLectures =
      nextScope === 'full' ? [] : [...new Set([...existing.lectureIds, ...lectureIds])]

    const merged: Enrollment = {
      ...existing,
      scope: nextScope,
      lectureIds: nextLectures,
      updatedAt: now,
    }
    merged.progress = computeProgress(course, merged)

    await updateDoc(ref, {
      scope: nextScope,
      lectureIds: nextLectures,
      progress: merged.progress,
      updatedAt: now,
    })
    return merged
  }

  const enrollment: Enrollment = {
    id,
    studentId: student.id,
    studentName: student.name,
    studentAvatar: student.avatarUrl ?? '',
    courseId: course.id,
    courseTitle: course.title,
    courseThumbnail: course.thumbnailUrl,
    instructorId: course.instructorId,
    instructorName: course.instructorName,
    scope,
    lectureIds,
    completedLectureIds: [],
    progress: 0,
    pointsAwarded: false,
    createdAt: now,
    updatedAt: now,
  }

  const { id: _drop, ...body } = enrollment
  await setDoc(ref, body)
  await updateDoc(doc(db, COLLECTIONS.courses, course.id), { enrollmentCount: increment(1) })

  return enrollment
}

export interface CompletionOutcome {
  enrollment: Enrollment
  /** True on the transition into 100% — the UI uses this to celebrate once. */
  justCompleted: boolean
  pointsEarned: number
}

/**
 * Marks a lecture complete (or not) and recomputes progress. Crossing 100%
 * for the first time issues the certificate and pays out loyalty points; the
 * `pointsAwarded` flag makes that idempotent.
 */
export async function setLectureComplete(args: {
  enrollment: Enrollment
  course: Course
  lectureId: string
  complete: boolean
  student: UserProfile
  settings: PlatformSettings
}): Promise<CompletionOutcome> {
  const { enrollment, course, lectureId, complete, student, settings } = args

  const completed = complete
    ? [...new Set([...enrollment.completedLectureIds, lectureId])]
    : enrollment.completedLectureIds.filter((id) => id !== lectureId)

  const next: Enrollment = {
    ...enrollment,
    completedLectureIds: completed,
    lastLectureId: lectureId,
    updatedAt: Date.now(),
  }
  next.progress = computeProgress(course, next)

  const justCompleted = next.progress === 100 && !enrollment.pointsAwarded
  let pointsEarned = 0

  if (justCompleted) {
    next.completedAt = Date.now()
    next.certificateId = uid('cert')
    next.pointsAwarded = true
    pointsEarned = settings.pointsPerCompletion

    if (pointsEarned > 0) {
      await adjustPoints({
        studentId: student.id,
        studentName: student.name,
        delta: pointsEarned,
        currentBalance: student.points,
        reason: 'course-completion',
        note: `Completed ${course.title}`,
        courseId: course.id,
      })
    }
  }

  const { id: _drop, ...body } = next
  await updateDoc(doc(db, COLLECTIONS.enrollments, enrollment.id), body)

  return { enrollment: next, justCompleted, pointsEarned }
}

/** Cheap write used when the player switches lectures. */
export function setLastLecture(enrollmentId: string, lectureId: string): void {
  updateDoc(doc(db, COLLECTIONS.enrollments, enrollmentId), {
    lastLectureId: lectureId,
    updatedAt: Date.now(),
  }).catch(() => {})
}

/** Grants access without payment — used by the admin panel. */
export async function grantAccess(student: UserProfile, course: Course): Promise<void> {
  const id = enrollmentId(student.id, course.id)
  await setDoc(
    doc(db, COLLECTIONS.enrollments, id),
    {
      studentId: student.id,
      studentName: student.name,
      courseId: course.id,
      courseTitle: course.title,
      courseThumbnail: course.thumbnailUrl,
      instructorId: course.instructorId,
      instructorName: course.instructorName,
      scope: 'full',
      lectureIds: [],
      completedLectureIds: [],
      progress: 0,
      pointsAwarded: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    { merge: true },
  )
}

export function listTransactionsForStudent(studentId: string) {
  return fetchAll<Transaction>(
    query(
      col(COLLECTIONS.transactions),
      where('studentId', '==', studentId),
      orderBy('createdAt', 'desc'),
    ),
  )
}

export function listTransactionsForInstructor(instructorId: string) {
  return fetchAll<Transaction>(
    query(col(COLLECTIONS.transactions), where('instructorId', '==', instructorId)),
  )
}

export function listAllTransactions() {
  return fetchAll<Transaction>(query(col(COLLECTIONS.transactions), orderBy('createdAt', 'desc')))
}

/** Used by the "continue where you left off" card. */
export function mostRecentActive(enrollments: Enrollment[]): Enrollment | null {
  const active = enrollments
    .filter((e) => e.progress < 100)
    .sort((a, b) => b.updatedAt - a.updatedAt)
  return active[0] ?? null
}

export { arrayUnion }
