import { useEffect, useState, type FormEvent } from 'react'
import type { PlatformSettings } from '../../lib/types'
import { saveSettings } from '../../services/settings'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { DEFAULT_SETTINGS } from '../../lib/constants'
import { formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { Button, Card, Field, Input, Select, Switch } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'JPY', 'BRL', 'NGN', 'KES']

export default function AdminSettings() {
  const { settings } = useAuth()
  const { toast } = useToast()
  const [form, setForm] = useState<PlatformSettings>(settings)
  const [saving, setSaving] = useState(false)

  // `settings` is a live snapshot — re-seed the form whenever it changes.
  useEffect(() => setForm(settings), [settings])

  function set<K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  /** Non-negative integer, so a cleared field does not write NaN to Firestore. */
  function setNumber(key: 'pointsPerCompletion' | 'signupBonusPoints' | 'pointsExpiryDays', raw: string) {
    const n = Math.max(0, Math.floor(Number(raw)))
    set(key, Number.isFinite(n) ? n : 0)
  }

  const dirty = (Object.keys(DEFAULT_SETTINGS) as (keyof PlatformSettings)[])
    .filter((k) => k !== 'updatedAt')
    .some((k) => form[k] !== settings[k])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await saveSettings({
        pointsPerCompletion: form.pointsPerCompletion,
        signupBonusPoints: form.signupBonusPoints,
        pointsExpiryDays: form.pointsExpiryDays,
        allowPrePurchaseMessaging: form.allowPrePurchaseMessaging,
        requireInstructorApproval: form.requireInstructorApproval,
        currency: form.currency,
      })
      toast('Platform settings saved', 'success')
    } catch {
      toast('Could not save settings. Check your Firestore rules.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function resetToDefaults() {
    setForm({ ...DEFAULT_SETTINGS, updatedAt: form.updatedAt })
  }

  return (
    <>
      <PageHeader
        title="Platform settings"
        description="Global rules that apply to every account on Lumen."
      />

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="text-lg font-bold text-ink">Loyalty points</h2>
            <p className="mt-1 mb-5 text-sm text-zinc-600">
              How students earn points and how long they keep them.
            </p>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Points per course completion"
                htmlFor="points-completion"
                hint="Awarded once, the first time a student reaches 100%."
              >
                <Input
                  id="points-completion"
                  type="number"
                  min={0}
                  value={form.pointsPerCompletion}
                  onChange={(e) => setNumber('pointsPerCompletion', e.target.value)}
                />
              </Field>

              <Field
                label="Signup bonus"
                htmlFor="points-signup"
                hint="Credited to new student accounts. 0 disables it."
              >
                <Input
                  id="points-signup"
                  type="number"
                  min={0}
                  value={form.signupBonusPoints}
                  onChange={(e) => setNumber('signupBonusPoints', e.target.value)}
                />
              </Field>

              <Field
                label="Expiry window (days)"
                htmlFor="points-expiry"
                hint="0 means points never expire."
              >
                <Input
                  id="points-expiry"
                  type="number"
                  min={0}
                  value={form.pointsExpiryDays}
                  onChange={(e) => setNumber('pointsExpiryDays', e.target.value)}
                />
              </Field>

              <Field label="Currency" htmlFor="currency" hint="Used for every price on the site.">
                <Select
                  id="currency"
                  value={form.currency}
                  onChange={(e) => set('currency', e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>

          <Card>
            <h2 className="text-lg font-bold text-ink">Access & moderation</h2>
            <p className="mt-1 mb-5 text-sm text-zinc-600">
              Who can publish, and who can start a conversation.
            </p>

            <div className="space-y-5">
              <Switch
                checked={form.requireInstructorApproval}
                onChange={(v) => set('requireInstructorApproval', v)}
                label="Require instructor approval"
                description="New instructor accounts land in 'pending' and cannot publish until an admin approves them."
              />

              <Switch
                checked={form.allowPrePurchaseMessaging}
                onChange={(v) => set('allowPrePurchaseMessaging', v)}
                label="Allow messaging before purchase"
                description="When off, students may only message instructors whose courses they have bought."
              />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 text-lg font-bold text-ink">Effect preview</h2>

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-zinc-500">New student starts with</dt>
                <dd className="shrink-0 font-bold tabular-nums text-brand">
                  {form.signupBonusPoints} pts
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-zinc-500">Each completion pays</dt>
                <dd className="shrink-0 font-bold tabular-nums text-brand">
                  {form.pointsPerCompletion} pts
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-zinc-500">Points expire</dt>
                <dd className="shrink-0 font-semibold text-ink">
                  {form.pointsExpiryDays ? `after ${form.pointsExpiryDays} days` : 'never'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-zinc-500">New instructors</dt>
                <dd className="shrink-0 font-semibold text-ink">
                  {form.requireInstructorApproval ? 'need approval' : 'publish immediately'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-zinc-500">Cold outreach</dt>
                <dd className="shrink-0 font-semibold text-ink">
                  {form.allowPrePurchaseMessaging ? 'allowed' : 'buyers only'}
                </dd>
              </div>
            </dl>

            {form.updatedAt > 0 && (
              <p className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
                <Icon name="clock" size={14} className="shrink-0" />
                Last saved {formatDate(form.updatedAt)}
              </p>
            )}
          </Card>

          <div className="space-y-2.5">
            <Button type="submit" loading={saving} disabled={!dirty} fullWidth size="lg">
              {dirty ? 'Save settings' : 'No changes to save'}
            </Button>
            <Button type="button" variant="ghost" fullWidth onClick={resetToDefaults}>
              Restore defaults
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}
