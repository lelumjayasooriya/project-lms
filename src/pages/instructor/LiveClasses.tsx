import { useState, type FormEvent } from 'react'
import { cancelSession, listLiveSessions, scheduleSession } from '../../services/community'
import { listCoursesByInstructor } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useRows } from '../../lib/useRows'
import { PageHeader } from '../../components/layout/Shell'
import { CourseSelect } from '../../components/course/CourseSelect'
import { SessionRow } from '../../components/course/SessionRow'
import { Button, Card, EmptyState, Field, Input, PageLoader } from '../../components/ui'

const load = (instructorId: string) => listLiveSessions({ instructorId })

const BLANK = { courseId: '', title: '', url: '', startsAt: '', durationMinutes: '60' }

export default function LiveClasses() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [sessions, setSessions] = useRows(load)
  const [courses] = useRows(listCoursesByInstructor)
  const [form, setForm] = useState(BLANK)
  const [busy, setBusy] = useState(false)

  if (!sessions || !courses) return <PageLoader />

  const set = (changes: Partial<typeof BLANK>) => setForm((prev) => ({ ...prev, ...changes }))

  async function schedule(e: FormEvent) {
    e.preventDefault()
    const course = courses?.find((c) => c.id === form.courseId)
    const startsAt = new Date(form.startsAt).getTime()
    if (!user || !course || !sessions) return
    if (startsAt < Date.now()) return toast('Pick a time in the future.', 'info')

    setBusy(true)
    try {
      const saved = await scheduleSession({
        courseId: course.id,
        courseTitle: course.title,
        instructorId: user.id,
        instructorName: user.name,
        title: form.title.trim(),
        url: form.url.trim(),
        startsAt,
        durationMinutes: Number(form.durationMinutes),
      })
      setSessions([...sessions, saved])
      setForm(BLANK)
      toast('Live class scheduled. Your students have been notified.', 'success')
    } catch {
      toast('Could not schedule that class.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function cancel(id: string) {
    try {
      await cancelSession(id)
      setSessions((prev) => prev?.filter((s) => s.id !== id) ?? null)
      toast('Live class removed.', 'success')
    } catch {
      toast('Could not remove that class.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Live classes"
        description="Schedule a session on Zoom, Meet or anything else with a link."
      />

      <Card className="mb-7">
        <form onSubmit={schedule} className="grid gap-4 sm:grid-cols-2">
          <CourseSelect
            courses={courses}
            value={form.courseId}
            onChange={(courseId) => set({ courseId })}
          />
          <Field label="Title" htmlFor="live-title" required>
            <Input
              id="live-title"
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              required
            />
          </Field>
          <Field label="Starts" htmlFor="live-start" required>
            <Input
              id="live-start"
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => set({ startsAt: e.target.value })}
              required
            />
          </Field>
          <Field label="Length (minutes)" htmlFor="live-length" required>
            <Input
              id="live-length"
              type="number"
              min={5}
              max={600}
              value={form.durationMinutes}
              onChange={(e) => set({ durationMinutes: e.target.value })}
              required
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Meeting link" htmlFor="live-url" required>
              <Input
                id="live-url"
                type="url"
                pattern="https?://.*"
                title="A link starting with https://"
                value={form.url}
                onChange={(e) => set({ url: e.target.value })}
                placeholder="https://"
                required
              />
            </Field>
          </div>
          <Button type="submit" loading={busy} className="sm:w-fit">
            Schedule class
          </Button>
        </form>
      </Card>

      {sessions.length === 0 ? (
        <EmptyState icon="calendar" title="No live classes scheduled" />
      ) : (
        <div className="space-y-4">
          {[...sessions]
            .sort((a, b) => b.startsAt - a.startsAt)
            .map((s) => (
              <SessionRow key={s.id} session={s}>
                <Button size="sm" variant="ghost" onClick={() => cancel(s.id)}>
                  {s.startsAt > Date.now() ? 'Cancel class' : 'Remove'}
                </Button>
              </SessionRow>
            ))}
        </div>
      )}
    </>
  )
}
