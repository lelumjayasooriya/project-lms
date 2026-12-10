import {
  addDoc,
  doc,
  increment,
  limit,
  orderBy,
  query,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { PointsEntry, PointsReason, UserProfile } from '../lib/types'
import { col, fetchAll } from './db'
import { expiredPoints } from '../lib/utils'

/** Appends a ledger row. Callers are responsible for the balance itself. */
export async function recordPoints(entry: Omit<PointsEntry, 'id' | 'createdAt'>): Promise<void> {
  await addDoc(col(COLLECTIONS.points), { ...entry, createdAt: Date.now() })
}

interface PointsMove {
  studentId: string
  studentName: string
  delta: number
  currentBalance: number
  reason: PointsReason
  note: string
  courseId?: string
}

/**
 * Adds a balance change and its ledger row to `batch`, so points never move
 * without whatever they were moved for. The balance uses an atomic increment so
 * concurrent awards cannot clobber each other; `balanceAfter` is the caller's
 * best-known value for display purposes. `extra` joins the user update.
 */
export function batchPoints(
  batch: WriteBatch,
  move: PointsMove,
  extra: Record<string, unknown> = {},
): number {
  const { currentBalance, ...row } = move
  const delta = Math.max(row.delta, -currentBalance)
  const balanceAfter = currentBalance + delta

  batch.update(doc(db, COLLECTIONS.users, row.studentId), { points: increment(delta), ...extra })
  batch.set(doc(col(COLLECTIONS.points)), { ...row, delta, balanceAfter, createdAt: Date.now() })
  return balanceAfter
}

export async function adjustPoints(move: PointsMove): Promise<number> {
  const batch = writeBatch(db)
  const balance = batchPoints(batch, move)
  await batch.commit()
  return balance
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
 * Debits whatever a student has held past the expiry window. Runs when they
 * open the app rather than on a schedule, so it works without a server.
 */
export async function expirePoints(student: UserProfile, expiryDays: number): Promise<void> {
  const expired = expiredPoints(await listPointsForStudent(student.id), expiryDays)
  const due = Math.min(student.points, expired)
  if (due <= 0) return
  await adjustPoints({
    studentId: student.id,
    studentName: student.name,
    delta: -due,
    currentBalance: student.points,
    reason: 'expiry',
    note: `Not spent within ${expiryDays} days`,
  })
}
