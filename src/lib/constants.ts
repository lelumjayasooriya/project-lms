import type { Level, PlatformSettings } from './types'

export const CATEGORIES = [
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
} as const

/** Where each role lands after signing in. */
export const HOME_FOR_ROLE = {
  admin: '/admin',
  instructor: '/teach',
  student: '/learn',
} as const
