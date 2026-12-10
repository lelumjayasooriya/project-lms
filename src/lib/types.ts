/**
 * Core domain model. Every Firestore document maps to one of these shapes.
 * Timestamps are stored as epoch milliseconds so they survive JSON round-trips
 * and sort correctly without needing Firestore Timestamp objects everywhere.
 */

export type Role = 'admin' | 'instructor' | 'student'
export type AccountStatus = 'active' | 'pending' | 'suspended'
export type Level = 'beginner' | 'intermediate' | 'advanced'
export type CourseStatus = 'draft' | 'published'
/** Admin moderation state, independent of the instructor's draft/publish state. */
export type ModerationStatus = 'approved' | 'hidden'

export interface UserProfile {
  id: string
  email: string
  name: string
  role: Role
  status: AccountStatus
  avatarUrl?: string
  headline?: string
  bio?: string
  /** Instructor-only: subject areas used by the directory filters. */
  expertise?: string[]
  website?: string
  /** Student-only: current redeemable loyalty balance. */
  points: number
  /** Student-only: saved course ids. */
  wishlist?: string[]
  /** Student-only: consecutive days with a completed lecture, and the last such day (YYYY-MM-DD). */
  streakDays?: number
  lastActiveDay?: string
  createdAt: number
}

export type LectureKind = 'video' | 'embed' | 'article' | 'resource' | 'quiz' | 'assignment'

export interface QuizQuestion {
  id: string
  text: string
  type: 'single' | 'multiple' | 'text'
  /** The choices, or for 'text' questions the accepted answers. */
  options: string[]
  /** Indexes into `options`. Unused for 'text'. */
  correct: number[]
  explanation?: string
}

export interface Quiz {
  passPercent: number
  /** 0 means unlimited. */
  maxAttempts: number
  /** 0 means untimed. */
  timeLimitMinutes: number
  questions: QuizQuestion[]
}

/** Chosen option indexes, or the typed text. */
export type QuizAnswer = number[] | string

export interface LectureResource {
  id: string
  label: string
  url: string
}

export interface Lecture {
  id: string
  title: string
  description?: string
  kind: LectureKind
  /** Cloudinary URL for uploaded video, or the raw YouTube/Vimeo URL for embeds. */
  contentUrl?: string
  /** Rich text / markdown-ish body for `article` lectures. */
  body?: string
  imageUrl?: string
  quiz?: Quiz
  durationMinutes: number
  resources: LectureResource[]
  /** Free lectures are previewable by anyone and never charged. */
  isFree: boolean
  /** Money price for buying this single lecture. 0 means not sold separately. */
  price: number
  /** Loyalty cost for this single lecture. null means not redeemable. */
  pointsPrice: number | null
}

/**
 * The part of a lecture worth paying for. For anything but free previews it is
 * stored at courses/{id}/content/{lectureId}, which only buyers can read.
 */
export type LectureContent = Pick<
  Lecture,
  'contentUrl' | 'body' | 'imageUrl' | 'quiz' | 'resources'
>

export interface Section {
  id: string
  title: string
  lectures: Lecture[]
}

export interface Course {
  id: string
  instructorId: string
  instructorName: string
  instructorAvatar?: string
  title: string
  subtitle: string
  description: string
  category: string
  tags: string[]
  thumbnailUrl: string
  promoVideoUrl?: string
  level: Level
  language: string
  outcomes: string[]
  sections: Section[]
  /** Bundle price for the whole course. */
  price: number
  /** Loyalty cost for the whole course. null means not redeemable. */
  pointsPrice: number | null
  status: CourseStatus
  moderation: ModerationStatus
  featured: boolean
  /** Denormalised aggregates, recomputed on write so lists stay cheap to read. */
  ratingSum: number
  ratingCount: number
  enrollmentCount: number
  views: number
  createdAt: number
  updatedAt: number
}

/**
 * One row per student↔course pair. Also carries the instructor assignment,
 * which is what powers "My Instructors" and "My Students".
 */
export interface Enrollment {
  id: string
  studentId: string
  studentName: string
  studentAvatar?: string
  courseId: string
  courseTitle: string
  courseThumbnail: string
  instructorId: string
  instructorName: string
  /** Whole-course access vs. a set of individually purchased lectures. */
  scope: 'full' | 'partial'
  /** Populated when scope is 'partial'. */
  lectureIds: string[]
  completedLectureIds: string[]
  /** 0–100, over the lectures the student actually has access to. */
  progress: number
  lastLectureId?: string
  completedAt?: number
  /** Guards against paying out loyalty points twice for one course. */
  pointsAwarded: boolean
  certificateId?: string
  createdAt: number
  updatedAt: number
}

export type PaymentMethod = 'money' | 'points'
export type OrderStatus = 'pending' | 'paid' | 'rejected' | 'refunded'

export interface Transaction {
  id: string
  studentId: string
  studentName: string
  courseId: string
  courseTitle: string
  instructorId: string
  instructorName: string
  method: PaymentMethod
  /** Money charged, in whole currency units. 0 for points redemptions. */
  amount: number
  /** Points spent. 0 for money purchases. */
  points: number
  scope: 'full' | 'partial'
  lectureIds: string[]
  /** Missing on orders placed before approvals existed — treat those as paid. */
  status?: OrderStatus
  couponCode?: string
  /** Bank reference or similar, typed by the student for the approver. */
  reference?: string
  receiptUrl?: string
  /** Platform commission, frozen when the order is paid. */
  feePercent?: number
  createdAt: number
}

