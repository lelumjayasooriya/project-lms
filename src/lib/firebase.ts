import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

/**
 * Configuration is strictly environment-driven: copy .env.example to .env and
 * fill it in. Missing values fail fast at startup with a message naming every
 * absent variable — far easier to diagnose than the SDK's own errors, which
 * surface later and mention none of this.
 */
function requireEnv(key: string): string {
  const value = import.meta.env[key] as string | undefined
  if (!value) missing.push(key)
  return value ?? ''
}

const missing: string[] = []

// Local development against `npm run emulators`. The `demo-` project id is what
// the emulators run as, and cannot reach a live project even by mistake.
const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true'

export const firebaseConfig: FirebaseOptions = {
  apiKey: requireEnv('VITE_FIREBASE_API_KEY'),
  authDomain: requireEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: useEmulators ? 'demo-lumen' : requireEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: requireEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: requireEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: requireEnv('VITE_FIREBASE_APP_ID'),
  // Optional — only used when Analytics is enabled on the Firebase project.
  measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined) || undefined,
}

if (missing.length > 0) {
  throw new Error(
    `Firebase is not configured. Missing environment variable(s): ${missing.join(', ')}. ` +
      'Copy .env.example to .env, fill in your Firebase web config, and restart the dev server.',
  )
}

export const app = getApps()[0] ?? initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

/**
 * Analytics is loaded lazily and only in the browser: it pulls a sizeable
 * chunk, and it hard-fails in environments without IndexedDB.
 */
export async function initAnalytics() {
  if (typeof window === 'undefined' || useEmulators) return null
  try {
    const { getAnalytics, isSupported } = await import('firebase/analytics')
    return (await isSupported()) ? getAnalytics(app) : null
  } catch {
    return null
  }
}
