import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import type { Course, UserProfile } from '../lib/types'
import { listFeatured, listPublicCourses } from '../services/courses'
import { listInstructors } from '../services/users'
import { listAllReviews } from '../services/reviews'
import { CATEGORIES } from '../lib/constants'
import { averageRating, formatCompact, formatMoney } from '../lib/utils'
import { cldThumb } from '../lib/cloudinary'
import { CourseCard } from '../components/course/CourseCard'
import { InstructorCard } from '../components/instructor/InstructorCard'
import {
  Button,
  ButtonLink,
  CardSkeleton,
  FadeIn,
  Input,
  SectionHeader,
  Skeleton,
  Stars,
} from '../components/ui'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/AuthContext'

/**
 * The home page reads as a library: a warm paper hero with a row of book
 * spines, a browsable shelf of covers, and stacks of new arrivals. Everything
 * animates gently and degrades to static under prefers-reduced-motion (the
 * global CSS kills the transitions).
 */
export default function Home() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [featured, setFeatured] = useState<Course[]>([])
  const [allCourses, setAllCourses] = useState<Course[]>([])
  const [instructors, setInstructors] = useState<UserProfile[]>([])
  const [reviewCounts, setReviewCounts] = useState<Record<string, { sum: number; n: number }>>({})
  const [loading, setLoading] = useState(true)
  const [term, setTerm] = useState('')

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [feat, all, teachers, reviews] = await Promise.all([
          listFeatured(10),
          listPublicCourses(),
          listInstructors(60),
          listAllReviews().catch(() => []),
        ])
        if (!alive) return

        const agg: Record<string, { sum: number; n: number }> = {}
        for (const r of reviews) {
          if (r.hidden) continue
          agg[r.instructorId] ??= { sum: 0, n: 0 }
          agg[r.instructorId].sum += r.rating
          agg[r.instructorId].n += 1
        }

        setFeatured(feat)
        setAllCourses(all)
        setInstructors(teachers)
        setReviewCounts(agg)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const stats = useMemo(() => {
    const students = allCourses.reduce((s, c) => s + c.enrollmentCount, 0)
    const rated = allCourses.filter((c) => c.ratingCount > 0)
    const avg = rated.length ? rated.reduce((s, c) => s + averageRating(c), 0) / rated.length : 0
    return { courses: allCourses.length, students, instructors: instructors.length, avg }
  }, [allCourses, instructors])

  const newArrivals = useMemo(
    () => [...allCourses].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4),
    [allCourses],
  )

  const topInstructors = useMemo(() => {
    return [...instructors]
      .map((i) => {
        const courses = allCourses.filter((c) => c.instructorId === i.id)
        const agg = reviewCounts[i.id]
        return {
          instructor: i,
          stats: {
            courses: courses.length,
            students: courses.reduce((s, c) => s + c.enrollmentCount, 0),
            rating: agg?.n ? agg.sum / agg.n : 0,
            reviews: agg?.n ?? 0,
          },
        }
      })
      .sort((a, b) => b.stats.students - a.stats.students || b.stats.rating - a.stats.rating)
      .slice(0, 4)
  }, [instructors, allCourses, reviewCounts])

  const testimonialCourses = useMemo(
    () =>
      allCourses.length
        ? [...allCourses]
            .filter((c) => c.ratingCount > 2)
            .sort((a, b) => averageRating(b) - averageRating(a))
            .slice(0, 3)
        : [],
    [allCourses],
  )

  function search(e: React.FormEvent) {
    e.preventDefault()
    navigate(`/courses?q=${encodeURIComponent(term.trim())}`)
  }

  return (
    <>
      {/* ------------------------------------------------------------ Hero */}
      <section className="relative overflow-hidden border-b border-zinc-200 bg-paper-soft">
        {/* Faint ruled-paper texture, pure CSS. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent, transparent 31px, rgba(10,10,10,0.045) 31px, rgba(10,10,10,0.045) 32px)',
          }}
        />

        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:px-8 lg:py-24">
          <div>
            <FadeIn>
              <p className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-muted">
                <Icon name="book" size={13} className="text-brand" />
                Buy the whole course — or just the lecture you need
              </p>
            </FadeIn>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6 font-display text-4xl font-semibold leading-[1.06] tracking-tight text-ink text-balance sm:text-5xl lg:text-6xl"
            >
              A library for everything you want to learn.
            </motion.h1>

            <FadeIn delay={0.12}>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-600">
                Courses shelved like books: browse by subject, take one home whole or a chapter at
                a time, and earn points toward your next read.
              </p>
            </FadeIn>

            <FadeIn delay={0.2}>
              <form onSubmit={search} className="mt-8 flex max-w-lg gap-2">
                <div className="relative flex-1">
                  <Icon
                    name="search"
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400"
                  />
                  <Input
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="Search the shelves…"
                    aria-label="Search courses"
                    className="h-13 rounded-full border-zinc-300 bg-white pl-11 shadow-soft"
                  />
                </div>
                <Button type="submit" size="lg">
                  Search
                </Button>
              </form>
            </FadeIn>

            <FadeIn delay={0.28}>
              <dl className="mt-9 flex flex-wrap items-center gap-x-9 gap-y-4">
                <HeroStat value={formatCompact(stats.courses)} label="Courses shelved" />
                <HeroStat value={formatCompact(stats.students)} label="Enrollments" />
                <HeroStat value={formatCompact(stats.instructors)} label="Instructors" />
                {stats.avg > 0 && (
                  <div>
                    <dt className="sr-only">Average rating</dt>
                    <dd className="flex items-center gap-1.5">
                      <span className="text-2xl font-extrabold tabular-nums text-ink">
                        {stats.avg.toFixed(1)}
                      </span>
                      <Stars rating={stats.avg} size={15} />
                    </dd>
                    <p className="mt-0.5 text-sm text-zinc-500">Average rating</p>
                  </div>
                )}
              </dl>
            </FadeIn>
          </div>

          {/* Book spines — decorative, CSS only, desktop and up. */}
          <FadeIn delay={0.15} className="hidden lg:block">
            <SpineRow />
          </FadeIn>
        </div>
      </section>

      {/* ------------------------------------------------------ The shelves */}
      <section className="border-b border-zinc-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
            <span className="hidden shrink-0 items-center pr-2 text-xs font-bold uppercase tracking-widest text-zinc-400 sm:flex">
              Shelves
            </span>
            {CATEGORIES.map((cat) => (
              <Link
                key={cat}
                to={`/courses?category=${encodeURIComponent(cat)}`}
                className="shrink-0 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-ink-muted transition-colors hover:border-brand hover:text-brand"
              >
                {cat}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- Featured shelf */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="This week's shelf"
          title="Featured courses"
          description="Handpicked and highly rated — pull one down and start reading."
          action={
            <ButtonLink to="/courses" variant="secondary" size="sm">
              Browse the catalogue
              <Icon name="arrowRight" size={15} />
            </ButtonLink>
          }
        />

        {loading ? (
          <div className="flex gap-6 overflow-hidden">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="w-40 shrink-0 sm:w-44">
                <Skeleton className="aspect-[2/3] rounded-lg" />
                <Skeleton className="mt-3 h-4 w-4/5" />
                <Skeleton className="mt-2 h-3 w-3/5" />
              </div>
            ))}
          </div>
        ) : featured.length > 0 ? (
          <div>
            {/* Swipeable shelf: CSS scroll-snap, no JS. */}
            <div className="scrollbar-thin -mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto px-4 pb-2 pt-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              {featured.map((c) => (
                <BookCover key={c.id} course={c} />
              ))}
            </div>
            {/* The shelf board the books stand on. */}
            <div
              aria-hidden
              className="mx-1 h-2.5 rounded-full bg-gradient-to-b from-zinc-200 to-zinc-300 shadow-soft"
            />
          </div>
        ) : (
          <div className="rounded-card border border-dashed border-zinc-300 bg-paper-soft px-6 py-16 text-center">
            <h3 className="font-display text-lg font-semibold text-ink">The shelves are being stocked</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600">
              Our instructors are preparing their first courses. Teaching something yourself? Join
              Lumen and be first on the shelf.
            </p>
            <ButtonLink to="/signup" className="mt-5">
              Become an instructor
            </ButtonLink>
          </div>
        )}
      </section>

      {/* ----------------------------------------------------- New arrivals */}
      {(loading || newArrivals.length > 0) && (
        <section className="bg-paper-soft py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeader
              eyebrow="Just returned"
              title="New arrivals"
              description="The latest additions to the library."
            />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {loading
                ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
                : newArrivals.map((c) => <CourseCard key={c.id} course={c} />)}
            </div>
          </div>
        </section>
      )}

      {/* ----------------------------------------------------- How it works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <SectionHeader eyebrow="How it works" title="Four steps, start to certificate" />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: 'search' as const,
              title: 'Find your course',
              text: 'Browse the shelves by subject, or search for exactly the skill you are after.',
            },
            {
              icon: 'dollar' as const,
              title: 'Take it home your way',
              text: 'Buy the whole course, pick single lectures, or redeem your loyalty points.',
            },
            {
              icon: 'play' as const,
              title: 'Learn at your pace',
              text: 'Progress saves automatically and always reopens to the page you left.',
            },
            {
              icon: 'award' as const,
              title: 'Earn your next one',
              text: 'Finishing earns a certificate and points to spend on the next course.',
            },
          ].map((step, i) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="rounded-card border border-zinc-200/80 bg-white p-6 shadow-soft"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-tint text-brand">
                <Icon name={step.icon} size={20} />
              </span>
              <p className="mt-4 font-display text-3xl font-semibold text-zinc-200">
                {String(i + 1).padStart(2, '0')}
              </p>
              <h3 className="mt-1 text-base font-bold text-ink">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">{step.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------- Top instructors */}
      <section className="bg-paper-soft py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="The authors"
            title="Learn from people worth reading"
            description="Every course has a person behind it. Browse instructors and message them directly."
            action={
              <ButtonLink to="/instructors" variant="secondary" size="sm">
                All instructors
                <Icon name="arrowRight" size={15} />
              </ButtonLink>
            }
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
              : topInstructors.map(({ instructor, stats }) => (
                  <InstructorCard key={instructor.id} instructor={instructor} stats={stats} />
                ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ Margin notes */}
      {testimonialCourses.length > 0 && (
        <section className="bg-ink py-16 text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8">
              <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-brand-bright">
                Margin notes
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                What readers are saying
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {testimonialCourses.map((c, i) => (
                <motion.figure
                  key={c.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.1 }}
                  className="rounded-card bg-white/5 p-6 ring-1 ring-white/10"
                >
                  <Stars rating={averageRating(c)} size={16} />
                  <blockquote className="mt-3.5 font-display text-base leading-relaxed text-zinc-300">
                    “{c.subtitle}”
                  </blockquote>
                  <figcaption className="mt-4 border-t border-white/10 pt-3.5">
                    <Link
                      to={`/courses/${c.id}`}
                      className="text-sm font-bold transition-colors hover:text-brand-bright"
                    >
                      {c.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {c.ratingCount} reviews · {c.instructorName}
                    </p>
                  </figcaption>
                </motion.figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* -------------------------------------------------------------- CTA */}
      {!user && (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-card bg-brand px-6 py-14 text-center text-white shadow-brand sm:px-12">
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Get your library card
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-base text-white/90">
              Signing up is free and comes with welcome points to spend on your first course.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <ButtonLink to="/signup" variant="secondary" size="lg">
                Join the library
              </ButtonLink>
              <ButtonLink
                to="/signup?role=instructor"
                size="lg"
                className="bg-ink text-white hover:bg-ink-soft"
              >
                Teach on Lumen
              </ButtonLink>
            </div>
          </div>
        </section>
      )}
    </>
  )
}

function HeroStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dd className="text-2xl font-extrabold tabular-nums text-ink">{value}</dd>
      <dt className="mt-0.5 text-sm text-zinc-500">{label}</dt>
    </div>
  )
}

/**
 * A course rendered as a standing book: 2:3 cover, a darkened spine edge, and
 * a lift on hover. Sits inside the scroll-snap shelf.
 */
function BookCover({ course }: { course: Course }) {
  const rating = averageRating(course)

  return (
    <Link
      to={`/courses/${course.id}`}
      className="group w-40 shrink-0 snap-start sm:w-44"
      aria-label={`${course.title} by ${course.instructorName}`}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-md rounded-r-lg bg-paper-sunk shadow-soft transition-all duration-300 group-hover:-translate-y-2 group-hover:shadow-lift">
        {course.thumbnailUrl ? (
          <img
            src={cldThumb(course.thumbnailUrl, 480)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-ink text-zinc-500">
            <Icon name="book" size={32} />
          </div>
        )}

        {/* Spine shading + hinge highlight give the flat image a binding. */}
        <div
          aria-hidden
          className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/40 to-transparent"
        />
        <div aria-hidden className="absolute inset-y-0 left-2 w-px bg-white/30" />

        <span className="absolute bottom-2 right-2 rounded-full bg-ink/85 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
          {course.price === 0 ? 'Free' : formatMoney(course.price)}
        </span>
      </div>

      <h3 className="mt-3 line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-brand">
        {course.title}
      </h3>
      <p className="mt-1 truncate text-xs text-zinc-500">{course.instructorName}</p>
      {course.ratingCount > 0 && (
        <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
          <Stars rating={rating} size={11} />
          <span className="font-semibold text-ink tabular-nums">{rating.toFixed(1)}</span>(
          {formatCompact(course.ratingCount)})
        </p>
      )}
    </Link>
  )
}

/** Decorative row of book spines for the hero — pure CSS, no assets. */
function SpineRow() {
  const spines = [
    { w: 'w-9', h: 'h-44', c: 'bg-ink', label: true },
    { w: 'w-7', h: 'h-52', c: 'bg-brand' },
    { w: 'w-10', h: 'h-40', c: 'bg-white border border-zinc-300' },
    { w: 'w-6', h: 'h-56', c: 'bg-ink-muted' },
    { w: 'w-9', h: 'h-48', c: 'bg-brand-tint-strong' },
    { w: 'w-7', h: 'h-42', c: 'bg-zinc-300', lean: true },
    { w: 'w-10', h: 'h-52', c: 'bg-white border border-zinc-300' },
    { w: 'w-8', h: 'h-46', c: 'bg-brand' },
    { w: 'w-6', h: 'h-40', c: 'bg-ink' },
  ]

  return (
    <div aria-hidden className="select-none">
      <div className="flex items-end justify-center gap-1.5">
        {spines.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
            className={`${s.w} ${s.h} ${s.c} relative rounded-t-sm shadow-soft ${
              s.lean ? 'origin-bottom -rotate-6' : ''
            }`}
          >
            {/* Spine ridges */}
            <div className="absolute inset-x-1.5 top-3 h-px bg-white/25" />
            <div className="absolute inset-x-1.5 top-5 h-px bg-white/25" />
            {s.label && (
              <div className="absolute inset-x-1 bottom-4 h-6 rounded-[2px] bg-brand" />
            )}
          </motion.div>
        ))}
      </div>
      <div className="mx-auto mt-0 h-3 max-w-md rounded-full bg-gradient-to-b from-zinc-300 to-zinc-400 shadow-lift" />
      <p className="mt-6 text-center font-display text-sm italic text-zinc-500">
        “A reader lives a thousand lives.”
      </p>
    </div>
  )
}
