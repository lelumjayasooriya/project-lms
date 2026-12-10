import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { AuthError } from '../../services/users'
import { HOME_FOR_ROLE } from '../../lib/constants'
import { cn } from '../../lib/utils'
import { AuthLayout } from './AuthLayout'
import { Button, Field, Input, Textarea } from '../../components/ui'
import { GoogleButton } from './GoogleButton'
import { PasswordInput } from './PasswordInput'
import { Icon } from '../../components/ui/Icon'

type Role = 'student' | 'instructor'

export default function Signup() {
  const { signUp, signInWithGoogle, settings } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const [role, setRole] = useState<Role>(params.get('role') === 'instructor' ? 'instructor' : 'student')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [headline, setHeadline] = useState('')
  const [bio, setBio] = useState('')
  const [expertise, setExpertise] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function toggleExpertise(cat: string) {
    setExpertise((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (password.length < 6) {
      return setError('Password must be at least 6 characters.')
    }

    setBusy(true)
    try {
      const profile = await signUp({
        name,
        email,
        password,
        role,
        headline: role === 'instructor' ? headline : '',
        bio: role === 'instructor' ? bio : '',
        expertise: role === 'instructor' ? expertise : [],
      })
      navigate(HOME_FOR_ROLE[profile.role], { replace: true })
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not create your account.')
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setError('')
    try {
      const profile = await signInWithGoogle(role)
      navigate(HOME_FOR_ROLE[profile.role], { replace: true })
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not create your account.')
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle={
        role === 'student'
          ? `Start learning today — new students get ${settings.signupBonusPoints} bonus points.`
          : 'Share what you know and start earning.'
      }
      wide={role === 'instructor'}
      footer={
        <p className="text-sm text-zinc-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            Log in
          </Link>
        </p>
      }
    >
      <div className="mb-6 grid grid-cols-2 gap-2.5">
        <RoleCard
          active={role === 'student'}
          onClick={() => setRole('student')}
          icon="book"
          title="I'm a student"
          text="Buy courses, track progress, earn points"
        />
        <RoleCard
          active={role === 'instructor'}
          onClick={() => setRole('instructor')}
          icon="users"
          title="I'm an instructor"
          text="Publish courses and teach students"
        />
      </div>

      <form onSubmit={submit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium text-brand">
            {error}
          </p>
        )}

        <Field label="Full name" htmlFor="name" required>
          <Input
            id="name"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jordan Blake"
          />
        </Field>

        <Field label="Email" htmlFor="email" required>
          <Input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field label="Password" htmlFor="password" required hint="At least 6 characters.">
          <PasswordInput
            id="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Choose a password"
          />
        </Field>

        {role === 'instructor' && (
          <>
            <Field
              label="Headline"
              htmlFor="headline"
              hint="One line shown on your profile and course cards."
            >
              <Input
                id="headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Senior Product Designer · 10 years teaching"
              />
            </Field>

            <Field label="Bio" htmlFor="bio">
              <Textarea
                id="bio"
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell students about your background and how you teach."
              />
            </Field>

            <Field label="Areas of expertise" hint="Helps students find you in the directory.">
              <div className="flex flex-wrap gap-2">
                {settings.categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleExpertise(c)}
                    aria-pressed={expertise.includes(c)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                      expertise.includes(c)
                        ? 'border-brand bg-brand text-white'
                        : 'border-zinc-300 text-zinc-600 hover:border-ink hover:text-ink',
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </Field>

            {settings.requireInstructorApproval && (
              <p className="rounded-xl bg-paper-sunk px-4 py-3 text-sm text-zinc-600">
                New instructor accounts are reviewed by an administrator before courses can be
                published.
              </p>
            )}
          </>
        )}

        <Button type="submit" fullWidth size="lg" loading={busy}>
          Create account
        </Button>

        <GoogleButton onClick={google} />

        <p className="text-center text-xs text-zinc-500">
          By signing up you agree to our{' '}
          <Link to="/terms" className="underline hover:text-ink">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="underline hover:text-ink">
            Privacy Policy
          </Link>
          .
        </p>
      </form>
    </AuthLayout>
  )
}

function RoleCard({
  active,
  onClick,
  icon,
  title,
  text,
}: {
  active: boolean
  onClick: () => void
  icon: 'book' | 'users'
  title: string
  text: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-xl border-2 p-4 text-left transition-all duration-200',
        active
          ? 'border-brand bg-brand-tint'
          : 'border-zinc-200 hover:border-zinc-300 hover:bg-paper-soft',
      )}
    >
      <Icon name={icon} size={20} className={active ? 'text-brand' : 'text-zinc-400'} />
      <p className="mt-2 text-sm font-bold text-ink">{title}</p>
      <p className="mt-0.5 text-xs leading-snug text-zinc-500">{text}</p>
    </button>
  )
}