export type PointsReason =
  | 'course-completion'
  | 'redemption'
  | 'admin-adjustment'
  | 'signup-bonus'
  | 'expiry'
  | 'refund'

export interface PointsEntry {
  id: string
  studentId: string
  studentName: string
  /** Positive for earned, negative for spent. */
  delta: number
  balanceAfter: number
  reason: PointsReason
  note: string
  courseId?: string
  createdAt: number
}

export interface Conversation {
  id: string
  /** Always [studentId, instructorId] — also used to build the doc id. */
  participantIds: string[]
  participants: Record<
    string,
    { name: string; avatarUrl?: string; role: Role }
  >
  lastMessage: string
  lastMessageAt: number
  lastSenderId: string
  /** userId → count of messages they have not read. */
  unread: Record<string, number>
  createdAt: number
}

export interface Message {
  id: string
  conversationId: string
  senderId: string
  senderName: string
  text: string
  attachmentUrl?: string
  attachmentName?: string
  createdAt: number
  readBy: string[]
}

export interface Review {
  id: string
  /** A review targets either a course or an instructor. */
  target: 'course' | 'instructor'
  targetId: string
  targetTitle: string
  studentId: string
  studentName: string
  studentAvatar?: string
  /** Denormalised so the instructor dashboard can list reviews in one query. */
  instructorId: string
  rating: number
  comment: string
  reply?: string
  repliedAt?: number
  hidden: boolean
  createdAt: number
}

/** Singleton document at settings/platform — the admin's global control panel. */
export interface PlatformSettings {
  pointsPerCompletion: number
  signupBonusPoints: number
  /** Days until earned points expire. 0 disables expiry. */
  pointsExpiryDays: number
  /** When false, students may only message instructors they have bought from. */
  allowPrePurchaseMessaging: boolean
  /** New instructor accounts land in 'pending' and cannot publish until approved. */
  requireInstructorApproval: boolean
  /**
   * 'manual' parks paid orders until an admin approves them. 'instant' grants
   * access without any payment and is only meant for demos.
   */
  paymentMode: 'manual' | 'instant'
  /** Shown at checkout while paymentMode is 'manual'. */
  paymentInstructions: string
  platformFeePercent: number
  categories: string[]
  /** Site-wide notice above the navbar. Empty hides it. */
  banner: string
  currency: string
  updatedAt: number
}

/** Public, immutable proof of completion. Shares its id with the enrollment. */
export interface Certificate {
  id: string
  certificateId: string
  studentName: string
  courseId: string
  courseTitle: string
  instructorName: string
  completedAt: number
}

export interface QuizAttempt {
  id: string
  studentId: string
  studentName: string
  courseId: string
  courseTitle: string
  instructorId: string
  lectureId: string
  lectureTitle: string
  score: number
  passed: boolean
  createdAt: number
}

/** One per student↔assignment pair; resubmitting replaces it. */
export interface Submission {
  id: string
  studentId: string
  studentName: string
  courseId: string
  courseTitle: string
  instructorId: string
  lectureId: string
  lectureTitle: string
  text: string
  fileUrl: string
  status: 'submitted' | 'graded' | 'returned'
  /** 0–100, set by the instructor. */
  grade?: number
  feedback?: string
  createdAt: number
  updatedAt: number
}

export interface Answer {
  id: string
  authorId: string
  authorName: string
  isInstructor: boolean
  text: string
  createdAt: number
}

export interface Question {
  id: string
  courseId: string
  courseTitle: string
  instructorId: string
  lectureId: string
  lectureTitle: string
  studentId: string
  studentName: string
  text: string
  answers: Answer[]
  resolved: boolean
  createdAt: number
}

export interface Note {
  id: string
  studentId: string
  courseId: string
  lectureId: string
  text: string
  /** Playback position in seconds, for uploaded videos. */
  at?: number
  createdAt: number
}

export interface Announcement {
  id: string
  courseId: string
  courseTitle: string
  instructorId: string
  instructorName: string
  title: string
  body: string
  createdAt: number
}

export interface LiveSession {
  id: string
  courseId: string
  courseTitle: string
  instructorId: string
  instructorName: string
  title: string
  url: string
  startsAt: number
  durationMinutes: number
  createdAt: number
}

/** Document id is the uppercased code. */
export interface Coupon {
  id: string
  percentOff: number
  /** Empty means every course. */
  courseId: string
  courseTitle: string
  instructorId: string
  active: boolean
  /** 0 means never / unlimited. */
  expiresAt: number
  maxUses: number
  uses: number
  createdAt: number
}

export interface Payout {
  id: string
  instructorId: string
  instructorName: string
  amount: number
  /** Where to send the money, as typed by the instructor. */
  details: string
  status: 'requested' | 'paid' | 'rejected'
  createdAt: number
}

export interface Notification {
  id: string
  userId: string
  fromId: string
  title: string
  body: string
  /** In-app path. */
  link: string
  read: boolean
  createdAt: number
}
