import { addDoc, doc, increment, orderBy, query, updateDoc, where, limit } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { PointsEntry, PointsReason } from '../lib/types'
import { col, fetchAll } from './db'

/** Appends a ledger row. Callers are responsible for the balance itself. */
export async function recordPoints(entry: Omit<PointsEntry, 'id' | 'createdAt'>): Promise<void> {
  await addDoc(col(COLLECTIONS.points), { ...entry, createdAt: Date.now() })
}

/**
 * Moves a student's balance and writes the matching ledger row. The balance
 * uses an atomic increment so concurrent awards cannot clobber each other;
 * `balanceAfter` is the caller's best-known value for display purposes.
 */
export async function adjustPoints(args: {
  studentId: string
  studentName: string
  delta: number
  currentBalance: number
  reason: PointsReason
  note: string
  courseId?: string
}): Promise<number> {
  const next = Math.max(0, args.currentBalance + args.delta)

  await updateDoc(doc(db, COLLECTIONS.users, args.studentId), {
    points: increment(args.delta),
  })

  await recordPoints({
    studentId: args.studentId,
    studentName: args.studentName,
    delta: args.delta,
    balanceAfter: next,
    reason: args.reason,
    note: args.note,
    ...(args.courseId ? { courseId: args.courseId } : {}),
  })

  return next
}

export function listPointsForStudent(studentId: string) {
  return fetchAll<PointsEntry>(
    query(
      col(COLLECTIONS.points),
      where('studentId', '==', studentId),
      orderBy('createdAt', 'desc'),
    ),
  )
}

export function listAllPoints(max = 300) {
  return fetchAll<PointsEntry>(
    query(col(COLLECTIONS.points), orderBy('createdAt', 'desc'), limit(max)),
  )
}

/**
 * Points expire when the admin sets a non-zero window. Expiry is evaluated
 * lazily on read rather than by a scheduled job, so it works without a server.
 */
export function expiredPointsFor(entries: PointsEntry[], expiryDays: number): number {
  if (!expiryDays) return 0
  const cutoff = Date.now() - expiryDays * 86_400_000
  return entries
    .filter((e) => e.delta > 0 && e.createdAt < cutoff)
    .reduce((sum, e) => sum + e.delta, 0)
}
