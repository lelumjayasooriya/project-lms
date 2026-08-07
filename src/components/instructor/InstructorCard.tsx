import { Link } from 'react-router'
import { motion } from 'motion/react'
import type { UserProfile } from '../../lib/types'
import { formatCompact } from '../../lib/utils'
import { Avatar, Badge, Stars } from '../ui'

export interface InstructorStats {
  courses: number
  students: number
  rating: number
  reviews: number
}

export function InstructorCard({
  instructor,
  stats,
}: {
  instructor: UserProfile
  stats: InstructorStats
}) {
  return (
    <motion.article whileHover={{ y: -4 }} transition={{ duration: 0.22 }} className="h-full">
      <Link
        to={`/instructors/${instructor.id}`}
        className="flex h-full flex-col items-center rounded-card border border-zinc-200/80 bg-white p-6 text-center shadow-soft transition-shadow duration-300 hover:shadow-lift"
      >
        <Avatar name={instructor.name} src={instructor.avatarUrl} size={72} />

        <h3 className="mt-3.5 text-base font-bold text-ink">{instructor.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-zinc-600">
          {instructor.headline || 'Instructor'}
        </p>

        {stats.reviews > 0 ? (
          <div className="mt-3 flex items-center gap-1.5">
            <span className="text-sm font-bold text-ink tabular-nums">
              {stats.rating.toFixed(1)}
            </span>
            <Stars rating={stats.rating} />
            <span className="text-xs text-zinc-500">({stats.reviews})</span>
          </div>
        ) : (
          <p className="mt-3 text-xs text-zinc-400">New instructor</p>
        )}

        <div className="mt-4 flex w-full justify-center gap-5 border-t border-zinc-100 pt-4 text-center">
          <div>
            <p className="text-sm font-bold text-ink tabular-nums">{stats.courses}</p>
            <p className="text-xs text-zinc-500">Courses</p>
          </div>
          <div>
            <p className="text-sm font-bold text-ink tabular-nums">
              {formatCompact(stats.students)}
            </p>
            <p className="text-xs text-zinc-500">Students</p>
          </div>
        </div>

        {instructor.expertise && instructor.expertise.length > 0 && (
          <div className="mt-3.5 flex flex-wrap justify-center gap-1.5">
            {instructor.expertise.slice(0, 2).map((tag) => (
              <Badge key={tag} tone="neutral">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </Link>
    </motion.article>
  )
}
