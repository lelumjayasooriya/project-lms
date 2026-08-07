import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Enrollment, UserProfile } from '../../lib/types'
import { listEnrollmentsForStudent } from '../../services/enrollments'
import { getUser } from '../../services/users'
import { openConversation } from '../../services/messages'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { PageHeader } from '../../components/layout/Shell'
import { Avatar, Button, ButtonLink, Card, EmptyState, PageLoader } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function MyInstructors() {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [profiles, setProfiles] = useState<Record<string, UserProfile>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let alive = true
    ;(async () => {
      try {
        const list = await listEnrollmentsForStudent(user.id)
        if (!alive) return
        setEnrollments(list)

        const ids = [...new Set(list.map((e) => e.instructorId))]
        const loaded = await Promise.all(ids.map((id) => getUser(id).catch(() => null)))
        if (!alive) return
        setProfiles(
          Object.fromEntries(
            loaded.filter((p): p is UserProfile => Boolean(p)).map((p) => [p.id, p]),
          ),
        )
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [user])

  /** One entry per instructor, carrying every course bought from them. */
  const grouped = useMemo(() => {
    const map = new Map<string, { instructorId: string; name: string; courses: Enrollment[] }>()
    for (const e of enrollments) {
      const entry = map.get(e.instructorId) ?? {
        instructorId: e.instructorId,
        name: e.instructorName,
        courses: [],
      }
      entry.courses.push(e)
      map.set(e.instructorId, entry)
    }
    return [...map.values()].sort((a, b) => b.courses.length - a.courses.length)
  }, [enrollments])

  async function message(instructorId: string) {
    if (!user) return
    const profile = profiles[instructorId]
    if (!profile) return toast('Could not load that instructor.', 'error')
    try {
      const id = await openConversation(user, profile)
      navigate(`/messages/${id}`)
    } catch {
      toast('Could not open the conversation.', 'error')
    }
  }

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="My instructors"
        description="Everyone you've bought a course from. You're automatically assigned when you enrol."
      />

      {grouped.length === 0 ? (
        <EmptyState
          icon="users"
          title="No instructors yet"
          description="Buy a course and its instructor is assigned to you automatically."
          action={<ButtonLink to="/instructors">Browse instructors</ButtonLink>}
        />
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => {
            const profile = profiles[group.instructorId]
            return (
              <Card key={group.instructorId}>
                <div className="flex flex-wrap items-start gap-5">
                  <Avatar name={group.name} src={profile?.avatarUrl} size={64} />

                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/instructors/${group.instructorId}`}
                      className="text-lg font-bold text-ink hover:text-brand"
                    >
                      {group.name}
                    </Link>
                    {profile?.headline && (
                      <p className="text-sm text-zinc-600">{profile.headline}</p>
                    )}

                    <p className="mt-3 text-xs font-bold uppercase tracking-wide text-zinc-500">
                      Courses you bought ({group.courses.length})
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {group.courses.map((e) => (
                        <li key={e.id}>
                          <Link
                            to={`/learn/${e.courseId}/player`}
                            className="group flex items-center gap-2.5 text-sm text-zinc-700 hover:text-brand"
                          >
                            <Icon name="play" size={12} filled className="shrink-0 text-brand" />
                            <span className="truncate">{e.courseTitle}</span>
                            <span className="shrink-0 text-xs text-zinc-400">
                              {e.progress}%{e.scope === 'partial' && ' · partial'}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <Button size="sm" onClick={() => message(group.instructorId)}>
                        <Icon name="chat" size={15} />
                        Message
                      </Button>
                      <ButtonLink
                        to={`/instructors/${group.instructorId}`}
                        variant="secondary"
                        size="sm"
                      >
                        View profile
                      </ButtonLink>
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
