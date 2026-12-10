import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { HOME_FOR_ROLE } from '../../lib/constants'
import type { Role } from '../../lib/types'
import { PageLoader, ButtonLink, EmptyState } from '../ui'

/**
 * Gate for authenticated routes. `allow` restricts by role — a signed-in user
 * with the wrong role is bounced to their own dashboard rather than the login
 * page, which would otherwise look like a session failure.
 */
export function Protected({ allow, children }: { allow?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <PageLoader label="Checking your session" />

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  }

  if (user.status === 'suspended') {
    return (
      <div className="mx-auto max-w-xl px-4 py-24">
        <EmptyState
          icon="lock"
          title="Your account is suspended"
          description="An administrator has suspended this account. Contact support if you believe this is a mistake."
          action={<ButtonLink to="/">Back to home</ButtonLink>}
        />
      </div>
    )
  }

  if (allow && !allow.includes(user.role)) {
    return <Navigate to={HOME_FOR_ROLE[user.role]} replace />
  }

  return <>{children}</>
}

/** Sends an already-signed-in user away from the login/signup pages. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { state } = useLocation()
  if (loading) return <PageLoader />
  // This redirect can beat the login form's own, so it must honour `from` too.
  if (user) {
    const from = (state as { from?: string } | null)?.from
    return <Navigate to={from ?? HOME_FOR_ROLE[user.role]} replace />
  }
  return <>{children}</>
}
