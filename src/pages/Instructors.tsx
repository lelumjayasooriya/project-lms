import { useEffect, useMemo, useState } from 'react'
import type { Course, Review, UserProfile } from '../lib/types'
import { listInstructors } from '../services/users'
import { listPublicCourses } from '../services/courses'
import { listAllReviews } from '../services/reviews'
import { useAuth } from '../context/AuthContext'
import { InstructorCard, type InstructorStats } from '../components/instructor/InstructorCard'
import { CardSkeleton, EmptyState, Input, Select } from '../components/ui'
import { Icon } from '../components/ui/Icon'

type Sort = 'students' | 'rating' | 'courses' | 'name'

export default function Instructors() {
  const { settings } = useAuth()
  const [instructors, setInstructors] = useState<UserProfile[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)

  const [term, setTerm] = useState('')
  const [category, setCategory] = useState('')
  const [minRating, setMinRating] = useState(0)
  const [sort, setSort] = useState<Sort>('students')

  useEffect(() => {
    let alive = true
    Promise.all([
      listInstructors(200),
      listPublicCourses(),
      listAllReviews().catch(() => [] as Review[]),
    ])
      .then(([i, c, r]) => {
        if (!alive) return
        setInstructors(i)
        setCourses(c)
        setReviews(r)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const enriched = useMemo(() => {
    return instructors
      .filter((i) => i.status !== 'suspended')
      .map((instructor) => {
        const own = courses.filter((c) => c.instructorId === instructor.id)
        const revs = reviews.filter((r) => r.instructorId === instructor.id && !r.hidden)
        const stats: InstructorStats = {
          courses: own.length,
          students: own.reduce((s, c) => s + c.enrollmentCount, 0),
          rating: revs.length ? revs.reduce((s, r) => s + r.rating, 0) / revs.length : 0,
          reviews: revs.length,
        }
        return { instructor, stats, categories: [...new Set(own.map((c) => c.category))] }
      })
  }, [instructors, courses, reviews])

  const results = useMemo(() => {
    const t = term.trim().toLowerCase()
    return enriched
      .filter((e) => {
        if (t) {
          const hay = [e.instructor.name, e.instructor.headline, ...(e.instructor.expertise ?? [])]
            .join(' ')
            .toLowerCase()
          if (!hay.includes(t)) return false
        }
        if (category && !e.categories.includes(category)) return false
        if (minRating && e.stats.rating < minRating) return false
        return true
      })
      .sort((a, b) => {
        switch (sort) {
          case 'rating':
            return b.stats.rating - a.stats.rating || b.stats.reviews - a.stats.reviews
          case 'courses':
            return b.stats.courses - a.stats.courses
          case 'name':
            return a.instructor.name.localeCompare(b.instructor.name)
          default:
            return b.stats.students - a.stats.students
        }
      })
  }, [enriched, term, category, minRating, sort])

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <header className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Browse instructors
        </h1>
        <p className="mt-2 max-w-2xl text-zinc-600">
          Every instructor on Lumen. Open a profile to see their full catalogue, read reviews, and
          start a conversation.
        </p>
      </header>

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Icon
            name="search"
            size={17}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
          />
          <Input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search instructors…"
            aria-label="Search instructors"
            className="pl-10"
          />
        </div>

        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {settings.categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>

        <Select
          value={String(minRating)}
          onChange={(e) => setMinRating(Number(e.target.value))}
          aria-label="Filter by rating"
        >
          <option value="0">Any rating</option>
          <option value="4.5">4.5 &amp; up</option>
          <option value="4">4.0 &amp; up</option>
          <option value="3.5">3.5 &amp; up</option>
        </Select>

        <Select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label="Sort instructors"
        >
          <option value="students">Most students</option>
          <option value="rating">Highest rated</option>
          <option value="courses">Most courses</option>
          <option value="name">Name A–Z</option>
        </Select>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon="users"
          title="No instructors match"
          description="Try a different search term or clear the filters."
        />
      ) : (
        <>
          <p className="mb-5 text-sm text-zinc-600">
            {results.length} instructor{results.length === 1 ? '' : 's'}
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {results.map(({ instructor, stats }) => (
              <InstructorCard key={instructor.id} instructor={instructor} stats={stats} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
