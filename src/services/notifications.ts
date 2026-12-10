import { doc, limit, onSnapshot, orderBy, query, updateDoc, where, writeBatch } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Notification } from '../lib/types'
import { chunk, col, withId } from './db'

/** Fire-and-forget: failing to tell someone must never undo the thing itself. */
export function notify(
  to: string | string[],
  message: Pick<Notification, 'fromId' | 'title' | 'body' | 'link'>,
): void {
  const ids = [...new Set([to].flat())].filter((id) => id !== message.fromId)
  for (const part of chunk(ids, 400)) {
    const batch = writeBatch(db)
    for (const userId of part) {
      batch.set(doc(col(COLLECTIONS.notifications)), {
        ...message,
        title: message.title.slice(0, 120),
        body: message.body.slice(0, 300),
        userId,
        read: false,
        createdAt: Date.now(),
      })
    }
    batch.commit().catch(() => {})
  }
}

/** The signed-in user's latest notifications, live. */
export function watchNotifications(userId: string, cb: (list: Notification[]) => void) {
  return onSnapshot(
    query(
      col(COLLECTIONS.notifications),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50),
    ),
    (snap) => cb(snap.docs.map((d) => withId<Notification>(d))),
    () => cb([]),
  )
}

export function markRead(id: string): void {
  updateDoc(doc(db, COLLECTIONS.notifications, id), { read: true }).catch(() => {})
}

export async function markAllRead(list: Notification[]): Promise<void> {
  const batch = writeBatch(db)
  list
    .filter((n) => !n.read)
    .forEach((n) => batch.update(doc(db, COLLECTIONS.notifications, n.id), { read: true }))
  await batch.commit()
}
