import {
  collection,
  doc,
  getDoc,
  getDocs,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

/** Attaches the document id onto the document body. */
export function withId<T>(snap: QueryDocumentSnapshot<DocumentData>): T {
  return { ...(snap.data() as object), id: snap.id } as T
}

export async function fetchAll<T>(q: Query<DocumentData>): Promise<T[]> {
  const snap = await getDocs(q)
  return snap.docs.map((d) => withId<T>(d))
}

export async function fetchOne<T>(path: string, id: string): Promise<T | null> {
  const snap = await getDoc(doc(db, path, id))
  if (!snap.exists()) return null
  return { ...(snap.data() as object), id: snap.id } as T
}

export function col(name: string) {
  return collection(db, name)
}

/**
 * Firestore `in` queries cap at 30 values, so long id lists are split and the
 * per-chunk results concatenated by the caller.
 */
export function chunk<T>(items: T[], size = 30): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
