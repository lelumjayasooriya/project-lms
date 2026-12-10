import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Course, Enrollment, Lecture, Review, UserProfile } from '../lib/types'
import { bumpViews, getCourse, listPublicCourses, relatedCourses } from '../services/courses'
import { getUser } from '../services/users'
import { getEnrollment } from '../services/enrollments'
import { listReviewsForTarget, submitReview } from '../services/reviews'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { openConversation } from '../services/messages'
import { cldThumb, toEmbedUrl } from '../lib/cloudinary'
import {
  accessibleLectureIds,
  averageRating,
  cheapestLecturePrice,
  formatDate,
  formatDuration,
  formatMoney,
  lectureCount,
  totalDuration,
} from '../lib/utils'
import { Curriculum } from '../components/course/Curriculum'
import { MediaPlayer } from '../components/course/MediaPlayer'
import { RatingBreakdown, ReviewForm, ReviewList } from '../components/course/Reviews'
import { CourseCard } from '../components/course/CourseCard'
import { WishlistButton } from '../components/course/WishlistButton'
import { usePageTitle } from '../lib/usePageTitle'
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  Modal,
  PageLoader,
  Stars,
} from '../components/ui'
import { Icon } from '../components/ui/Icon'

export default function CourseDetail() {
  const { courseId } = useParams<{ courseId: string }>()
  const navigate = useNavigate()
  const { user, settings } = useAuth()
  const userId = user?.id
  const userRole = user?.role
  const { toast } = useToast()

  const [course, setCourse] = useState<Course | null>(null)
  const [instructor, setInstructor] = useState<UserProfile | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [related, setRelated] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [preview, setPreview] = useState<Lecture | null>(null)
  const [showPromo, setShowPromo] = useState(false)
  usePageTitle(course?.title ?? '')

  useEffect(() => {
    if (!courseId) return
    let alive = true
    setLoading(true)
    ;(async () => {
      const c = await getCourse(courseId).catch(() => null)
      if (!alive) return
      setCourse(c)
      setLoading(false)
      if (!c) return

      bumpViews(c.id)

      const [teacher, revs, all] = await Promise.all([
        getUser(c.instructorId).catch(() => null),
        listReviewsForTarget('course', c.id).catch(() => []),
        listPublicCourses().catch(() => []),
      ])
      if (!alive) return
      setInstructor(teacher)
      setReviews(revs)
      setRelated(relatedCourses(all, c))
    })()
    return () => {
      alive = false
    }
  }, [courseId])

  useEffect(() => {
    if (!userId || userRole !== 'student' || !courseId) return setEnrollment(null)
    getEnrollment(userId, courseId)
      .then(setEnrollment)
      .catch(() => setEnrollment(null))
  }, [userId, userRole, courseId])

  const accessible = useMemo(
    () => (course ? accessibleLectureIds(course, enrollment) : new Set<string>()),
    [course, enrollment],
  )

  const myReview = useMemo(
    () => reviews.find((r) => r.studentId === user?.id),
    [reviews, user],
  )

  if (loading) return <PageLoader label="Loading course" />

  if (!course) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink">Course not found</h1>
        <p className="mt-2 text-sm text-zinc-600">
          It may have been unpublished or removed by its instructor.
        </p>
        <ButtonLink to="/courses" className="mt-6">
          Browse courses
        </ButtonLink>
      </div>
    )
  }

  const rating = averageRating(course)
  const perLecture = cheapestLecturePrice(course)
  const hasFullAccess = enrollment?.scope === 'full'

  async function messageInstructor() {
    if (!user) return navigate('/login')
    if (!instructor) return
    if (!settings.allowPrePurchaseMessaging && !enrollment) {
      return toast('Enrol first to message this instructor.', 'info')
    }
    try {
      const id = await openConversation(user, instructor)
      navigate(`/messages/${id}`)
    } catch {
      toast('Could not open the conversation.', 'error')
    }
  }

  async function postReview(rating: number, comment: string) {
    if (!user || !course) return
    try {
      await submitReview({
        target: 'course',
        targetId: course.id,
        targetTitle: course.title,
        studentId: user.id,
        studentName: user.name,
        studentAvatar: user.avatarUrl ?? '',
        instructorId: course.instructorId,
        rating,
        comment,
        hidden: false,
      })
      setReviews(await listReviewsForTarget('course', course.id))
      toast('Thanks for your review!', 'success')
    } catch {
      toast('Could not submit your review.', 'error')
    }
  }

  function onLectureClick(lecture: Lecture, locked: boolean) {
    if (enrollment && !locked) {
      navigate(`/learn/${courseId}/player?lecture=${lecture.id}`)
      return
    }
    if (lecture.isFree && lecture.kind !== 'quiz' && lecture.kind !== 'assignment') {
      setPreview(lecture)
      return
    }
    toast('That lecture is locked. Buy the course or just this lecture.', 'info')
  }

  return (
    <>
      {/* ------------------------------------------------------------ Hero */}
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:grid lg:grid-cols-[1fr_380px] lg:gap-10 lg:px-8 lg:py-14">
          <div>
            <nav className="mb-4 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <Link to="/courses" className="hover:text-white">
                Courses
              </Link>
              <span aria-hidden>/</span>
              <Link
                to={`/courses?category=${encodeURIComponent(course.category)}`}
                className="hover:text-white"
              >
                {course.category}
              </Link>
            </nav>

            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              {course.title}
            </h1>
            <p className="mt-3 max-w-2xl text-lg text-zinc-300">{course.subtitle}</p>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {course.ratingCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <strong className="tabular-nums">{rating.toFixed(1)}</strong>
                  <Stars rating={rating} size={15} />
                  <span className="text-zinc-400">({course.ratingCount} reviews)</span>
                </span>
              )}
              <span className="text-zinc-400">
                {course.enrollmentCount.toLocaleString()} students
              </span>
              <Badge tone="brand" className="capitalize">
                {course.level}
              </Badge>
              <span className="text-zinc-400">{course.language}</span>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <Avatar name={course.instructorName} src={course.instructorAvatar} size={40} />
              <div>
                <p className="text-xs text-zinc-400">Created by</p>
                <Link
                  to={`/instructors/${course.instructorId}`}
                  className="text-sm font-bold hover:text-brand-bright"
                >
                  {course.instructorName}
                </Link>
              </div>
            </div>

            <p className="mt-4 text-xs text-zinc-500">
              Last updated {formatDate(course.updatedAt)}
            </p>
          </div>

          {/* Purchase panel — sticky on desktop, inline on mobile */}
          <aside className="mt-8 lg:mt-0">
            <div className="overflow-hidden rounded-card bg-white text-ink shadow-lift lg:sticky lg:top-24">
              <button
                onClick={() => course.promoVideoUrl && setShowPromo(true)}
                disabled={!course.promoVideoUrl}
                className="group relative block aspect-video w-full bg-paper-sunk"
                aria-label={course.promoVideoUrl ? 'Play preview video' : undefined}
              >
                {course.thumbnailUrl && (
                  <img
                    src={cldThumb(course.thumbnailUrl, 760)}
                    alt=""
                    className="size-full object-cover"
                  />
                )}
                {course.promoVideoUrl && (
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/45 text-white transition-colors group-hover:bg-ink/60">
                    <span className="flex size-14 items-center justify-center rounded-full bg-white text-ink transition-transform group-hover:scale-110">
                      <Icon name="play" size={20} filled className="ml-0.5" />
                    </span>
                    <span className="text-sm font-semibold">Preview this course</span>
                  </span>
                )}
              </button>

              <div className="p-5">
                {hasFullAccess ? (
                  <>
                    <Badge tone="dark" className="mb-3">
                      You own this course
                    </Badge>
                    <ButtonLink to={`/learn/${course.id}/player`} fullWidth size="lg">
                      <Icon name="play" size={16} filled />
                      {enrollment && enrollment.progress > 0 ? 'Continue learning' : 'Start course'}
                    </ButtonLink>
                  </>
                ) : (
                  <>
                    <div className="flex items-end gap-2.5">
                      <p className="text-3xl font-extrabold">
                        {course.price === 0 ? 'Free' : formatMoney(course.price)}
                      </p>
                      {course.pointsPrice !== null && (
                        <span className="mb-1 flex items-center gap-1 rounded-full bg-brand-tint px-2.5 py-1 text-sm font-bold text-brand">
                          <Icon name="gift" size={13} />
                          {course.pointsPrice} pts
                        </span>
                      )}
                    </div>

                    {perLecture !== null && (
                      <p className="mt-1.5 text-sm text-zinc-600">
                        Or buy single lectures from{' '}
                        <strong className="text-ink">{formatMoney(perLecture)}</strong>
                      </p>
                    )}

                    <div className="mt-4 space-y-2.5">
                      <Button
                        fullWidth
                        size="lg"
                        onClick={() =>
                          user
                            ? navigate(`/checkout/${course.id}`)
                            : navigate('/login', { state: { from: `/checkout/${course.id}` } })
                        }
                      >
                        {course.price === 0 ? 'Enrol for free' : 'Enrol now'}
                      </Button>

                      {enrollment?.scope === 'partial' && (
                        <ButtonLink to={`/learn/${course.id}/player`} variant="dark" fullWidth>
                          Go to my lectures
                        </ButtonLink>
                      )}
                    </div>
                  </>
                )}

                <ul className="mt-5 space-y-2.5 border-t border-zinc-200 pt-5 text-sm text-zinc-700">
                  <Fact icon="play" text={`${lectureCount(course)} lectures`} />
                  <Fact icon="clock" text={`${formatDuration(totalDuration(course))} of content`} />
                  <Fact icon="award" text="Certificate on completion" />
                  <Fact
                    icon="gift"
                    text={`Earn ${settings.pointsPerCompletion} point${settings.pointsPerCompletion === 1 ? '' : 's'} when you finish`}
                  />
                </ul>

                <div className="mt-4 flex items-center gap-2">
                  <Button variant="secondary" fullWidth onClick={messageInstructor}>
                    <Icon name="chat" size={16} />
                    Message the instructor
                  </Button>
                  <WishlistButton courseId={course.id} />
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* --------------------------------------------------------- Content */}
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:grid lg:grid-cols-[1fr_380px] lg:gap-10 lg:px-8">
        <div className="min-w-0 space-y-12">
          {course.outcomes.length > 0 && (
            <Card>
              <h2 className="text-xl font-bold text-ink">What you'll learn</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {course.outcomes.map((o) => (
                  <li key={o} className="flex gap-2.5 text-sm text-zinc-700">
                    <Icon name="check" size={16} className="mt-0.5 shrink-0 text-brand" strokeWidth={2.4} />
                    {o}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <section>
            <h2 className="mb-1 text-xl font-bold text-ink">Course content</h2>
            <p className="mb-4 text-sm text-zinc-600">
              {course.sections.length} sections · {lectureCount(course)} lectures ·{' '}
              {formatDuration(totalDuration(course))}
            </p>
            <Curriculum
              course={course}
              accessible={accessible}
              completed={new Set(enrollment?.completedLectureIds ?? [])}
              onSelect={onLectureClick}
            />
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-ink">Description</h2>
            <div className="space-y-4 text-[15px] leading-relaxed text-zinc-700">
              {course.description
                .split('\n')
                .filter((p) => p.trim())
                .map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
            </div>

            {course.tags.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {course.tags.map((t) => (
                  <Link key={t} to={`/courses?q=${encodeURIComponent(t)}`}>
                    <Badge tone="outline">{t}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {instructor && (
            <section>
              <h2 className="mb-4 text-xl font-bold text-ink">Your instructor</h2>
              <Card>
                <div className="flex flex-wrap items-start gap-5">
                  <Avatar name={instructor.name} src={instructor.avatarUrl} size={80} />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/instructors/${instructor.id}`}
                      className="text-lg font-bold text-ink hover:text-brand"
                    >
                      {instructor.name}
                    </Link>
                    <p className="text-sm text-zinc-600">{instructor.headline}</p>
                    {instructor.bio && (
                      <p className="mt-3 text-sm leading-relaxed text-zinc-700">{instructor.bio}</p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <ButtonLink to={`/instructors/${instructor.id}`} variant="secondary" size="sm">
                        View profile
                      </ButtonLink>
                      <Button variant="ghost" size="sm" onClick={messageInstructor}>
                        <Icon name="chat" size={15} />
                        Send a message
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            </section>
          )}

          <section>
            <h2 className="mb-5 text-xl font-bold text-ink">Student reviews</h2>

            {reviews.filter((r) => !r.hidden).length > 0 && (
              <Card className="mb-6">
                <RatingBreakdown reviews={reviews} />
              </Card>
            )}

            {user?.role === 'student' && enrollment && (
              <div className="mb-6">
                <ReviewForm
                  title="Rate this course"
                  onSubmit={postReview}
                  existing={myReview}
                />
              </div>
            )}

            {user?.role === 'student' && !enrollment && (
              <p className="mb-6 rounded-xl bg-paper-sunk px-4 py-3 text-sm text-zinc-600">
                Enrol in this course to leave a review.
              </p>
            )}

            <ReviewList reviews={reviews} emptyMessage="No reviews yet" />
          </section>
        </div>

        {/* Spacer column keeps the sticky purchase panel's grid alignment */}
        <div className="hidden lg:block" />
      </div>

      {related.length > 0 && (
        <section className="bg-paper-soft py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="mb-6 text-2xl font-bold tracking-tight text-ink">Related courses</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Free-preview lecture */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.title ?? ''}
        width="max-w-3xl"
      >
        {preview && (
          <div className="overflow-hidden rounded-xl bg-black" style={{ aspectRatio: '16/9' }}>
            <MediaPlayer lecture={preview} autoPlay />
          </div>
        )}
      </Modal>

      {/* Promo video */}
      <Modal
        open={showPromo}
        onClose={() => setShowPromo(false)}
        title="Course preview"
        width="max-w-3xl"
      >
        <div className="overflow-hidden rounded-xl bg-black" style={{ aspectRatio: '16/9' }}>
          {course.promoVideoUrl?.includes('res.cloudinary.com') ? (
            <video src={course.promoVideoUrl} controls autoPlay className="size-full" />
          ) : (
            <iframe
              src={toEmbedUrl(course.promoVideoUrl ?? '')}
              title="Course preview"
              allow="autoplay; fullscreen"
              allowFullScreen
              className="size-full border-0"
            />
          )}
        </div>
      </Modal>
    </>
  )
}

function Fact({ icon, text }: { icon: 'play' | 'clock' | 'award' | 'gift'; text: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <Icon name={icon} size={15} className="shrink-0 text-brand" />
      {text}
    </li>
  )
}
