import type { LectureKind, Level, PlatformSettings } from './types'

/** Starting list only — admins edit the live one, read it from `settings.categories`. */
const CATEGORIES = [
  'Development',
  'Design',
  'Business',
  'Data Science',
  'Marketing',
  'Photography',
  'Music',
  'Personal Growth',
] as const

export const LEVELS: { value: Level; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
]

export const LECTURE_ICONS = {
  video: 'play',
  embed: 'play',
  article: 'file',
  resource: 'link',
  quiz: 'question',
  assignment: 'clipboard',
} as const satisfies Record<LectureKind, string>

export const LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Hindi',
  'Japanese',
] as const

export const DEFAULT_SETTINGS: PlatformSettings = {
  pointsPerCompletion: 1,
  signupBonusPoints: 3,
  pointsExpiryDays: 0,
  allowPrePurchaseMessaging: true,
  requireInstructorApproval: false,
  paymentMode: 'manual',
  paymentInstructions:
    'Send your payment, then enter the reference below. Access opens once an administrator confirms it.',
  platformFeePercent: 0,
  categories: [...CATEGORIES],
  banner: '',
  currency: 'USD',
  updatedAt: 0,
}

export const COLLECTIONS = {
  users: 'users',
  courses: 'courses',
  enrollments: 'enrollments',
  transactions: 'transactions',
  points: 'pointsLedger',
  conversations: 'conversations',
  messages: 'messages',
  reviews: 'reviews',
  settings: 'settings',
  certificates: 'certificates',
  quizAttempts: 'quizAttempts',
  submissions: 'submissions',
  questions: 'questions',
  notes: 'notes',
  announcements: 'announcements',
  liveSessions: 'liveSessions',
  coupons: 'coupons',
  payouts: 'payouts',
  notifications: 'notifications',
} as const

/** Where each role lands after signing in. */
export const HOME_FOR_ROLE = {
  admin: '/admin',
  instructor: '/teach',
  student: '/learn',
} as const
