import type { Course, Enrollment, Lecture, Section } from './types'

/** Joins class names, dropping falsy entries. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function formatMoney(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function formatCompact(n: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatRelative(ms: number): string {
  const diff = Date.now() - ms
  const min = Math.round(diff / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDate(ms)
}

export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

/** Flattens a course's curriculum into lecture order. */
export function allLectures(course: Pick<Course, 'sections'>): Lecture[] {
  return course.sections.flatMap((s) => s.lectures)
}

export function totalDuration(course: Pick<Course, 'sections'>): number {
  return allLectures(course).reduce((sum, l) => sum + (l.durationMinutes || 0), 0)
}

export function lectureCount(course: Pick<Course, 'sections'>): number {
  return allLectures(course).length
}

export function averageRating(course: Pick<Course, 'ratingSum' | 'ratingCount'>): number {
  return course.ratingCount ? course.ratingSum / course.ratingCount : 0
}

export function findLecture(
  course: Pick<Course, 'sections'>,
  lectureId: string,
): { lecture: Lecture; section: Section } | null {
  for (const section of course.sections) {
    const lecture = section.lectures.find((l) => l.id === lectureId)
    if (lecture) return { lecture, section }
  }
  return null
}

/**
 * The set of lectures a student may watch: everything if they hold full
 * access, otherwise their individually purchased lectures plus free previews.
 */
export function accessibleLectureIds(
  course: Pick<Course, 'sections'>,
  enrollment: Enrollment | null,
): Set<string> {
  const free = allLectures(course)
    .filter((l) => l.isFree)
    .map((l) => l.id)

  if (!enrollment) return new Set(free)
  if (enrollment.scope === 'full') return new Set(allLectures(course).map((l) => l.id))
  return new Set([...free, ...enrollment.lectureIds])
}

/**
 * Progress is measured against the lectures the student actually paid for,
 * so a partial enrollment can still reach 100% and earn its completion points.
 */
export function computeProgress(
  course: Pick<Course, 'sections'>,
  enrollment: Enrollment,
): number {
  const scope =
    enrollment.scope === 'full'
      ? allLectures(course).map((l) => l.id)
      : [...new Set([...enrollment.lectureIds])]

  if (scope.length === 0) return 0
  const done = scope.filter((id) => enrollment.completedLectureIds.includes(id)).length
  return Math.round((done / scope.length) * 100)
}

/** Cheapest non-zero individual lecture price, used for "from $X" labels. */
export function cheapestLecturePrice(course: Pick<Course, 'sections'>): number | null {
  const prices = allLectures(course)
    .filter((l) => !l.isFree && l.price > 0)
    .map((l) => l.price)
  return prices.length ? Math.min(...prices) : null
}

export function isPointsRedeemable(course: Pick<Course, 'pointsPrice' | 'sections'>): boolean {
  if (course.pointsPrice !== null && course.pointsPrice !== undefined) return true
  return allLectures(course).some((l) => l.pointsPrice !== null && l.pointsPrice !== undefined)
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

/** Stable id for a 1:1 conversation, independent of who opens it. */
export function conversationId(a: string, b: string): string {
  return [a, b].sort().join('__')
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout>
  return (...args: A) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), ms)
  }
}
