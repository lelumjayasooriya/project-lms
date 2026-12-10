import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { COLLECTIONS, DEFAULT_SETTINGS } from '../lib/constants'
import type { PlatformSettings, UserProfile } from '../lib/types'
import {
  AuthError,
  getProfile,
  signIn as svcSignIn,
  signInWithGoogle as svcSignInWithGoogle,
  signOut as svcSignOut,
  signUp as svcSignUp,
  type SignUpInput,
} from '../services/users'
import { watchSettings } from '../services/settings'
import { expirePoints } from '../services/points'
import { setDefaultCurrency } from '../lib/utils'

interface AuthValue {
  user: UserProfile | null
  /** True until the first auth state resolution — routes wait on this. */
  loading: boolean
  settings: PlatformSettings
  /** Set when Firebase itself is unreachable or misconfigured. */
  configError: string | null
  signIn: (email: string, password: string) => Promise<UserProfile | null>
  signUp: (input: SignUpInput) => Promise<UserProfile>
  signInWithGoogle: (role: SignUpInput['role']) => Promise<UserProfile>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS)
  const [configError, setConfigError] = useState<string | null>(null)

  useEffect(
    () =>
      watchSettings((next) => {
        setDefaultCurrency(next.currency)
        setSettings(next)
      }),
    [],
  )

  // Once per sign-in: the ref stops StrictMode's second run from debiting twice.
  const expiredFor = useRef('')
  useEffect(() => {
    if (user?.role !== 'student' || !settings.pointsExpiryDays) return
    if (expiredFor.current === user.id) return
    expiredFor.current = user.id
    expirePoints(user, settings.pointsExpiryDays).catch(() => {})
  }, [user, settings.pointsExpiryDays])

  useEffect(() => {
    const stop = onAuthStateChanged(
      auth,
      async (fbUser) => {
        if (!fbUser) {
          setUser(null)
          setLoading(false)
          return
        }
        try {
          const profile = await getProfile(fbUser.uid)
          setUser(profile)
        } catch {
          setConfigError(
            'Could not read your profile from Firestore. Check that the database exists and rules are deployed.',
          )
          setUser(null)
        } finally {
          setLoading(false)
        }
      },
      () => {
        setConfigError('Firebase Auth is unreachable. Check the project configuration.')
        setLoading(false)
      },
    )
    return stop
  }, [])

  /**
   * Keeps the local profile in sync with Firestore so a points balance changed
   * by checkout, a completion payout, or an admin adjustment shows up live.
   */
  useEffect(() => {
    if (!user?.id) return
    return onSnapshot(
      doc(db, COLLECTIONS.users, user.id),
      (snap) => {
        // A missing profile means an admin removed the account mid-session.
        setUser(snap.exists() ? ({ ...snap.data(), id: snap.id } as UserProfile) : null)
      },
      () => {},
    )
  }, [user?.id])

  const signIn = useCallback(async (email: string, password: string) => {
    const cred = await svcSignIn(email, password)

    let profile: UserProfile | null
    try {
      profile = await getProfile(cred.user.uid)
    } catch (e) {
      // Auth succeeded but Firestore refused the profile read — almost always
      // misconfigured security rules. Log the detail for the operator and show
      // the user something actionable.
      console.error('Profile read failed after sign-in:', e)
      throw new AuthError(
        'Signed in, but your profile could not be loaded. Please try again or contact support.',
      )
    }

    setUser(profile)
    setLoading(false)
    return profile
  }, [])

  const signUp = useCallback(async (input: SignUpInput) => {
    const profile = await svcSignUp(input)
    setUser(profile)
    setLoading(false)
    return profile
  }, [])

  const signInWithGoogle = useCallback(async (role: SignUpInput['role']) => {
    const profile = await svcSignInWithGoogle(role)
    setUser(profile)
    setLoading(false)
    return profile
  }, [])

  const signOut = useCallback(async () => {
    await svcSignOut()
    setUser(null)
  }, [])

  const refresh = useCallback(async () => {
    if (!auth.currentUser) return
    setUser(await getProfile(auth.currentUser.uid))
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      settings,
      configError,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      refresh,
    }),
    [user, loading, settings, configError, signIn, signUp, signInWithGoogle, signOut, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
