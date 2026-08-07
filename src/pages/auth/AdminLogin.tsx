import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { AuthError, signOut } from '../../services/users'
import { AuthLayout } from './AuthLayout'
import { Button, Field, Input } from '../../components/ui'
import { PasswordInput } from './PasswordInput'
import { Icon } from '../../components/ui/Icon'

/**
 * A separate door for administrators. It authenticates the same way, then
 * rejects anyone whose profile is not an admin so a student cannot reach the
 * panel by guessing the URL.
 */
export default function AdminLogin() {
  const { signIn } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const profile = await signIn(email, password)
      if (profile?.role !== 'admin') {
        await signOut()
        setError('That account does not have administrator access.')
        return
      }
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not sign you in.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Administrator access"
      subtitle="Restricted area — platform staff only."
      footer={
        <p className="text-sm text-zinc-600">
          Not an administrator?{' '}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            Regular login
          </Link>
        </p>
      }
    >
      <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-ink px-4 py-3 text-white">
        <Icon name="shield" size={18} className="shrink-0 text-brand-bright" />
        <p className="text-xs">
          Admin sessions can modify users, courses, reviews and the loyalty economy.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium text-brand">
            {error}
          </p>
        )}

        <Field label="Admin email" htmlFor="admin-email" required>
          <Input
            id="admin-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@yourcompany.com"
          />
        </Field>

        <Field label="Password" htmlFor="admin-password" required>
          <PasswordInput
            id="admin-password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <Button type="submit" fullWidth size="lg" variant="dark" loading={busy}>
          Sign in to admin panel
        </Button>
      </form>
    </AuthLayout>
  )
}
