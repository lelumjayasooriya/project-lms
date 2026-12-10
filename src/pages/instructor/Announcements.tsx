import { useState, type FormEvent } from 'react'
import { deleteAnnouncement, listAnnouncements, postAnnouncement } from '../../services/community'
import { listCoursesByInstructor } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useRows } from '../../lib/useRows'
import { formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { CourseSelect } from '../../components/course/CourseSelect'
import { Button, Card, EmptyState, Field, Input, PageLoader, Textarea } from '../../components/ui'

const load = (instructorId: string) => listAnnouncements({ instructorId })

export default function Announcements() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [posts, setPosts] = useRows(load)
  const [courses] = useRows(listCoursesByInstructor)
  const [courseId, setCourseId] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)

  if (!posts || !courses) return <PageLoader />

  async function post(e: FormEvent) {
    e.preventDefault()
    const course = courses?.find((c) => c.id === courseId)
    if (!user || !course || !posts) return
    setBusy(true)
    try {
      const saved = await postAnnouncement({
        courseId,
        courseTitle: course.title,
        instructorId: user.id,
        instructorName: user.name,
        title: title.trim(),
        body: body.trim(),
      })
      setPosts([saved, ...posts])
      setTitle('')
      setBody('')
      toast('Announcement posted. Your students have been notified.', 'success')
    } catch {
      toast('Could not post that announcement.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    try {
      await deleteAnnouncement(id)
      setPosts((prev) => prev?.filter((p) => p.id !== id) ?? null)
    } catch {
      toast('Could not delete that announcement.', 'error')
    }
  }

  return (
    <>
      <PageHeader title="Announcements" description="Tell everyone in a course something new." />

      <Card className="mb-7">
        <form onSubmit={post} className="space-y-4">
          <CourseSelect courses={courses} value={courseId} onChange={setCourseId} />
          <Field label="Title" htmlFor="news-title" required>
            <Input
              id="news-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <Field label="Message" htmlFor="news-body" required>
            <Textarea
              id="news-body"
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" loading={busy}>
            Post announcement
          </Button>
        </form>
      </Card>

      {posts.length === 0 ? (
        <EmptyState icon="megaphone" title="Nothing announced yet" />
      ) : (
        <div className="space-y-4">
          {posts.map((p) => (
            <Card key={p.id}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-zinc-500">
                    {p.courseTitle} · {formatDate(p.createdAt)}
                  </p>
                  <h2 className="mt-1 text-base font-bold text-ink">{p.title}</h2>
                </div>
                <Button size="sm" variant="ghost" onClick={() => remove(p.id)}>
                  Delete
                </Button>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">{p.body}</p>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
