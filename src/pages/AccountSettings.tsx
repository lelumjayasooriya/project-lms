import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
  AuthError,
  changePassword,
  resendVerification,
  signInMethods,
  updateUser,
} from '../services/users'
import { PasswordInput } from './auth/PasswordInput'
import { cn, formatDate } from '../lib/utils'
import { PageHeader } from '../components/layout/Shell'
import { MediaUpload } from '../components/course/MediaUpload'
import { Avatar, Badge, Button, Card, Field, Input, Textarea } from '../components/ui'
import { Icon } from '../components/ui/Icon'

/**
 * Self-service profile editing. Email and role are deliberately read-only —
 * changing an email means re-authenticating with Firebase Auth, and role
 * changes are an administrator action.
 */
export default function AccountSettings() {
  const { user, settings, refresh } = useAuth()
  const { toast } = useToast()

  const [name, setName] = useState('')
  const [headline, setHeadline] = useState('')
  const [bio, setBio] = useState('')
  const [website, setWebsite] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [expertise, setExpertise] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Seed the form once the profile lands, and re-seed if it changes elsewhere.
  useEffect(() => {
    if (!user) return
    setName(user.name)
    setHeadline(user.headline ?? '')
    setBio(user.bio ?? '')
    setWebsite(user.website ?? '')
    setAvatarUrl(user.avatarUrl ?? '')
    setExpertise(user.expertise ?? [])
  }, [user])

  if (!user) return null

  const isInstructor = user.role === 'instructor'

  function toggleExpertise(topic: string) {
    setExpertise((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    )
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return

    const trimmed = name.trim()
    if (!trimmed) {
      setError('Name cannot be empty.')
      return
    }

    setError('')
    setSaving(true)
    try {
      await updateUser(user.id, {
        name: trimmed,
        headline: headline.trim(),
        bio: bio.trim(),
        website: website.trim(),
        avatarUrl,
        ...(isInstructor ? { expertise } : {}),
      })
      await refresh()
      toast('Profile updated', 'success')
    } catch {
      setError('Could not save your profile. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Account settings"
        description="Update how you appear across the platform."
      />

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-5 text-lg font-bold text-ink">Profile</h2>

            <div className="space-y-5">
              <Field label="Full name" required htmlFor="name">
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                />
              </Field>

              <Field
                label="Headline"
                htmlFor="headline"
                hint={
                  isInstructor
                    ? 'Shown under your name in the instructor directory.'
                    : 'A short line about what you are learning.'
                }
              >
                <Input
                  id="headline"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  maxLength={90}
                  placeholder={
                    isInstructor ? 'Senior designer & educator' : 'Learning to build for the web'
                  }
                />
              </Field>

              <Field label="Bio" htmlFor="bio" hint="Markdown is not rendered — plain text only.">
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={5}
                  maxLength={1200}
                  placeholder="Tell people about your background and what you teach or study."
                />
              </Field>

              <Field label="Website" htmlFor="website">
                <Input
                  id="website"
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://example.com"
                />
              </Field>
            </div>
          </Card>

          {isInstructor && (
            <Card>
              <h2 className="text-lg font-bold text-ink">Expertise</h2>
              <p className="mt-1 mb-4 text-sm text-zinc-600">
                Pick the subjects you teach. These power the instructor directory filters.
              </p>

              <div className="flex flex-wrap gap-2">
                {settings.categories.map((topic) => {
                  const on = expertise.includes(topic)
                  return (
                    <button
                      key={topic}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleExpertise(topic)}
                      className={cn(
                        'rounded-full px-3.5 py-2 text-sm font-semibold transition-all duration-200 active:scale-[0.97]',
                        on
                          ? 'bg-brand text-white shadow-brand/30'
                          : 'bg-paper-sunk text-ink-muted hover:bg-zinc-200',
                      )}
                    >
                      {topic}
                    </button>
                  )
                })}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 text-lg font-bold text-ink">Photo</h2>

            <div className="mb-4 flex items-center gap-3">
              <Avatar name={name || user.name} src={avatarUrl} size={56} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{name || user.name}</p>
                <p className="truncate text-xs text-zinc-500">{user.email}</p>
              </div>
            </div>

            <MediaUpload
              value={avatarUrl}
              onChange={setAvatarUrl}
              kind="image"
              label="Avatar"
              hint="A square image around 400×400 works best."
            />
          </Card>

          <Card>
            <h2 className="mb-4 text-lg font-bold text-ink">Account</h2>

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Email</dt>
                <dd className="min-w-0 truncate font-semibold text-ink">{user.email}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Role</dt>
                <dd>
                  <Badge tone="muted" className="capitalize">
                    {user.role}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Status</dt>
                <dd>
                  <Badge
                    tone={user.status === 'active' ? 'neutral' : 'brand'}
                    className="capitalize"
                  >
                    {user.status}
                  </Badge>
                </dd>
              </div>
              {user.role === 'student' && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Points</dt>
                  <dd className="font-bold tabular-nums text-brand">{user.points}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-500">Joined</dt>
                <dd className="font-semibold text-ink">{formatDate(user.createdAt)}</dd>
              </div>
            </dl>

            <p className="mt-4 flex items-start gap-2 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
              <Icon name="lock" size={14} className="mt-px shrink-0" />
              Email and role are managed by an administrator.
            </p>
          </Card>

          {error && (
            <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium text-brand">
              {error}
            </p>
          )}

          <Button type="submit" loading={saving} fullWidth size="lg">
            Save changes
          </Button>
        </div>
      </form>

      <SignInSecurity />
    </>
  )
}

/** Its own form, since it saves to Firebase Auth rather than to the profile. */
function SignInSecurity() {
  const { toast } = useToast()
  const { verified, hasPassword } = signInMethods()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (next.length < 6) return setError('Password must be at least 6 characters.')
    setBusy(true)
    try {
      await changePassword(current, next)
      setCurrent('')
      setNext('')
      toast('Password changed', 'success')
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Could not change your password.')
    } finally {
      setBusy(false)
    }
  }

  async function verify() {
    try {
      await resendVerification()
      toast('Verification email sent', 'success')
    } catch {
      toast('Could not send that right now. Try again in a minute.', 'error')
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {!verified && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-ink">Verify your email</h2>
            <p className="mt-0.5 text-sm text-zinc-600">
              Confirm your address so you can always get back into your account.
            </p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={verify}>
            Resend email
          </Button>
        </Card>
      )}

      {hasPassword && (
        <Card>
          <h2 className="mb-4 text-lg font-bold text-ink">Change password</h2>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Current password" htmlFor="current-password">
              <PasswordInput
                id="current-password"
                autoComplete="current-password"
                required
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            </Field>
            <Field label="New password" htmlFor="new-password" error={error}>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                required
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </Field>
            <Button type="submit" size="sm" loading={busy} className="justify-self-start">
              Change password
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}
