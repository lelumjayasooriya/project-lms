import { useState, type FormEvent } from 'react'
import type { Coupon } from '../lib/types'
import {
  couponCode,
  createCoupon,
  deleteCoupon,
  listCoupons,
  setCouponActive,
} from '../services/commerce'
import { listAllCourses, listCoursesByInstructor } from '../services/courses'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useRows } from '../lib/useRows'
import { formatDate } from '../lib/utils'
import { PageHeader } from '../components/layout/Shell'
import { CourseSelect } from '../components/course/CourseSelect'
import { Button, Card, EmptyState, Field, Input, PageLoader, Switch } from '../components/ui'

const loadAll = () => listCoupons()

const BLANK = { code: '', percentOff: '20', courseId: '', expires: '', maxUses: '0' }

/** Instructors manage codes for their own courses; admins manage every code. */
export default function Coupons() {
  const { user } = useAuth()
  const { toast } = useToast()
  const isAdmin = user?.role === 'admin'
  const [coupons, setCoupons] = useRows(isAdmin ? loadAll : listCoupons)
  const [courses] = useRows(isAdmin ? listAllCourses : listCoursesByInstructor)
  const [form, setForm] = useState(BLANK)
  const [busy, setBusy] = useState(false)

  if (!coupons || !courses) return <PageLoader />

  const set = (changes: Partial<typeof BLANK>) => setForm((prev) => ({ ...prev, ...changes }))

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!user || !coupons) return
    const coupon: Coupon = {
      id: couponCode(form.code),
      percentOff: Number(form.percentOff),
      courseId: form.courseId,
      courseTitle: courses?.find((c) => c.id === form.courseId)?.title ?? '',
      instructorId: user.id,
      active: true,
      // Good until the end of the chosen day.
      expiresAt: form.expires ? new Date(`${form.expires}T23:59:59`).getTime() : 0,
      maxUses: Number(form.maxUses),
      uses: 0,
      createdAt: Date.now(),
    }
    if (!coupon.id) return toast('Use letters and numbers for the code.', 'info')

    setBusy(true)
    try {
      if (!(await createCoupon(coupon))) return toast('That code is already taken.', 'error')
      setCoupons([coupon, ...coupons])
      setForm(BLANK)
      toast(`${coupon.id} is ready to share.`, 'success')
    } catch {
      toast('Could not create that coupon.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function toggle(coupon: Coupon, active: boolean) {
    try {
      await setCouponActive(coupon.id, active)
      setCoupons((prev) => prev?.map((c) => (c.id === coupon.id ? { ...c, active } : c)) ?? null)
    } catch {
      toast('Could not update that coupon.', 'error')
    }
  }

  async function remove(id: string) {
    try {
      await deleteCoupon(id)
      setCoupons((prev) => prev?.filter((c) => c.id !== id) ?? null)
    } catch {
      toast('Could not delete that coupon.', 'error')
    }
  }

  return (
    <>
      <PageHeader title="Coupons" description="Discount codes students enter at checkout." />

      <Card className="mb-7">
        <form onSubmit={create} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Code" htmlFor="coupon-code" required>
            <Input
              id="coupon-code"
              value={form.code}
              onChange={(e) => set({ code: e.target.value.toUpperCase() })}
              placeholder="WELCOME20"
              maxLength={30}
              required
            />
          </Field>
          <Field label="Discount (%)" htmlFor="coupon-percent" required>
            <Input
              id="coupon-percent"
              type="number"
              min={1}
              max={100}
              value={form.percentOff}
              onChange={(e) => set({ percentOff: e.target.value })}
              required
            />
          </Field>
          <CourseSelect
            courses={courses}
            value={form.courseId}
            onChange={(courseId) => set({ courseId })}
            required={!isAdmin}
            emptyLabel={isAdmin ? 'Every course' : 'Choose a course'}
          />
          <Field label="Last day" htmlFor="coupon-expires" hint="Leave empty for no end date.">
            <Input
              id="coupon-expires"
              type="date"
              value={form.expires}
              onChange={(e) => set({ expires: e.target.value })}
            />
          </Field>
          <Field label="Maximum uses" htmlFor="coupon-uses" hint="0 is unlimited.">
            <Input
              id="coupon-uses"
              type="number"
              min={0}
              value={form.maxUses}
              onChange={(e) => set({ maxUses: e.target.value })}
            />
          </Field>
          <div className="flex items-end lg:pb-5">
            <Button type="submit" loading={busy}>
              Create coupon
            </Button>
          </div>
        </form>
      </Card>

      {coupons.length === 0 ? (
        <EmptyState icon="tag" title="No coupons yet" />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-zinc-200">
            {coupons.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">
                    {c.id} <span className="text-brand">−{c.percentOff}%</span>
                  </p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {c.courseTitle || 'Every course'} · {c.uses}
                    {c.maxUses > 0 && ` of ${c.maxUses}`} used
                    {c.expiresAt > 0 && ` · until ${formatDate(c.expiresAt)}`}
                  </p>
                </div>
                <Switch checked={c.active} onChange={(v) => toggle(c, v)} label="Active" />
                <Button size="sm" variant="ghost" onClick={() => remove(c.id)}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
