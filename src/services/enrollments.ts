import {
  doc,
  getDocs,
  increment,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type {
  Certificate,
  Course,
  Enrollment,
  PaymentMethod,
  PlatformSettings,
  Transaction,
  UserProfile,
} from '../lib/types'
import { col, fetchAll, fetchOne, listWhere, withId } from './db'
import { computeProgress, dayKey, isPaid, nextStreak, uid } from '../lib/utils'
import { getCourse } from './courses'
import { notify } from './notifications'
import { batchPoints } from './points'
import { getUser } from './users'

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
  /** After any discount. */
  amount: number
  points: number
  settings: PlatformSettings
  couponCode?: string
  reference?: string
  receiptUrl?: string
}

export class PurchaseError extends Error {}

/**
 * Whether an order waits for an admin. Mirrors `entitled()` in firestore.rules:
 * without a server, the rules can only verify a free course or a whole course
 * bought with points.
 */
export function needsApproval(
  course: Pick<Course, 'price'>,
  method: PaymentMethod,
  scope: 'full' | 'partial',
  settings: Pick<PlatformSettings, 'paymentMode'>,
): boolean {
  if (settings.paymentMode === 'instant') return false
  return scope === 'partial' || (method === 'money' && course.price > 0)
}

/** Adds to `batch` whatever gives a student access, creating or widening their enrollment. */
function batchEnroll(
  batch: WriteBatch,
  student: Pick<UserProfile, 'id' | 'name' | 'avatarUrl'>,
  course: Course,
  scope: 'full' | 'partial',
  lectureIds: string[],
  existing: Enrollment | null,
): void {
  const now = Date.now()

  if (existing) {
    // Upgrading to full access, or adding more individual lectures.
    const nextScope = scope === 'full' || existing.scope === 'full' ? 'full' : 'partial'
    const nextLectures =
      nextScope === 'full' ? [] : [...new Set([...existing.lectureIds, ...lectureIds])]
    const merged = { ...existing, scope: nextScope, lectureIds: nextLectures } as Enrollment

    batch.update(doc(db, COLLECTIONS.enrollments, existing.id), {
      scope: nextScope,
      lectureIds: nextLectures,
      progress: computeProgress(course, merged),
      updatedAt: now,
    })
    return
  }

  const enrollment: Omit<Enrollment, 'id'> = {
    studentId: student.id,
    studentName: student.name,
    studentAvatar: student.avatarUrl ?? '',
    courseId: course.id,
    courseTitle: course.title,
    courseThumbnail: course.thumbnailUrl,
    instructorId: course.instructorId,
    instructorName: course.instructorName,
    scope,
    lectureIds: scope === 'full' ? [] : lectureIds,
    completedLectureIds: [],
    progress: 0,
    pointsAwarded: false,
    createdAt: now,
    updatedAt: now,
  }
  batch.set(doc(db, COLLECTIONS.enrollments, enrollmentId(student.id, course.id)), enrollment)
  batch.update(doc(db, COLLECTIONS.courses, course.id), { enrollmentCount: increment(1) })
}

const describe = (o: { scope: 'full' | 'partial'; lectureIds: string[]; courseTitle: string }) =>
  o.scope === 'full' ? o.courseTitle : `${o.lectureIds.length} lecture(s) from ${o.courseTitle}`

/**
 * Checks a student out. Returns 'enrolled' when access is theirs already, or
 * 'pending' when the order now waits for an admin. Everything an order touches
 * is one batch, so points are never spent on an enrollment that failed.
 */
export async function purchase(input: PurchaseInput): Promise<'enrolled' | 'pending'> {
  const { student, course, method, scope, amount, points, settings } = input
  const lectureIds = scope === 'partial' ? (input.lectureIds ?? []) : []

  if (scope === 'partial' && lectureIds.length === 0) {
    throw new PurchaseError('Select at least one lecture to buy.')
  }
  if (method === 'points' && student.points < points) {
    throw new PurchaseError(`You need ${points - student.points} more points.`)
  }

  const pending = needsApproval(course, method, scope, settings)
  const order: Omit<Transaction, 'id'> = {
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
    status: pending ? 'pending' : 'paid',
    feePercent: settings.platformFeePercent,
    ...(input.couponCode ? { couponCode: input.couponCode } : {}),
    ...(input.reference ? { reference: input.reference } : {}),
    ...(input.receiptUrl ? { receiptUrl: input.receiptUrl } : {}),
    createdAt: Date.now(),
  }

  const batch = writeBatch(db)
  batch.set(doc(col(COLLECTIONS.transactions)), order)

  if (input.couponCode) {
    batch.update(doc(db, COLLECTIONS.coupons, input.couponCode), { uses: increment(1) })
  }

  if (!pending) {
    if (method === 'points' && points > 0) {
      batchPoints(batch, {
        studentId: student.id,
        studentName: student.name,
        delta: -points,
        currentBalance: student.points,
        reason: 'redemption',
        note: `Redeemed ${describe(order)}`,
        courseId: course.id,
      })
    }
    batchEnroll(batch, student, course, scope, lectureIds, await getEnrollment(student.id, course.id))
  }

  await batch.commit()

  if (!pending) {
    notify(course.instructorId, {
      fromId: student.id,
      title: 'New student',
      body: `${student.name} enrolled in ${describe(order)}.`,
      link: '/teach/students',
    })
  }
  return pending ? 'pending' : 'enrolled'
}

