import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS, DEFAULT_SETTINGS } from '../lib/constants'
import type { PlatformSettings } from '../lib/types'

const ref = () => doc(db, COLLECTIONS.settings, 'platform')

export async function getSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(ref())
    if (!snap.exists()) return DEFAULT_SETTINGS
    return { ...DEFAULT_SETTINGS, ...(snap.data() as PlatformSettings) }
  } catch {
    // Rules may block reads before sign-in; defaults keep the UI usable.
    return DEFAULT_SETTINGS
  }
}

export function watchSettings(cb: (s: PlatformSettings) => void) {
  return onSnapshot(
    ref(),
    (snap) => {
      cb(
        snap.exists()
          ? { ...DEFAULT_SETTINGS, ...(snap.data() as PlatformSettings) }
          : DEFAULT_SETTINGS,
      )
    },
    () => cb(DEFAULT_SETTINGS),
  )
}

export async function saveSettings(patch: Partial<PlatformSettings>): Promise<void> {
  await setDoc(ref(), { ...patch, updatedAt: Date.now() }, { merge: true })
}
