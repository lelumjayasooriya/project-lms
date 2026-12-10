import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  couponProblem,
  csvCell,
  dayKey,
  discounted,
  expiredPoints,
  gradeQuiz,
  icsEvent,
  mergeContent,
  nextStreak,
  payoutBalance,
  splitContent,
} from '../src/lib/utils.ts'

const DAY = 86_400_000

test('gradeQuiz marks choices exactly and text loosely', () => {
  const q = (id: string, type: string, options: string[], correct: number[]) => ({ id, text: id, type, options, correct })
  const quiz = {
    passPercent: 66, maxAttempts: 0, timeLimitMinutes: 0,
    questions: [q('a', 'single', ['x', 'y'], [1]), q('b', 'multiple', ['x', 'y', 'z'], [0, 2]), q('c', 'text', ['Hello World'], [])],
  } as never
  assert.deepEqual(gradeQuiz(quiz, { a: [1], b: [2, 0], c: ' hello   WORLD ' }), { score: 100, passed: true, correctIds: ['a', 'b', 'c'] })
  assert.equal(gradeQuiz(quiz, { a: [1], b: [0], c: 'hello world' }).score, 67) // partial pick is wrong
  assert.equal(gradeQuiz(quiz, {}).passed, false)
  assert.equal(gradeQuiz({ questions: [], passPercent: 0 } as never, {}).passed, false)
  // An unanswered question must not match a blank accepted answer or an unset key.
  assert.equal(gradeQuiz({ passPercent: 1, questions: [q('a', 'text', [''], []), q('b', 'multiple', ['x'], [])] } as never, { a: ' ', b: [] }).score, 0)
})

test('splitContent hides what is paid for, and merges back losslessly', () => {
  const lecture = (id: string, isFree: boolean) => ({
    id, title: id, kind: 'video', contentUrl: `url-${id}`, body: '', imageUrl: '', durationMinutes: 1,
    resources: [{ id: 'r', label: 'f', url: 'u' }], isFree, price: 0, pointsPrice: null,
  })
  const sections = [{ id: 's', title: 's', lectures: [lecture('paid', false), lecture('free', true)] }] as never
  const split = splitContent(sections)
  const [paid, free] = split.sections[0].lectures
  assert.equal(JSON.stringify(paid).includes('url-paid'), false)
  assert.deepEqual(paid.resources, [])
  assert.equal(free.contentUrl, 'url-free')
  assert.deepEqual(Object.keys(split.content), ['paid'])
  assert.equal('quiz' in split.content.paid, false) // Firestore rejects undefined
  assert.deepEqual(mergeContent(split.sections, split.content), sections)
})

test('coupons and discounts', () => {
  const c = { active: true, courseId: 'c1', expiresAt: 0, maxUses: 2, uses: 1 } as never as Parameters<typeof couponProblem>[0] & object
  assert.equal(couponProblem(c, 'c1'), null)
  assert.ok(couponProblem(null, 'c1'))
  assert.ok(couponProblem(c, 'c2'))
  assert.ok(couponProblem({ ...c, uses: 2 }, 'c1'))
  assert.ok(couponProblem({ ...c, expiresAt: 1 }, 'c1'))
  assert.equal(discounted(49.99, 15), 42.49)
  assert.equal(discounted(10, 100), 0)
})

test('payoutBalance uses the frozen fee and ignores unpaid orders and rejected payouts', () => {
  const tx = (amount: number, extra = {}) => ({ amount, ...extra })
  const result = payoutBalance(
    [tx(100), tx(100, { status: 'paid', feePercent: 10 }), tx(500, { status: 'pending' }), tx(500, { status: 'refunded' })] as never,
    [{ amount: 50, status: 'paid' }, { amount: 20, status: 'requested' }, { amount: 99, status: 'rejected' }] as never,
    20,
  )
  assert.deepEqual(result, { net: 170, available: 100 })
})

test('expiredPoints takes spending from the oldest points first', () => {
  const now = Date.now()
  const rows = (...r: [number, number][]) => r.map(([delta, days]) => ({ delta, createdAt: now - days * DAY })) as never
  assert.equal(expiredPoints(rows([10, 40], [5, 1]), 0), 0)
  assert.equal(expiredPoints(rows([10, 40], [5, 1]), 30), 10)
  assert.equal(expiredPoints(rows([10, 40], [-4, 2], [5, 1]), 30), 6)
  assert.equal(expiredPoints(rows([10, 40], [-10, 2]), 30), 0)
})

test('nextStreak', () => {
  const now = new Date(2026, 2, 10, 12).getTime()
  assert.equal(nextStreak({}, now), 1)
  assert.equal(nextStreak({ streakDays: 4, lastActiveDay: dayKey(now) }, now), 4)
  assert.equal(nextStreak({ streakDays: 4, lastActiveDay: dayKey(now - DAY) }, now), 5)
  assert.equal(nextStreak({ streakDays: 4, lastActiveDay: dayKey(now - 2 * DAY) }, now), 1)
})

test('csvCell quotes and defuses formulas', () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""')
  assert.equal(csvCell('=HYPERLINK(1)'), "'=HYPERLINK(1)")
  assert.equal(csvCell(-5), '-5')
})

test('icsEvent keeps free text on its own line', () => {
  const ics = icsEvent({
    id: 's1', title: 'Intro; part 1,\nEND:VEVENT', courseTitle: 'C', url: 'https://x.co',
    startsAt: Date.UTC(2030, 0, 2, 3, 4), durationMinutes: 60, createdAt: 0,
  } as never)
  assert.match(ics, /\r\nDTSTART:20300102T030400Z\r\nDTEND:20300102T040400Z\r\n/)
  assert.match(ics, /\r\nSUMMARY:Intro\\; part 1\\, END:VEVENT\r\n/)
})
