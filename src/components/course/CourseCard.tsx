import { Link } from 'react-router'
import { motion } from 'motion/react'
import type { Course } from '../../lib/types'
import { cldThumb } from '../../lib/cloudinary'
import {
  averageRating,
  cheapestLecturePrice,
  formatCompact,
  formatDuration,
  formatMoney,
  isPointsRedeemable,
  lectureCount,
  totalDuration,
} from '../../lib/utils'
import { Badge, Progress, Stars } from '../ui'
import { Icon } from '../ui/Icon'
import { WishlistButton } from './WishlistButton'

interface Props {
  course: Course
  /** When supplied the card switches to "my learning" mode with a progress bar. */
  progress?: number
  href?: string
  compact?: boolean
}

export function CourseCard({ course, progress, href, compact }: Props) {
  const rating = averageRating(course)
  const perLecture = cheapestLecturePrice(course)
  const redeemable = isPointsRedeemable(course)
  const to = href ?? `/courses/${course.id}`

  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="group relative h-full"
    >
      <Link
        to={to}
        className="flex h-full flex-col overflow-hidden rounded-card border border-zinc-200/80 bg-white shadow-soft transition-shadow duration-300 hover:shadow-lift"
      >
        <div className="relative aspect-video overflow-hidden bg-paper-sunk">
          {course.thumbnailUrl ? (
            <img
              src={cldThumb(course.thumbnailUrl, 640)}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-zinc-300">
              <Icon name="book" size={36} />
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {course.featured && <Badge tone="brand">Featured</Badge>}
            {course.price === 0 && <Badge tone="dark">Free</Badge>}
            {redeemable && (
              <Badge tone="dark" className="gap-1">
                <Icon name="gift" size={11} />
                Points
              </Badge>
            )}
          </div>

          {course.status === 'draft' && (
            <div className="absolute right-3 top-3">
              <Badge tone="outline">Draft</Badge>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-brand">
            {course.category}
          </p>

          <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-ink transition-colors group-hover:text-brand">
            {course.title}
          </h3>

          {!compact && (
            <p className="mt-1.5 line-clamp-2 text-sm text-zinc-600">{course.subtitle}</p>
          )}

          <p className="mt-2 text-xs text-zinc-500">{course.instructorName}</p>

          {progress === undefined ? (
            <>
              <div className="mt-2.5 flex items-center gap-1.5">
                {course.ratingCount > 0 ? (
                  <>
                    <span className="text-sm font-bold text-ink tabular-nums">
                      {rating.toFixed(1)}
                    </span>
                    <Stars rating={rating} />
                    <span className="text-xs text-zinc-500">
                      ({formatCompact(course.ratingCount)})
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-zinc-400">No ratings yet</span>
                )}
              </div>

              <div className="mt-2 flex items-center gap-3 text-xs text-zinc-500">
                <span className="flex items-center gap-1">
                  <Icon name="play" size={11} filled />
                  {lectureCount(course)} lectures
                </span>
                <span className="flex items-center gap-1">
                  <Icon name="clock" size={12} />
                  {formatDuration(totalDuration(course))}
                </span>
              </div>

              <div className="mt-auto flex items-end justify-between gap-2 pt-3.5">
                <div>
                  <p className="text-lg font-extrabold text-ink">
                    {course.price === 0 ? 'Free' : formatMoney(course.price)}
                  </p>
                  {perLecture !== null && (
                    <p className="text-xs text-zinc-500">
                      or lectures from {formatMoney(perLecture)}
                    </p>
                  )}
                </div>
                {course.pointsPrice !== null && (
                  <span className="flex items-center gap-1 rounded-full bg-brand-tint px-2.5 py-1 text-xs font-bold text-brand">
                    <Icon name="gift" size={12} />
                    {course.pointsPrice}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="mt-auto pt-4">
              <Progress value={progress} showLabel size="sm" />
              <p className="mt-2 text-xs font-medium text-zinc-500">
                {progress === 100 ? 'Completed — certificate ready' : 'Continue learning'}
              </p>
            </div>
          )}
        </div>
      </Link>

      {/* Outside the link: a button may not live inside an anchor. */}
      {progress === undefined && course.status === 'published' && (
        <WishlistButton courseId={course.id} className="absolute right-3 top-3" />
      )}
    </motion.article>
  )
}

export function CourseGrid({
  courses,
  progressById,
  hrefFor,
}: {
  courses: Course[]
  progressById?: Record<string, number>
  hrefFor?: (c: Course) => string
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {courses.map((c) => (
        <CourseCard
          key={c.id}
          course={c}
          progress={progressById?.[c.id]}
          href={hrefFor?.(c)}
        />
      ))}
    </div>
  )
}
