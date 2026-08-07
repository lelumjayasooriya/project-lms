import { useEffect, useMemo, useState } from 'react'
import type { Review } from '../../lib/types'
import { listReviewsForInstructor, replyToReview, summarise } from '../../services/reviews'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { PageHeader } from '../../components/layout/Shell'
import { RatingBreakdown, ReviewList } from '../../components/course/Reviews'
import { Card, PageLoader, Stat, Tabs } from '../../components/ui'

export default function InstructorReviews() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')

  useEffect(() => {
    if (!user) return
    let alive = true
    listReviewsForInstructor(user.id)
      .catch(() => [] as Review[])
      .then((list) =>
        alive && setReviews([...list].sort((a, b) => b.createdAt - a.createdAt)),
      )
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  const summary = useMemo(() => summarise(reviews), [reviews])
  const unanswered = useMemo(() => reviews.filter((r) => !r.reply && !r.hidden), [reviews])
  const courseReviews = useMemo(() => reviews.filter((r) => r.target === 'course'), [reviews])
  const aboutMe = useMemo(() => reviews.filter((r) => r.target === 'instructor'), [reviews])

  const shown =
    tab === 'unanswered' ? unanswered : tab === 'courses' ? courseReviews : tab === 'about' ? aboutMe : reviews

  async function reply(review: Review, text: string) {
    try {
      await replyToReview(review.id, text)
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, reply: text, repliedAt: Date.now() } : r)),
      )
      toast('Reply posted.', 'success')
    } catch {
      toast('Could not post your reply.', 'error')
    }
  }

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="Reviews"
        description="What students say about your courses and about you. Replies are public."
      />

      <div className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Average rating"
          value={summary.count ? summary.average.toFixed(1) : '—'}
          sub={`${summary.count} reviews`}
          accent
        />
        <Stat label="Course reviews" value={courseReviews.length} sub="about your courses" />
        <Stat label="About you" value={aboutMe.length} sub="instructor reviews" />
        <Stat label="Awaiting reply" value={unanswered.length} sub="students want an answer" />
      </div>

      {summary.count > 0 && (
        <Card className="mb-7">
          <RatingBreakdown reviews={reviews} />
        </Card>
      )}

      <Tabs
        tabs={[
          { id: 'all', label: 'All', count: reviews.length },
          { id: 'unanswered', label: 'Needs reply', count: unanswered.length },
          { id: 'courses', label: 'Courses', count: courseReviews.length },
          { id: 'about', label: 'About me', count: aboutMe.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="pt-6">
        <ReviewList
          reviews={shown}
          canReply
          onReply={reply}
          emptyMessage={tab === 'unanswered' ? 'Every review has a reply' : 'No reviews yet'}
        />
      </div>
    </>
  )
}
