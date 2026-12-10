import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

/**
 * Loads a list for the signed-in user; `rows` is null until it arrives.
 * `load` must be a stable function, so define it outside the component.
 */
export function useRows<T>(load: (userId: string) => Promise<T[]>) {
  const { user } = useAuth()
  const { toast } = useToast()
  const userId = user?.id
  const [rows, setRows] = useState<T[] | null>(null)

  useEffect(() => {
    if (!userId) return
    let alive = true
    load(userId)
      .catch(() => {
        if (alive) toast('Could not load this page. Please try again.', 'error')
        return [] as T[]
      })
      .then((list) => alive && setRows(list))
    return () => {
      alive = false
    }
  }, [userId, load, toast])

  return [rows, setRows] as const
}
