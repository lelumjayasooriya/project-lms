import type {
  Coupon,
  Course,
  Enrollment,
  Lecture,
  LectureContent,
  LiveSession,
  Payout,
  PointsEntry,
  Quiz,
  QuizAnswer,
  Section,
  Transaction,
  UserProfile,
} from './types'

/** Joins class names, dropping falsy entries. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

let defaultCurrency = 'USD'

/** Called when platform settings load, so every price follows the admin's choice. */
export function setDefaultCurrency(currency: string): void {
  defaultCurrency = currency
}

export function formatMoney(amount: number, currency = defaultCurrency): string {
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

/* ------------------------------------------------------------ paid content */

/**
 * Splits a course's curriculum into what anyone may see and what must be
 * bought. Free lectures keep their content inline.
 */
export function splitContent(sections: Section[]): {
  sections: Section[]
  content: Record<string, LectureContent>
} {
  const content: Record<string, LectureContent> = {}
  return {
    content,
    sections: sections.map((section) => ({
      ...section,
      lectures: section.lectures.map((lecture) => {
        if (lecture.isFree) return lecture
        const { contentUrl = '', body = '', imageUrl = '', quiz, resources, ...meta } = lecture
        // Firestore rejects undefined, so an absent quiz must be an absent key.
        content[lecture.id] = { contentUrl, body, imageUrl, resources, ...(quiz ? { quiz } : {}) }
        return { ...meta, resources: [] }
      }),
    })),
  }
}

export function mergeContent(
  sections: Section[],
  content: Record<string, LectureContent>,
): Section[] {
  return sections.map((section) => ({
    ...section,
    lectures: section.lectures.map((lecture) => ({ ...lecture, ...content[lecture.id] })),
  }))
}

/* ----------------------------------------------------------------- quizzes */

const normalise = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

export function gradeQuiz(
  quiz: Quiz,
  answers: Record<string, QuizAnswer>,
): { score: number; passed: boolean; correctIds: string[] } {
  const correctIds = quiz.questions
    .filter((q) => {
      const given = answers[q.id]
      if (q.type === 'text') {
        return (
          typeof given === 'string' &&
          given.trim() !== '' &&
          q.options.some((o) => normalise(o) === normalise(given))
        )
      }
      return (
        Array.isArray(given) &&
        q.correct.length > 0 &&
        given.length === q.correct.length &&
        q.correct.every((i) => given.includes(i))
      )
    })
    .map((q) => q.id)

  const score = quiz.questions.length
    ? Math.round((correctIds.length / quiz.questions.length) * 100)
    : 0
  return { score, passed: quiz.questions.length > 0 && score >= quiz.passPercent, correctIds }
}

/* ------------------------------------------------------------------- money */

/** Why a coupon cannot be used on this course, or null when it can. */
export function couponProblem(coupon: Coupon | null, courseId: string): string | null {
  if (!coupon || !coupon.active) return 'That code is not valid.'
  if (coupon.courseId && coupon.courseId !== courseId) return 'That code is for another course.'
  if (coupon.expiresAt && coupon.expiresAt < Date.now()) return 'That code has expired.'
  if (coupon.maxUses && coupon.uses >= coupon.maxUses) return 'That code has been fully used.'
  return null
}

export function discounted(amount: number, percentOff: number): number {
  return Math.round(amount * (100 - percentOff)) / 100
}

export function isPaid(t: Pick<Transaction, 'status'>): boolean {
  return !t.status || t.status === 'paid'
}

/** What an instructor has earned after commission, and what is left to withdraw. */
export function payoutBalance(
  transactions: Transaction[],
  payouts: Payout[],
  currentFeePercent: number,
): { net: number; available: number } {
  const net = transactions
    .filter(isPaid)
    .reduce((sum, t) => sum + discounted(t.amount, t.feePercent ?? currentFeePercent), 0)
  const taken = payouts
    .filter((p) => p.status !== 'rejected')
    .reduce((sum, p) => sum + p.amount, 0)
  const cents = (n: number) => Math.round(n * 100) / 100
  return { net: cents(net), available: Math.max(0, cents(net - taken)) }
}

/**
 * Points one student holds past the expiry window. Spending is taken from the
 * oldest points first, so only what was earned before the cutoff and never
 * spent expires.
 */
export function expiredPoints(entries: PointsEntry[], expiryDays: number): number {
  if (!expiryDays) return 0
  const cutoff = Date.now() - expiryDays * 86_400_000
  const earnedBefore = entries
    .filter((e) => e.delta > 0 && e.createdAt < cutoff)
    .reduce((sum, e) => sum + e.delta, 0)
  const spent = entries.filter((e) => e.delta < 0).reduce((sum, e) => sum - e.delta, 0)
  return Math.max(0, earnedBefore - spent)
}

/* ------------------------------------------------------------ gamification */

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(ms: number): string {
  return new Date(ms).toLocaleDateString('en-CA')
}

/** Streak after learning at `now`; unchanged when today already counted. */
export function nextStreak(
  user: Pick<UserProfile, 'streakDays' | 'lastActiveDay'>,
  now: number,
): number {
  const days = user.streakDays ?? 0
  if (user.lastActiveDay === dayKey(now)) return days
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  return user.lastActiveDay === dayKey(yesterday.getTime()) ? days + 1 : 1
}

/** The streak to display: it is lost once a full day passes without learning. */
export function currentStreak(user: Pick<UserProfile, 'streakDays' | 'lastActiveDay'>): number {
  const next = nextStreak(user, Date.now())
  return user.lastActiveDay === dayKey(Date.now()) || next > 1 ? (user.streakDays ?? 0) : 0
}

/* --------------------------------------------------------------------- csv */

/** Quotes a CSV value, and defuses ones a spreadsheet would run as a formula. */
export function csvCell(value: string | number): string {
  const text = typeof value === 'string' && /^[=+\-@]/.test(value) ? `'${value}` : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function downloadFile(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export function downloadCsv(name: string, rows: (string | number)[][]): void {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n')
  downloadFile(`lumen-${name}-${dayKey(Date.now())}.csv`, 'text/csv', csv)
}

/** A live class as a calendar file. */
export function icsEvent(s: LiveSession): string {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const text = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\s*[\r\n]+\s*/g, ' ')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lumen//EN',
    'BEGIN:VEVENT',
    `UID:${s.id}@lumen`,
    `DTSTAMP:${stamp(s.createdAt)}`,
    `DTSTART:${stamp(s.startsAt)}`,
    `DTEND:${stamp(s.startsAt + s.durationMinutes * 60_000)}`,
    `SUMMARY:${text(s.title)}`,
    `DESCRIPTION:${text(`${s.courseTitle} ${s.url}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** Milestones a student has reached, for their dashboard. */
export function achievements(completed: number, streak: number): string[] {
  return [
    completed >= 1 && 'First course finished',
    completed >= 5 && 'Five courses finished',
    completed >= 10 && 'Ten courses finished',
    streak >= 7 && 'Week-long streak',
    streak >= 30 && 'Month-long streak',
  ].filter((name): name is string => Boolean(name))
}
