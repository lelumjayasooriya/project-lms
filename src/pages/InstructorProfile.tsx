import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { Course, Review, UserProfile } from '../lib/types'
import { getUser } from '../services/users'
import { listCoursesByInstructor } from '../services/courses'
import { listReviewsForTarget, submitReview } from '../services/reviews'
import { listEnrollmentsForStudent } from '../services/enrollments'
import { openConversation } from '../services/messages'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCompact } from '../lib/utils'
import { CourseCard } from '../components/course/CourseCard'
import { RatingBreakdown, ReviewForm, ReviewList } from '../components/course/Reviews'
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageLoader,
  Stars,
  Tabs,
} from '../components/ui'
import { Icon } from '../components/ui/Icon'

export default function InstructorProfile() {
  const { instructorId } = useParams<{ instructorId: string }>()
  const navigate = useNavigate()
  const { user, settings } = useAuth()
  const { toast } = useToast()

  const [instructor, setInstructor] = useState<UserProfile | null>(null)
  const [courses, setCourses] = useState<Course[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [hasBought, setHasBought] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('courses')

  useEffect(() => {
    if (!instructorId) return
    let alive = true
    setLoading(true)
    Promise.all([
      getUser(instructorId),
      listCoursesByInstructor(instructorId, true),
      listReviewsForTarget('instructor', instructorId).catch(() => [] as Review[]),
    ])
      .then(([u, c, r]) => {
        if (!alive) return
        setInstructor(u)
        setCourses(c)
        setReviews(r)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [instructorId])

  useEffect(() => {
    if (!user || user.role !== 'student' || !instructorId) return
    listEnrollmentsForStudent(user.id)
      .then((list) => setHasBought(list.some((e) => e.instructorId === instructorId)))
      .catch(() => setHasBought(false))
  }, [user, instructorId])

  const stats = useMemo(() => {
    const students = courses.reduce((s, c) => s + c.enrollmentCount, 0)
    const visible = reviews.filter((r) => !r.hidden)
    const rating = visible.length
      ? visible.reduce((s, r) => s + r.rating, 0) / visible.length
      : 0
    return { students, rating, reviews: visible.length, courses: courses.length }
  }, [courses, reviews])

  const myReview = useMemo(() => reviews.find((r) => r.studentId === user?.id), [reviews, user])

  if (loading) return <PageLoader label="Loading profile" />

  if (!instructor || instructor.role !== 'instructor') {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink">Instructor not found</h1>
        <ButtonLink to="/instructors" className="mt-6">
          Browse instructors
        </ButtonLink>
      </div>
    )
  }

  async function message() {
    if (!user) return navigate('/login')
    if (!instructor) return
    if (!settings.allowPrePurchaseMessaging && !hasBought) {
      return toast('Enrol in one of their courses first to send a message.', 'info')
    }
    try {
      const id = await openConversation(user, instructor)
      navigate(`/messages/${id}`)
    } catch {
      toast('Could not open the conversation.', 'error')
    }
  }

  async function postReview(rating: number, comment: string) {
    if (!user || !instructor) return
    try {
      await submitReview({
        target: 'instructor',
        targetId: instructor.id,
        targetTitle: instructor.name,
        studentId: user.id,
        studentName: user.name,
        studentAvatar: user.avatarUrl ?? '',
        instructorId: instructor.id,
        rating,
        comment,
        hidden: false,
      })
      setReviews(await listReviewsForTarget('instructor', instructor.id))
      toast('Review posted. Thank you!', 'success')
    } catch {
      toast('Could not submit your review.', 'error')
    }
  }

  return (
    <>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-start gap-7">
            <Avatar name={instructor.name} src={instructor.avatarUrl} size={120} />

            <div className="min-w-0 flex-1">
              <Badge tone="brand" className="mb-2.5">
                Instructor
              </Badge>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {instructor.name}
              </h1>
              <p className="mt-2 text-lg text-zinc-300">{instructor.headline}</p>

              <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                <ProfileStat value={String(stats.courses)} label="Courses" />
                <ProfileStat value={formatCompact(stats.students)} label="Students" />
                <ProfileStat value={String(stats.reviews)} label="Reviews" />
                {stats.reviews > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xl font-extrabold tabular-nums">
                        {stats.rating.toFixed(1)}
                      </span>
                      <Stars rating={stats.rating} size={14} />
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">Instructor rating</p>
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button onClick={message}>
                  <Icon name="chat" size={16} />
                  Message {instructor.name.split(' ')[0]}
                </Button>
                {instructor.website && (
                  <a
                    href={instructor.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/10"
                  >
                    <Icon name="link" size={15} />
                    Website
                  </a>
                )}
              </div>

              {instructor.expertise && instructor.expertise.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {instructor.expertise.map((e) => (
                    <span
                      key={e}
                      className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Tabs
          tabs={[
            { id: 'courses', label: 'Courses', count: courses.length },
            { id: 'about', label: 'About' },
            { id: 'reviews', label: 'Reviews', count: stats.reviews },
          ]}
          active={tab}
          onChange={setTab}
        />

        <div className="pt-8">
          {tab === 'courses' &&
            (courses.length === 0 ? (
              <EmptyState
                icon="book"
                title="No published courses yet"
                description={`${instructor.name} has not published any courses.`}
              />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {courses.map((c) => (
                  <CourseCard key={c.id} course={c} />
                ))}
              </div>
            ))}

          {tab === 'about' && (
            <Card className="max-w-3xl">
              <h2 className="text-lg font-bold text-ink">About {instructor.name}</h2>
              <div className="mt-3 space-y-4 text-[15px] leading-relaxed text-zinc-700">
                {(instructor.bio || 'This instructor has not written a bio yet.')
                  .split('\n')
                  .filter((p) => p.trim())
                  .map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
              </div>
            </Card>
          )}

          {tab === 'reviews' && (
            <div className="max-w-3xl space-y-6">
              {stats.reviews > 0 && (
                <Card>
                  <RatingBreakdown reviews={reviews} />
                </Card>
              )}

              {user?.role === 'student' &&
                (hasBought ? (
                  <ReviewForm
                    title={`Rate ${instructor.name}`}
                    onSubmit={postReview}
                    existing={myReview}
                  />
                ) : (
                  <p className="rounded-xl bg-paper-sunk px-4 py-3 text-sm text-zinc-600">
                    Buy one of {instructor.name.split(' ')[0]}'s courses to leave an instructor
                    review.
                  </p>
                ))}

              <ReviewList reviews={reviews} emptyMessage="No instructor reviews yet" />
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function ProfileStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-zinc-400">{label}</p>
    </div>
  )
}
