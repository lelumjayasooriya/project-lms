import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import type { Conversation, Message } from '../lib/types'
import {
  isTyping,
  markConversationRead,
  sendMessage,
  setTyping,
  watchConversations,
  watchMessages,
} from '../services/messages'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { uploadToCloudinary } from '../lib/cloudinary'
import { cn, formatClock, formatRelative } from '../lib/utils'
import { Avatar, Button, EmptyState, Input, Spinner } from '../components/ui'
import { Icon } from '../components/ui/Icon'

/** Conversation docs carry typing stamps that are not part of the base type. */
type LiveConversation = Conversation & { typing?: Record<string, number> }

export default function Messages() {
  const { conversationId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [conversations, setConversations] = useState<LiveConversation[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!user) return
    return watchConversations(user.id, (list) => {
      setConversations(list as LiveConversation[])
      setLoading(false)
    })
  }, [user])

  const active = useMemo(
    () => conversations.find((c) => c.id === conversationId) ?? null,
    [conversations, conversationId],
  )

  // A conversation id that is not ours (or no longer exists) falls back to the list.
  useEffect(() => {
    if (!loading && conversationId && !active) navigate('/messages', { replace: true })
  }, [loading, conversationId, active, navigate])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term || !user) return conversations
    return conversations.filter((c) => {
      const other = c.participantIds.find((id) => id !== user.id)
      const name = other ? (c.participants[other]?.name ?? '') : ''
      return `${name} ${c.lastMessage}`.toLowerCase().includes(term)
    })
  }, [conversations, search, user])

  if (!user) return null

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-0 px-0 py-0 sm:px-6 sm:py-6 lg:px-8">
      <div className="flex min-h-0 w-full flex-1 overflow-hidden border-zinc-200 bg-white sm:rounded-card sm:border sm:shadow-soft">
        {/* Conversation list — hidden on mobile while a thread is open. */}
        <aside
          className={cn(
            'flex w-full min-w-0 shrink-0 flex-col border-r border-zinc-200 sm:w-72 lg:w-80',
            conversationId && 'hidden sm:flex',
          )}
        >
          <div className="border-b border-zinc-200 px-4 py-3.5">
            <h1 className="mb-3 text-lg font-bold text-ink">Messages</h1>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations"
              aria-label="Search conversations"
            />
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16 text-zinc-400">
                <Spinner className="size-6" />
              </div>
            ) : filtered.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-zinc-500">
                {conversations.length === 0
                  ? 'No conversations yet. Message an instructor from their profile to start one.'
                  : 'No conversations match that search.'}
              </p>
            ) : (
              <ul>
                {filtered.map((c) => {
                  const otherId = c.participantIds.find((id) => id !== user.id) ?? ''
                  const other = c.participants[otherId]
                  const unread = c.unread?.[user.id] ?? 0
                  return (
                    <li key={c.id}>
                      <Link
                        to={`/messages/${c.id}`}
                        className={cn(
                          'flex items-center gap-3 border-b border-zinc-100 px-4 py-3 transition-colors',
                          c.id === conversationId ? 'bg-brand-tint' : 'hover:bg-paper-soft',
                        )}
                      >
                        <Avatar name={other?.name ?? 'User'} src={other?.avatarUrl} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="truncate text-sm font-bold text-ink">
                              {other?.name ?? 'Unknown'}
                            </p>
                            <span className="shrink-0 text-[11px] text-zinc-400">
                              {c.lastMessageAt ? formatRelative(c.lastMessageAt) : ''}
                            </span>
                          </div>
                          <p
                            className={cn(
                              'mt-0.5 truncate text-xs',
                              unread > 0 ? 'font-semibold text-ink' : 'text-zinc-500',
                            )}
                          >
                            {c.lastSenderId === user.id && c.lastMessage ? 'You: ' : ''}
                            {c.lastMessage || 'No messages yet'}
                          </p>
                        </div>
                        {unread > 0 && (
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
                            {unread > 9 ? '9+' : unread}
                          </span>
                        )}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Thread */}
        <section className={cn('min-w-0 flex-1 flex-col', conversationId ? 'flex' : 'hidden sm:flex')}>
          {active ? (
            <Thread key={active.id} conversation={active} />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon="chat"
                title="Select a conversation"
                description="Pick a thread on the left, or start one from an instructor's profile."
              />
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Thread({ conversation }: { conversation: LiveConversation }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const lastTypedAt = useRef(0)

  const otherId = user ? (conversation.participantIds.find((id) => id !== user.id) ?? '') : ''
  const other = conversation.participants[otherId]
  const partnerTyping = isTyping(conversation, otherId)

  // Nothing is written when someone stops typing, so re-check on a timer.
  const [, recheck] = useState(0)
  useEffect(() => {
    if (!partnerTyping) return
    const timer = setTimeout(() => recheck((n) => n + 1), 4100)
    return () => clearTimeout(timer)
  }, [partnerTyping, conversation])

  useEffect(() => watchMessages(conversation.id, setMessages), [conversation.id])

  // Clear the unread badge whenever new messages land while the thread is open.
  // Guarded so a settled thread does not keep issuing no-op writes.
  const unreadCount = conversation.unread?.[user?.id ?? ''] ?? 0
  const unstamped = user
    ? messages.filter((m) => m.senderId !== user.id && !m.readBy.includes(user.id)).length
    : 0

  useEffect(() => {
    if (!user || (unreadCount === 0 && unstamped === 0)) return
    markConversationRead(conversation.id, user.id, messages)
  }, [conversation.id, user, messages, unreadCount, unstamped])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, partnerTyping])

  function handleTyping(next: string) {
    setText(next)
    if (!user) return
    // Throttled: the signal is only meaningful once every couple of seconds.
    const now = Date.now()
    if (now - lastTypedAt.current > 2000) {
      lastTypedAt.current = now
      setTyping(conversation.id, user.id)
    }
  }

  async function handleAttachment(file: File | undefined) {
    if (!file || !user) return
    setUploading(true)
    try {
      const kind = file.type.startsWith('image/') ? 'image' : 'raw'
      const result = await uploadToCloudinary(file, kind)
      await sendMessage({
        conversationId: conversation.id,
        sender: user,
        recipientId: otherId,
        text: '',
        attachmentUrl: result.url,
        attachmentName: file.name,
      })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not upload that file.', 'error')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || !user || sending) return

    setText('')
    setSending(true)
    try {
      await sendMessage({
        conversationId: conversation.id,
        sender: user,
        recipientId: otherId,
        text: body,
      })
    } catch {
      setText(body) // Put the draft back rather than losing it.
      toast('Message could not be sent.', 'error')
    } finally {
      setSending(false)
    }
  }

  if (!user) return null

  return (
    <>
      <header className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3">
        <Link
          to="/messages"
          className="-ml-1 rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-paper-sunk sm:hidden"
          aria-label="Back to conversations"
        >
          <Icon name="chevronLeft" size={20} />
        </Link>

        <Avatar name={other?.name ?? 'User'} src={other?.avatarUrl} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{other?.name ?? 'Unknown'}</p>
          <p className="truncate text-xs capitalize text-zinc-500">
            {partnerTyping ? (
              <span className="font-semibold text-brand">typing…</span>
            ) : (
              (other?.role ?? '')
            )}
          </p>
        </div>

        {other?.role === 'instructor' && otherId && (
          <Link
            to={`/instructors/${otherId}`}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-paper-sunk hover:text-ink"
          >
            View profile
          </Link>
        )}
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto bg-paper-soft px-4 py-5">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            No messages yet — say hello.
          </p>
        ) : (
          messages.map((m, i) => {
            const mine = m.senderId === user.id
            const prev = messages[i - 1]
            // Group consecutive messages from the same person within 5 minutes.
            const grouped =
              prev && prev.senderId === m.senderId && m.createdAt - prev.createdAt < 300_000

            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={cn('flex items-end gap-2', mine ? 'justify-end' : 'justify-start')}
              >
                {!mine && (
                  <span className={cn('shrink-0', grouped && 'invisible')}>
                    <Avatar name={other?.name ?? 'User'} src={other?.avatarUrl} size={28} />
                  </span>
                )}

                <div
                  className={cn(
                    'max-w-[76%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[65%]',
                    mine
                      ? 'rounded-br-md bg-brand text-white'
                      : 'rounded-bl-md bg-white text-ink ring-1 ring-zinc-200',
                  )}
                >
                  {m.attachmentUrl && (
                    <a
                      href={m.attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        'mb-1.5 block',
                        m.attachmentUrl.match(/\.(png|jpe?g|gif|webp|avif)$/i)
                          ? ''
                          : cn(
                              'flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold underline-offset-2 hover:underline',
                              mine ? 'bg-white/15' : 'bg-paper-sunk',
                            ),
                      )}
                    >
                      {m.attachmentUrl.match(/\.(png|jpe?g|gif|webp|avif)$/i) ? (
                        <img
                          src={m.attachmentUrl}
                          alt={m.attachmentName ?? 'Attachment'}
                          className="max-h-64 w-full rounded-lg object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <>
                          <Icon name="file" size={14} />
                          <span className="truncate">{m.attachmentName ?? 'Attachment'}</span>
                        </>
                      )}
                    </a>
                  )}

                  {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}

                  <p
                    className={cn(
                      'mt-1 flex items-center justify-end gap-1 text-[10px]',
                      mine ? 'text-white/70' : 'text-zinc-400',
                    )}
                  >
                    {formatClock(m.createdAt)}
                    {mine && m.readBy.includes(otherId) && <Icon name="check" size={11} />}
                  </p>
                </div>
              </motion.div>
            )
          })
        )}

        <AnimatePresence>
          {partnerTyping && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-end gap-2"
            >
              <Avatar name={other?.name ?? 'User'} src={other?.avatarUrl} size={28} />
              <span className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-3.5 py-3 ring-1 ring-zinc-200">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="size-1.5 rounded-full bg-zinc-400"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18 }}
                  />
                ))}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-zinc-200 px-3 py-3">
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => handleAttachment(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          aria-label="Attach a file"
          className="shrink-0 rounded-full p-2.5 text-ink-muted transition-colors hover:bg-paper-sunk hover:text-ink disabled:opacity-50"
        >
          {uploading ? <Spinner className="size-[18px]" /> : <Icon name="link" size={18} />}
        </button>

        <Input
          value={text}
          onChange={(e) => handleTyping(e.target.value)}
          placeholder="Write a message…"
          aria-label="Message"
          className="rounded-full"
          autoComplete="off"
        />

        <Button
          type="submit"
          disabled={!text.trim() || sending}
          aria-label="Send message"
          className="size-11 shrink-0 !px-0"
        >
          <Icon name="send" size={17} />
        </Button>
      </form>
    </>
  )
}
