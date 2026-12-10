import { addDoc, deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Coupon, Payout, UserProfile } from '../lib/types'
import { col, fetchOne, listWhere } from './db'
import { notify } from './notifications'

/* ----------------------------------------------------------------- coupons */

/** Codes double as document ids, so anything that could not be one is no code. */
export const couponCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '')

export async function getCoupon(raw: string): Promise<Coupon | null> {
  const code = couponCode(raw)
  return code ? fetchOne<Coupon>(COLLECTIONS.coupons, code) : null
}

/** Every coupon, or just one instructor's. */
export function listCoupons(instructorId?: string): Promise<Coupon[]> {
  return listWhere<Coupon>(COLLECTIONS.coupons, instructorId ? { instructorId } : {})
}

/** Resolves to false when the code is already taken. */
export async function createCoupon({ id, ...coupon }: Coupon): Promise<boolean> {
  if (await getCoupon(id)) return false
  await setDoc(doc(db, COLLECTIONS.coupons, id), coupon)
  return true
}

export async function setCouponActive(id: string, active: boolean): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.coupons, id), { active })
}

export async function deleteCoupon(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.coupons, id))
}

/* ----------------------------------------------------------------- payouts */

export function listPayouts(instructorId?: string): Promise<Payout[]> {
  return listWhere<Payout>(COLLECTIONS.payouts, instructorId ? { instructorId } : {})
}

export async function requestPayout(
  instructor: UserProfile,
  amount: number,
  details: string,
): Promise<Payout> {
  const body = {
    instructorId: instructor.id,
    instructorName: instructor.name,
    amount,
    details,
    status: 'requested' as const,
    createdAt: Date.now(),
  }
  const ref = await addDoc(col(COLLECTIONS.payouts), body)
  return { ...body, id: ref.id }
}

export async function settlePayout(
  payout: Payout,
  status: 'paid' | 'rejected',
  adminId: string,
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.payouts, payout.id), { status })
  notify(payout.instructorId, {
    fromId: adminId,
    title: status === 'paid' ? 'Payout sent' : 'Payout declined',
    body: `Your payout request was ${status === 'paid' ? 'paid' : 'declined'}.`,
    link: '/teach/earnings',
  })
}
