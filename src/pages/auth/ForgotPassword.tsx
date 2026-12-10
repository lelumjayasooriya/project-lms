import { useState } from 'react'
import { Link } from 'react-router'
import { AuthError, resetPassword } from '../../services/users'
import { Button, Field, Input } from '../../components/ui'
import { AuthLayout } from './AuthLayout'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await resetPassword(email)
      setSent(true)
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not send the email.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new one."
      footer={
        <Link to="/login" className="text-sm font-semibold text-brand hover:underline">
          Back to log in
        </Link>
      }
    >
      {sent ? (
        <p role="status" className="text-sm text-zinc-700">
          If <strong className="text-ink">{email.trim()}</strong> has an account, a reset link is on
          its way. Check your spam folder if it does not arrive.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium text-brand"
            >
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

          <Button type="submit" fullWidth size="lg" loading={busy}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
