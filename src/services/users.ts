import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile as updateAuthProfile,
} from 'firebase/auth'
import { doc, getDoc, limit, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { AccountStatus, Role, UserProfile } from '../lib/types'
import { col, fetchAll, fetchOne } from './db'
import { getSettings } from './settings'
import { recordPoints } from './points'

export class AuthError extends Error {}

/** Turns Firebase's error codes into something a person can act on. */
function friendly(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'That email is already registered. Try signing in instead.'
    case 'auth/invalid-email':
      return 'That email address does not look right.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.'
    case 'auth/network-request-failed':
      return 'Network problem — check your connection.'
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled on this Firebase project yet.'
    default:
      return 'Something went wrong. Please try again.'
  }
}

export interface SignUpInput {
  name: string
  email: string
  password: string
  role: Exclude<Role, 'admin'>
  headline?: string
  bio?: string
  expertise?: string[]
}

export async function signUp(input: SignUpInput): Promise<UserProfile> {
  const settings = await getSettings()
  let cred
  try {
    cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password)
  } catch (e) {
    throw new AuthError(friendly((e as { code?: string }).code ?? ''))
  }

  await updateAuthProfile(cred.user, { displayName: input.name })

  const status: AccountStatus =
    input.role === 'instructor' && settings.requireInstructorApproval ? 'pending' : 'active'

  const points = input.role === 'student' ? settings.signupBonusPoints : 0

  const profile: UserProfile = {
    id: cred.user.uid,
    email: input.email.trim().toLowerCase(),
    name: input.name.trim(),
    role: input.role,
    status,
    points,
    headline: input.headline ?? '',
    bio: input.bio ?? '',
    expertise: input.expertise ?? [],
    createdAt: Date.now(),
  }

  const { id: _id, ...body } = profile
  await setDoc(doc(db, COLLECTIONS.users, cred.user.uid), body)

  if (points > 0) {
    await recordPoints({
      studentId: profile.id,
      studentName: profile.name,
      delta: points,
      balanceAfter: points,
      reason: 'signup-bonus',
      note: 'Welcome bonus',
    })
  }

  return profile
}

export async function signIn(email: string, password: string) {
  try {
    return await signInWithEmailAndPassword(auth, email.trim(), password)
  } catch (e) {
    throw new AuthError(friendly((e as { code?: string }).code ?? ''))
  }
}

export function signOut() {
  return fbSignOut(auth)
}

export async function getProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.users, uid))
  if (!snap.exists()) return null
  return { ...(snap.data() as object), id: snap.id } as UserProfile
}

export function getUser(id: string) {
  return fetchOne<UserProfile>(COLLECTIONS.users, id)
}

export async function listInstructors(max = 200): Promise<UserProfile[]> {
  return fetchAll<UserProfile>(
    query(col(COLLECTIONS.users), where('role', '==', 'instructor'), limit(max)),
  )
}

export async function listUsersByRole(role: Role): Promise<UserProfile[]> {
  return fetchAll<UserProfile>(
    query(col(COLLECTIONS.users), where('role', '==', role), orderBy('createdAt', 'desc')),
  )
}

export async function listAllUsers(): Promise<UserProfile[]> {
  return fetchAll<UserProfile>(query(col(COLLECTIONS.users), orderBy('createdAt', 'desc')))
}

export async function updateUser(id: string, patch: Partial<UserProfile>): Promise<void> {
  const { id: _drop, ...body } = patch as UserProfile
  await updateDoc(doc(db, COLLECTIONS.users, id), body)
}

export function setUserStatus(id: string, status: AccountStatus) {
  return updateUser(id, { status })
}

/**
 * Removes the profile document. The Firebase Auth record itself can only be
 * deleted from a privileged environment (Admin SDK), so the account is left
 * unable to load a profile and is treated as removed by the app.
 */
export async function deleteUserProfile(id: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore')
  await deleteDoc(doc(db, COLLECTIONS.users, id))
}
