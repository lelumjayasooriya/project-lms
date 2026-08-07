import {
  addDoc,
  arrayUnion,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Conversation, Message, UserProfile } from '../lib/types'
import { col, withId } from './db'
import { conversationId } from '../lib/utils'

/**
 * Opens (or reuses) the 1:1 conversation between two people. The document id
 * is derived from the sorted uid pair, so both sides always land on the same
 * thread without a lookup query.
 */
export async function openConversation(
  me: UserProfile,
  other: Pick<UserProfile, 'id' | 'name' | 'role' | 'avatarUrl'>,
): Promise<string> {
  const id = conversationId(me.id, other.id)
  const ref = doc(db, COLLECTIONS.conversations, id)
  const snap = await getDoc(ref)

  if (!snap.exists()) {
    const convo: Omit<Conversation, 'id'> = {
      participantIds: [me.id, other.id],
      participants: {
        [me.id]: { name: me.name, avatarUrl: me.avatarUrl ?? '', role: me.role },
        [other.id]: { name: other.name, avatarUrl: other.avatarUrl ?? '', role: other.role },
      },
      lastMessage: '',
      lastMessageAt: Date.now(),
      lastSenderId: '',
      unread: { [me.id]: 0, [other.id]: 0 },
      createdAt: Date.now(),
    }
    await setDoc(ref, convo)
  }

  return id
}

/** Live conversation list for the signed-in user, newest activity first. */
export function watchConversations(userId: string, cb: (list: Conversation[]) => void) {
  return onSnapshot(
    query(
      col(COLLECTIONS.conversations),
      where('participantIds', 'array-contains', userId),
      orderBy('lastMessageAt', 'desc'),
    ),
    (snap) => cb(snap.docs.map((d) => withId<Conversation>(d))),
    () => cb([]),
  )
}

export function watchMessages(conversationId: string, cb: (list: Message[]) => void) {
  return onSnapshot(
    query(
      col(COLLECTIONS.messages),
      where('conversationId', '==', conversationId),
      orderBy('createdAt', 'asc'),
      limit(500),
    ),
    (snap) => cb(snap.docs.map((d) => withId<Message>(d))),
    () => cb([]),
  )
}

export async function sendMessage(args: {
  conversationId: string
  sender: UserProfile
  recipientId: string
  text: string
  attachmentUrl?: string
  attachmentName?: string
}): Promise<void> {
  const now = Date.now()

  await addDoc(col(COLLECTIONS.messages), {
    conversationId: args.conversationId,
    senderId: args.sender.id,
    senderName: args.sender.name,
    text: args.text,
    ...(args.attachmentUrl ? { attachmentUrl: args.attachmentUrl } : {}),
    ...(args.attachmentName ? { attachmentName: args.attachmentName } : {}),
    createdAt: now,
    readBy: [args.sender.id],
  })

  await updateDoc(doc(db, COLLECTIONS.conversations, args.conversationId), {
    lastMessage: args.text || args.attachmentName || 'Attachment',
    lastMessageAt: now,
    lastSenderId: args.sender.id,
    [`unread.${args.recipientId}`]: increment(1),
  })
}

/** Clears the badge and stamps read receipts for messages from the other side. */
export async function markConversationRead(
  conversationId: string,
  userId: string,
  messages: Message[],
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.conversations, conversationId), {
    [`unread.${userId}`]: 0,
  }).catch(() => {})

  await Promise.all(
    messages
      .filter((m) => m.senderId !== userId && !m.readBy.includes(userId))
      .map((m) =>
        updateDoc(doc(db, COLLECTIONS.messages, m.id), { readBy: arrayUnion(userId) }).catch(
          () => {},
        ),
      ),
  )
}

/**
 * Typing indicators live on the conversation doc under a per-user timestamp.
 * Readers treat anything older than ~4s as stale, so no cleanup write is needed.
 */
export function setTyping(conversationId: string, userId: string): void {
  updateDoc(doc(db, COLLECTIONS.conversations, conversationId), {
    [`typing.${userId}`]: Date.now(),
  }).catch(() => {})
}

export function isTyping(convo: Conversation & { typing?: Record<string, number> }, otherId: string) {
  const at = convo.typing?.[otherId]
  return Boolean(at && Date.now() - at < 4000)
}

export function totalUnread(list: Conversation[], userId: string): number {
  return list.reduce((sum, c) => sum + (c.unread?.[userId] ?? 0), 0)
}

export { serverTimestamp }