/* -------------------------------------------------------- order handling */

/** Admin: confirms payment, opens access, and takes the points for points orders. */
export async function approveOrder(
  order: Transaction,
  settings: PlatformSettings,
  adminId: string,
): Promise<void> {
  const [course, student, existing] = await Promise.all([
    getCourse(order.courseId),
    getUser(order.studentId),
    getEnrollment(order.studentId, order.courseId),
  ])
  if (!course) throw new PurchaseError('That course no longer exists.')
  if (!student) throw new PurchaseError('That student no longer exists.')
  if (order.points > student.points) {
    throw new PurchaseError(`${student.name} only has ${student.points} points left.`)
  }

  const batch = writeBatch(db)
  batch.update(doc(db, COLLECTIONS.transactions, order.id), {
    status: 'paid',
    feePercent: settings.platformFeePercent,
  })
  if (order.points > 0) {
    batchPoints(batch, {
      studentId: student.id,
      studentName: student.name,
      delta: -order.points,
      currentBalance: student.points,
      reason: 'redemption',
      note: `Redeemed ${describe(order)}`,
      courseId: order.courseId,
    })
  }
  batchEnroll(batch, student, course, order.scope, order.lectureIds, existing)
  await batch.commit()

  notify(order.studentId, {
    fromId: adminId,
    title: 'Order approved',
    body: `You now have access to ${describe(order)}.`,
    link: `/learn/${order.courseId}/player`,
  })
  notify(order.instructorId, {
    fromId: adminId,
    title: 'New student',
    body: `${order.studentName} enrolled in ${describe(order)}.`,
    link: '/teach/students',
  })
}

export async function rejectOrder(order: Transaction, adminId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.transactions, order.id), { status: 'rejected' })
  notify(order.studentId, {
    fromId: adminId,
    title: 'Order declined',
    body: `We could not confirm your payment for ${describe(order)}.`,
    link: '/learn/purchases',
  })
}

/**
 * Admin: marks an order refunded, returns its points, and narrows access to
 * whatever the student's other paid orders still cover. Any money is returned
 * outside the app.
 */
export async function refundOrder(order: Transaction, adminId: string): Promise<void> {
  const [all, enrollment, course, student] = await Promise.all([
    listWhere<Transaction>(COLLECTIONS.transactions, {
      studentId: order.studentId,
      courseId: order.courseId,
    }),
    getEnrollment(order.studentId, order.courseId),
    getCourse(order.courseId),
    getUser(order.studentId),
  ])
  const kept = all.filter((t) => t.id !== order.id && isPaid(t))

  const batch = writeBatch(db)
  batch.update(doc(db, COLLECTIONS.transactions, order.id), { status: 'refunded' })

  if (enrollment && !kept.some((t) => t.scope === 'full')) {
    const lectureIds = [...new Set(kept.flatMap((t) => t.lectureIds))]
    if (lectureIds.length === 0) {
      batchRevoke(batch, enrollment, course)
    } else {
      const narrowed: Enrollment = { ...enrollment, scope: 'partial', lectureIds }
      batch.update(doc(db, COLLECTIONS.enrollments, enrollment.id), {
        scope: 'partial',
        lectureIds,
        progress: course ? computeProgress(course, narrowed) : enrollment.progress,
        updatedAt: Date.now(),
      })
    }
  }

  if (order.points > 0 && student) {
    batchPoints(batch, {
      studentId: student.id,
      studentName: student.name,
      delta: order.points,
      currentBalance: student.points,
      reason: 'refund',
      note: `Refunded ${describe(order)}`,
      courseId: order.courseId,
    })
  }
  await batch.commit()

  notify(order.studentId, {
    fromId: adminId,
    title: 'Order refunded',
    body: `${describe(order)} was refunded.`,
    link: '/learn/purchases',
  })
}

