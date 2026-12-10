import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { AuthError } from '../../services/users'
import { HOME_FOR_ROLE } from '../../lib/constants'
import { AuthLayout } from './AuthLayout'
import { Button, Field, Input } from '../../components/ui'
import { GoogleButton } from './GoogleButton'
import { PasswordInput } from './PasswordInput'

export default function Login() {
  const { signIn, signInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const from = (location.state as { from?: string } | null)?.from

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const profile = await signIn(email, password)
      if (!profile) {
        setError('This account has no profile. It may have been removed by an administrator.')
        return
      }
      navigate(from ?? HOME_FOR_ROLE[profile.role], { replace: true })
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not sign you in.')
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setError('')
    try {
      const profile = await signInWithGoogle('student')
      navigate(from ?? HOME_FOR_ROLE[profile.role], { replace: true })
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not sign you in.')
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Pick up where you left off."
      footer={
        <p className="text-sm text-zinc-600">
          New to Lumen?{' '}
          <Link to="/signup" className="font-semibold text-brand hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium text-brand">
            {error}
          </p>
        )}

        <Field label="Email" htmlFor="email" required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field label="Password" htmlFor="password" required>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />
        </Field>

        <p className="text-right text-sm">
          <Link to="/forgot-password" className="font-semibold text-brand hover:underline">
            Forgot your password?
          </Link>
        </p>

        <Button type="submit" fullWidth size="lg" loading={busy}>
          Log in
        </Button>

        <GoogleButton onClick={google} />
      </form>
    </AuthLayout>
  )
}
