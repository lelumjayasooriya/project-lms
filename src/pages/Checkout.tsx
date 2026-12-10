import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { motion } from 'motion/react'
import type { Coupon, Course, Enrollment, Lecture } from '../lib/types'
import { getCourse } from '../services/courses'
import {
  getEnrollment,
  getPendingOrder,
  needsApproval,
  purchase,
  PurchaseError,
} from '../services/enrollments'
import { getCoupon } from '../services/commerce'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { cldThumb } from '../lib/cloudinary'
import {
  allLectures,
  cn,
  couponProblem,
  discounted,
  formatDuration,
  formatMoney,
  totalDuration,
} from '../lib/utils'
import { usePageTitle } from '../lib/usePageTitle'
import { Curriculum } from '../components/course/Curriculum'
import { MediaUpload } from '../components/course/MediaUpload'
import { Badge, Button, ButtonLink, Card, Field, Input, PageLoader } from '../components/ui'
import { Icon } from '../components/ui/Icon'

type Mode = 'full' | 'partial'
type Method = 'money' | 'points'

export default function Checkout() {
  const { courseId } = useParams<{ courseId: string }>()
  const navigate = useNavigate()
  const { user, settings } = useAuth()
  const userId = user?.id
  const { toast } = useToast()
  usePageTitle('Checkout')

  const [course, setCourse] = useState<Course | null>(null)
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<Mode>('full')
  const [method, setMethod] = useState<Method>('money')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [hasPending, setHasPending] = useState(false)
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState<Coupon | null>(null)
  const [reference, setReference] = useState('')
  const [receiptUrl, setReceiptUrl] = useState('')

  useEffect(() => {
    if (!courseId || !userId) return
    let alive = true
    Promise.all([
      getCourse(courseId).catch(() => null),
      getEnrollment(userId, courseId).catch(() => null),
      getPendingOrder(userId, courseId).catch(() => null),
    ])
      .then(([c, e, order]) => {
        if (!alive) return
        setCourse(c)
        setEnrollment(e)
        setHasPending(order !== null)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [courseId, userId])

  const lectures = useMemo(() => (course ? allLectures(course) : []), [course])

  /** Lectures the student already owns are excluded from the per-lecture cart. */
  const owned = useMemo(
    () => new Set(enrollment?.scope === 'partial' ? enrollment.lectureIds : []),
    [enrollment],
  )

  const perLectureAvailable = useMemo(
    () => lectures.some((l) => !l.isFree && !owned.has(l.id) && (l.price > 0 || l.pointsPrice !== null)),
    [lectures, owned],
  )

  const selectedLectures = useMemo(
    () => lectures.filter((l) => selected.has(l.id)),
    [lectures, selected],
  )

  const totals = useMemo(() => {
    if (mode === 'full') {
      return {
        money: course?.price ?? 0,
        points: course?.pointsPrice ?? null,
      }
    }
    const money = selectedLectures.reduce((s, l) => s + l.price, 0)
    const allRedeemable =
      selectedLectures.length > 0 && selectedLectures.every((l) => l.pointsPrice !== null)
    const points = allRedeemable
      ? selectedLectures.reduce((s, l) => s + (l.pointsPrice ?? 0), 0)
      : null
    return { money, points }
  }, [mode, course, selectedLectures])

  const pointsAvailable = totals.points !== null
  const due = coupon ? discounted(totals.money, coupon.percentOff) : totals.money
  const isFree = mode === 'full' && course?.price === 0
  const awaitsApproval = course !== null && needsApproval(course, method, mode, settings)
  const balance = user?.points ?? 0
  const shortfall = pointsAvailable ? Math.max(0, (totals.points ?? 0) - balance) : 0
  const canPayPoints = pointsAvailable && shortfall === 0

  /* Fall back to money whenever the current selection is not points-eligible. */
  useEffect(() => {
    if (method === 'points' && !pointsAvailable) setMethod('money')
  }, [method, pointsAvailable])

  function toggle(lecture: Lecture) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(lecture.id)) next.delete(lecture.id)
      else next.add(lecture.id)
      return next
    })
  }

  async function applyCoupon() {
    if (!course || !code.trim()) return
    const found = await getCoupon(code).catch(() => null)
    const problem = couponProblem(found, course.id)
    setCoupon(problem ? null : found)
    toast(problem ?? `${found?.percentOff}% off applied.`, problem ? 'error' : 'success')
  }

  async function submit() {
    if (!user || !course) return

    if (mode === 'partial' && selected.size === 0) {
      return toast('Pick at least one lecture.', 'info')
    }
    if (method === 'points' && !canPayPoints) {
      return toast(`You need ${shortfall} more points.`, 'error')
    }

    setBusy(true)
    try {
      const outcome = await purchase({
        student: user,
        course,
        method,
        scope: mode,
        lectureIds: mode === 'partial' ? [...selected] : [],
        amount: due,
        points: totals.points ?? 0,
        settings,
        ...(method === 'money' && coupon ? { couponCode: coupon.id } : {}),
        ...(method === 'money' ? { reference: reference.trim(), receiptUrl } : {}),
      })
      if (outcome === 'pending') {
        toast('Order placed. We will let you know once it is approved.', 'success')
        navigate('/learn/purchases', { replace: true })
        return
      }
      toast(
        method === 'points'
          ? `Redeemed for ${totals.points} points. Enjoy!`
          : 'Purchase complete. Happy learning!',
        'success',
      )
      navigate(`/learn/${course.id}/player`, { replace: true })
    } catch (err) {
      toast(err instanceof PurchaseError ? err.message : 'Checkout failed. Please try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <PageLoader label="Preparing checkout" />

  if (!course) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink">Course not found</h1>
        <ButtonLink to="/courses" className="mt-6">
          Browse courses
        </ButtonLink>
      </div>
    )
  }

  if (enrollment?.scope === 'full') {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <Icon name="check" size={40} className="mx-auto text-brand" strokeWidth={2.4} />
        <h1 className="mt-5 text-2xl font-bold text-ink">You already own this course</h1>
        <ButtonLink to={`/learn/${course.id}/player`} className="mt-6">
          Continue learning
        </ButtonLink>
      </div>
    )
  }

  if (hasPending) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <Icon name="clock" size={40} className="mx-auto text-brand" />
        <h1 className="mt-5 text-2xl font-bold text-ink">Your order is being reviewed</h1>
        <p className="mt-2 text-sm text-zinc-600">
          {course.title} opens as soon as an administrator approves it.
        </p>
        <ButtonLink to="/learn/purchases" className="mt-6">
          See my orders
        </ButtonLink>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <Link
        to={`/courses/${course.id}`}
        className="inline-flex items-center gap-1 text-sm text-zinc-500 transition-colors hover:text-ink"
      >
        <Icon name="chevronLeft" size={15} />
        Back to course
      </Link>

      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Checkout</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* ---------------------------------------------- What to buy */}
          <Card>
            <h2 className="text-lg font-bold text-ink">What would you like?</h2>

            <div className="mt-4 space-y-3">
              <OptionRow
                active={mode === 'full'}
                onClick={() => setMode('full')}
                title="The complete course"
                description={`All ${lectures.length} lectures · ${formatDuration(totalDuration(course))} · certificate on completion`}
                price={course.price === 0 ? 'Free' : formatMoney(course.price)}
                points={course.pointsPrice}
              />

              <OptionRow
                active={mode === 'partial'}
                onClick={() => setMode('partial')}
                disabled={!perLectureAvailable}
                title="Pick individual lectures"
                description={
                  perLectureAvailable
                    ? 'Pay only for the lectures you actually want.'
                    : 'This instructor does not sell lectures separately.'
                }
                price={selected.size ? formatMoney(totals.money) : '—'}
                points={mode === 'partial' ? totals.points : null}
              />
            </div>
          </Card>

          {/* -------------------------------------------- Lecture picker */}
          {mode === 'partial' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <Card>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink">Choose your lectures</h2>
                  <p className="text-sm text-zinc-600">
                    {selected.size} selected · {formatMoney(totals.money)}
                  </p>
                </div>

                {owned.size > 0 && (
                  <p className="mb-3 rounded-lg bg-paper-sunk px-3.5 py-2.5 text-xs text-zinc-600">
                    You already own {owned.size} lecture{owned.size === 1 ? '' : 's'} in this
                    course. Those are not charged again.
                  </p>
                )}

                <Curriculum
                  course={{
                    sections: course.sections.map((s) => ({
                      ...s,
                      lectures: s.lectures.filter((l) => !owned.has(l.id)),
                    })),
                  }}
                  selectable={selected}
                  onToggleSelect={toggle}
                />
              </Card>
            </motion.div>
          )}

          {/* ------------------------------------------- Payment method */}
          <Card>
            <h2 className="text-lg font-bold text-ink">How would you like to pay?</h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <MethodCard
                active={method === 'money'}
                onClick={() => setMethod('money')}
                icon="dollar"
                title={isFree ? 'Free enrolment' : 'Pay with money'}
                subtitle={
                  isFree
                    ? 'No payment required'
                    : `Pay ${formatMoney(due, settings.currency)}`
                }
              />

              <MethodCard
                active={method === 'points'}
                onClick={() => pointsAvailable && setMethod('points')}
                disabled={!pointsAvailable}
                icon="gift"
                title="Loyalty points"
                subtitle={
                  !pointsAvailable
                    ? 'Not redeemable with points'
                    : `${totals.points} points · you have ${balance}`
                }
                warning={pointsAvailable && shortfall > 0}
              />
            </div>

            {/* The "not enough points" state */}
            {method === 'points' && shortfall > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-4 overflow-hidden"
              >
                <div className="rounded-xl border border-brand-tint-strong bg-brand-tint p-4">
                  <p className="flex items-center gap-2 text-sm font-bold text-brand">
                    <Icon name="gift" size={16} />
                    You need {shortfall} more point{shortfall === 1 ? '' : 's'}
                  </p>
                  <p className="mt-1.5 text-xs text-zinc-600">
                    You have {balance} of the {totals.points} required. Finish a course you're
                    already enrolled in to earn {settings.pointsPerCompletion} more, or pay with
                    money instead.
                  </p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                    <motion.div
                      className="h-full rounded-full bg-brand"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, (balance / (totals.points || 1)) * 100)}%` }}
                      transition={{ duration: 0.6 }}
                    />
                  </div>
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setMethod('money')}>
                      Pay with money instead
                    </Button>
                    <ButtonLink to="/learn" size="sm" variant="secondary">
                      Go to my courses
                    </ButtonLink>
                  </div>
                </div>
              </motion.div>
            )}

            {method === 'money' && !isFree && (
              <form
                className="mt-4 flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  applyCoupon()
                }}
              >
                <div className="flex-1">
                  <Field label="Coupon code" htmlFor="coupon">
                    <Input
                      id="coupon"
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value)
                        setCoupon(null)
                      }}
                      placeholder="Optional"
                    />
                  </Field>
                </div>
                <Button type="submit" variant="secondary" disabled={!code.trim()}>
                  Apply
                </Button>
              </form>
            )}

            {method === 'money' && awaitsApproval && (
              <div className="mt-5 space-y-4 rounded-xl border border-zinc-200 bg-paper-soft p-4">
                <div>
                  <p className="text-sm font-bold text-ink">How to pay</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">
                    {settings.paymentInstructions}
                  </p>
                </div>
                <Field label="Payment reference" htmlFor="reference">
                  <Input
                    id="reference"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Transfer or receipt number"
                  />
                </Field>
                <MediaUpload
                  label="Receipt (optional)"
                  value={receiptUrl}
                  onChange={setReceiptUrl}
                />
              </div>
            )}

            {method === 'points' && awaitsApproval && (
              <p className="mt-4 rounded-xl bg-paper-sunk px-4 py-3 text-sm text-zinc-600">
                Single lectures are unlocked by an administrator. Your points are taken once the
                order is approved.
              </p>
            )}

            {method === 'money' && !isFree && !awaitsApproval && (
              <div className="mt-4 rounded-xl border border-dashed border-zinc-300 bg-paper-soft p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Icon name="lock" size={15} className="text-brand" />
                  Demo checkout
                </p>
                <p className="mt-1.5 text-xs text-zinc-600">
                  This site is in demo mode. Completing this order grants course access without
                  taking a payment.
                </p>
              </div>
            )}
          </Card>
        </div>

        {/* ------------------------------------------------------ Summary */}
        <aside>
          <div className="rounded-card border border-zinc-200/80 bg-white p-5 shadow-soft lg:sticky lg:top-24">
            <h2 className="text-base font-bold text-ink">Order summary</h2>

            <div className="mt-4 flex gap-3.5">
              {course.thumbnailUrl && (
                <img
                  src={cldThumb(course.thumbnailUrl, 200)}
                  alt=""
                  className="size-16 shrink-0 rounded-lg object-cover"
                />
              )}
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm font-bold text-ink">{course.title}</p>
                <p className="mt-0.5 text-xs text-zinc-500">{course.instructorName}</p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 border-t border-zinc-200 pt-4 text-sm">
              <Row
                label={mode === 'full' ? 'Full course' : `${selected.size} lectures`}
                value={totals.money === 0 ? 'Free' : formatMoney(totals.money, settings.currency)}
              />

              {mode === 'partial' && selectedLectures.length > 0 && (
                <ul className="space-y-1.5 py-1 text-xs text-zinc-500">
                  {selectedLectures.slice(0, 5).map((l) => (
                    <li key={l.id} className="flex justify-between gap-3">
                      <span className="truncate">{l.title}</span>
                      <span className="shrink-0 tabular-nums">{formatMoney(l.price)}</span>
                    </li>
                  ))}
                  {selectedLectures.length > 5 && (
                    <li className="text-zinc-400">+{selectedLectures.length - 5} more</li>
                  )}
                </ul>
              )}

              {method === 'money' && coupon && (
                <Row
                  label={`Coupon ${coupon.id}`}
                  value={`−${formatMoney(totals.money - due, settings.currency)}`}
                />
              )}
            </div>

            <div className="mt-4 flex items-end justify-between border-t border-zinc-200 pt-4">
              <span className="text-sm font-bold text-ink">Total</span>
              {method === 'points' ? (
                <span className="flex items-center gap-1.5 text-2xl font-extrabold text-brand">
                  <Icon name="gift" size={20} />
                  {totals.points ?? 0}
                  <span className="text-sm font-bold">pts</span>
                </span>
              ) : (
                <span className="text-2xl font-extrabold text-ink">
                  {due === 0 ? 'Free' : formatMoney(due, settings.currency)}
                </span>
              )}
            </div>

            {user && (
              <p className="mt-2 text-xs text-zinc-500">
                Points balance after purchase:{' '}
                <strong className="text-ink">
                  {method === 'points' ? Math.max(0, balance - (totals.points ?? 0)) : balance}
                </strong>
              </p>
            )}

            <Button
              fullWidth
              size="lg"
              className="mt-5"
              loading={busy}
              disabled={
                (mode === 'partial' && selected.size === 0) ||
                (method === 'points' && !canPayPoints)
              }
              onClick={submit}
            >
              {awaitsApproval
                ? 'Place order'
                : method === 'points'
                  ? 'Redeem with points'
                  : isFree
                    ? 'Enrol for free'
                    : `Pay ${formatMoney(due, settings.currency)}`}
            </Button>

            <p className="mt-3 text-center text-xs text-zinc-500">
              You'll be assigned to {course.instructorName} and can message them right away.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-zinc-600">{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  )
}

function OptionRow({
  active,
  onClick,
  disabled,
  title,
  description,
  price,
  points,
}: {
  active: boolean
  onClick: () => void
  disabled?: boolean
  title: string
  description: string
  price: string
  points: number | null
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        'flex w-full items-start gap-3.5 rounded-xl border-2 p-4 text-left transition-all duration-200',
        active ? 'border-brand bg-brand-tint' : 'border-zinc-200 hover:border-zinc-300',
        disabled && 'cursor-not-allowed opacity-50 hover:border-zinc-200',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          active ? 'border-brand bg-brand' : 'border-zinc-300',
        )}
        aria-hidden
      >
        {active && <span className="size-1.5 rounded-full bg-white" />}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs text-zinc-600">{description}</span>
      </span>

      <span className="shrink-0 text-right">
        <span className="block text-base font-extrabold text-ink">{price}</span>
        {points !== null && (
          <span className="mt-0.5 flex items-center justify-end gap-1 text-xs font-bold text-brand">
            <Icon name="gift" size={11} />
            {points} pts
          </span>
        )}
      </span>
    </button>
  )
}

function MethodCard({
  active,
  onClick,
  disabled,
  icon,
  title,
  subtitle,
  warning,
}: {
  active: boolean
  onClick: () => void
  disabled?: boolean
  icon: 'dollar' | 'gift'
  title: string
  subtitle: string
  warning?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        'rounded-xl border-2 p-4 text-left transition-all duration-200',
        active ? 'border-brand bg-brand-tint' : 'border-zinc-200 hover:border-zinc-300',
        disabled && 'cursor-not-allowed opacity-50 hover:border-zinc-200',
      )}
    >
      <span className="flex items-center gap-2">
        <Icon name={icon} size={18} className={active ? 'text-brand' : 'text-zinc-400'} />
        <span className="text-sm font-bold text-ink">{title}</span>
        {warning && <Badge tone="brand">Short</Badge>}
      </span>
      <span className="mt-1.5 block text-xs text-zinc-600">{subtitle}</span>
    </button>
  )
}