function batchRevoke(batch: WriteBatch, enrollment: Enrollment, course: Course | null): void {
  batch.delete(doc(db, COLLECTIONS.enrollments, enrollment.id))
  // Students cannot overwrite a certificate, so a leftover one would stop them
  // from finishing the course if they come back to it.
  batch.delete(doc(db, COLLECTIONS.certificates, enrollment.id))
  // Updating a deleted course would fail the whole batch.
  if (course) {
    batch.update(doc(db, COLLECTIONS.courses, course.id), { enrollmentCount: increment(-1) })
  }
}

/** Admin: full access without an order. Keeps any progress already made. */
export async function grantAccess(
  student: UserProfile,
  course: Course,
  adminId: string,
): Promise<void> {
  const batch = writeBatch(db)
  batchEnroll(batch, student, course, 'full', [], await getEnrollment(student.id, course.id))
  await batch.commit()
  notify(student.id, {
    fromId: adminId,
    title: 'You have a new course',
    body: `You were given access to ${course.title}.`,
    link: `/learn/${course.id}/player`,
  })
}

/** Admin: ends a student's access and discards their progress in the course. */
export async function revokeAccess(enrollment: Enrollment): Promise<void> {
  const batch = writeBatch(db)
  batchRevoke(batch, enrollment, await getCourse(enrollment.courseId))
  await batch.commit()
}

/* -------------------------------------------------------------- progress */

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
  const now = Date.now()

  const completed = complete
    ? [...new Set([...enrollment.completedLectureIds, lectureId])]
    : enrollment.completedLectureIds.filter((id) => id !== lectureId)

  const next: Enrollment = {
    ...enrollment,
    completedLectureIds: completed,
    lastLectureId: lectureId,
    updatedAt: now,
  }
  next.progress = computeProgress(course, next)

  const justCompleted = next.progress === 100 && !enrollment.pointsAwarded
  const pointsEarned = justCompleted ? settings.pointsPerCompletion : 0
  const streak = complete
    ? { streakDays: nextStreak(student, now), lastActiveDay: dayKey(now) }
    : {}

  const batch = writeBatch(db)

  if (justCompleted) {
    next.completedAt = now
    next.certificateId = uid('cert')
    next.pointsAwarded = true
    batch.set(doc(db, COLLECTIONS.certificates, enrollment.id), certificateFor(next))
  }

  if (pointsEarned > 0) {
    batchPoints(
      batch,
      {
        studentId: student.id,
        studentName: student.name,
        delta: pointsEarned,
        currentBalance: student.points,
        reason: 'course-completion',
        note: `Completed ${course.title}`,
        courseId: course.id,
      },
      // `lastAward` is how the rules find the enrollment this award is for.
      { ...streak, lastAward: enrollment.id },
    )
  } else if (complete && student.lastActiveDay !== dayKey(now)) {
    batch.update(doc(db, COLLECTIONS.users, student.id), streak)
  }

  const { id: _drop, ...body } = next
  batch.update(doc(db, COLLECTIONS.enrollments, enrollment.id), body)
  await batch.commit()

  return { enrollment: next, justCompleted, pointsEarned }
}

function certificateFor(e: Enrollment): Omit<Certificate, 'id'> {
  return {
    certificateId: e.certificateId ?? '',
    studentName: e.studentName,
    courseId: e.courseId,
    courseTitle: e.courseTitle,
    instructorName: e.instructorName,
    completedAt: e.completedAt ?? e.updatedAt,
  }
}

export function getCertificate(id: string): Promise<Certificate | null> {
  return fetchOne<Certificate>(COLLECTIONS.certificates, id)
}

/**
 * Courses finished before certificates became public documents have none, so
 * their owner's next visit publishes it.
 */
export async function publishCertificate(e: Enrollment): Promise<Certificate> {
  const body = certificateFor(e)
  await setDoc(doc(db, COLLECTIONS.certificates, e.id), body)
  return { ...body, id: e.id }
}

/** Cheap write used when the player switches lectures. */
export function setLastLecture(enrollmentId: string, lectureId: string): void {
  updateDoc(doc(db, COLLECTIONS.enrollments, enrollmentId), {
    lastLectureId: lectureId,
    updatedAt: Date.now(),
  }).catch(() => {})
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

/** The order a student has already placed for a course, if it still awaits an admin. */
export async function getPendingOrder(
  studentId: string,
  courseId: string,
): Promise<Transaction | null> {
  const orders = await listWhere<Transaction>(COLLECTIONS.transactions, { studentId, courseId })
  return orders.find((t) => t.status === 'pending') ?? null
}

/** An instructor's sales. Orders that were never paid, or were refunded, are not sales. */
export async function listTransactionsForInstructor(instructorId: string) {
  const all = await fetchAll<Transaction>(
    query(col(COLLECTIONS.transactions), where('instructorId', '==', instructorId)),
  )
  return all.filter(isPaid)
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
