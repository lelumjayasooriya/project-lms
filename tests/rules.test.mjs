/**
 * Security-rule checks for everything guarding money, points and paid content.
 * Run with `npm run test:rules` — it needs the Firestore emulator (and Java).
 */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { deleteApp, getApps, initializeApp } from 'firebase/app'
import * as F from 'firebase/firestore'

F.setLogLevel('silent')
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':')

/** A client signed in as `uid`; null is anonymous and 'owner' bypasses rules. */
function as(uid) {
  const app = initializeApp({ projectId: 'demo-lumen', apiKey: 'x' }, `client-${uid}`)
  const db = F.getFirestore(app)
  const mockUserToken = uid === 'owner' ? 'owner' : { sub: uid, user_id: uid }
  F.connectFirestoreEmulator(db, host, Number(port), uid ? { mockUserToken } : {})
  return db
}

// Open clients would keep the process alive after the last test.
after(() => Promise.all(getApps().map(deleteApp)))

const root = as('owner')
const [sam, eve, ivy, ian, ada, anon] = ['sam', 'eve', 'ivy', 'ian', 'ada', null].map(as)

const at = (db, path) => F.doc(db, path)
const put = (path, data) => F.setDoc(at(root, path), data)
const allow = (promise) => assert.doesNotReject(promise)
const deny = (promise) =>
  assert.rejects(promise, (e) => e.code === 'permission-denied' || assert.fail(`${e.code}: ${e.message}`))

const user = (role, extra) => ({
  role, status: 'active', points: 0, name: role, email: `${role}@x.co`, createdAt: 1, ...extra,
})
const course = (extra) => ({
  instructorId: 'ivy', title: 'Course', status: 'published', moderation: 'approved', price: 50,
  pointsPrice: 5, featured: false, ratingSum: 0, ratingCount: 0, enrollmentCount: 0, views: 0, ...extra,
})
const enrollment = (studentId, courseId, extra) => ({
  studentId, courseId, studentName: 'Sam', courseTitle: 'Course', instructorId: 'ivy',
  instructorName: 'Ivy', scope: 'full', lectureIds: [], completedLectureIds: [], progress: 0,
  pointsAwarded: false, ...extra,
})

before(async () => {
  await put('users/sam', user('student', { points: 10 }))
  await put('users/eve', user('student', { points: 1 }))
  await put('users/ivy', user('instructor'))
  await put('users/ian', user('instructor', { status: 'pending' }))
  await put('users/ada', user('admin'))
  await put('courses/paid', course())
  await put('courses/free', course({ price: 0, pointsPrice: null }))
  await put('courses/draft', course({ status: 'draft' }))
  await put('courses/hidden', course({ moderation: 'hidden' }))
  await put('courses/owned', course())
  await put('courses/owned/content/l1', { contentUrl: 'secret-1' })
  await put('courses/owned/content/l2', { contentUrl: 'secret-2' })
  await put('enrollments/sam__owned', enrollment('sam', 'owned', { scope: 'partial', lectureIds: ['l1'] }))
})

test('paid content is readable only by whoever bought that lecture, its teacher, and admins', async () => {
  const read = (db, id) => F.getDoc(at(db, `courses/owned/content/${id}`))
  await deny(read(anon, 'l1'))
  await deny(read(eve, 'l1'))
  await deny(read(ian, 'l1'))
  await allow(read(sam, 'l1'))
  await deny(read(sam, 'l2'))
  await allow(read(ivy, 'l2'))
  await allow(read(ada, 'l2'))
})

test('drafts and hidden courses stay private; missing ones read as missing', async () => {
  const read = (db, id) => F.getDoc(at(db, `courses/${id}`))
  await allow(read(anon, 'paid'))
  await allow(read(anon, 'no-such-course'))
  for (const id of ['draft', 'hidden']) {
    await deny(read(anon, id))
    await deny(read(sam, id))
    await allow(read(ivy, id))
  }
  const list = (db, ...w) => F.getDocs(F.query(F.collection(db, 'courses'), ...w))
  await deny(list(anon))
  await allow(list(anon, F.where('status', '==', 'published'), F.where('moderation', '==', 'approved')))
  await allow(list(ivy, F.where('instructorId', '==', 'ivy')))
  await allow(list(ada))
})

test('students and admins are not publicly listable', async () => {
  const users = (db, ...w) => F.getDocs(F.query(F.collection(db, 'users'), ...w))
  await deny(users(anon))
  await deny(users(sam))
  await allow(users(anon, F.where('role', '==', 'instructor')))
  await allow(users(ada))
})

test('a student cannot enrol in a paid course without paying', async () => {
  await deny(F.setDoc(at(sam, 'enrollments/sam__paid'), enrollment('sam', 'paid')))
  await deny(F.setDoc(at(eve, 'enrollments/eve__free'), enrollment('eve', 'free', { progress: 100 })))
  await allow(F.setDoc(at(eve, 'enrollments/eve__free'), enrollment('eve', 'free')))
  await deny(F.updateDoc(at(sam, 'enrollments/sam__owned'), { scope: 'full' }))
})

test('redeeming points must charge exactly the course price', async () => {
  const redeem = (db, uid, cost) => {
    const batch = F.writeBatch(db)
    batch.set(at(db, `enrollments/${uid}__paid`), enrollment(uid, 'paid'))
    batch.update(at(db, `users/${uid}`), { points: F.increment(-cost) })
    return batch.commit()
  }
  await deny(redeem(sam, 'sam', 4))
  await deny(redeem(eve, 'eve', 5)) // balance would go negative
  await allow(redeem(sam, 'sam', 5))
})

test('students cannot mint points, promote themselves, or open with a fat balance', async () => {
  await deny(F.updateDoc(at(sam, 'users/sam'), { points: 999 }))
  await deny(F.updateDoc(at(sam, 'users/sam'), { points: F.increment(1) }))
  await deny(F.updateDoc(at(sam, 'users/sam'), { role: 'admin' }))
  await allow(F.updateDoc(at(sam, 'users/sam'), { name: 'Sam', wishlist: ['paid'] }))

  const [mal, rae] = [as('mal'), as('rae')]
  await deny(F.setDoc(at(mal, 'users/mal'), user('student', { points: 500 })))
  await deny(F.setDoc(at(mal, 'users/mal'), user('admin')))
  await allow(F.setDoc(at(mal, 'users/mal'), user('student', { points: 3 })))
  await put('settings/platform', { requireInstructorApproval: true })
  await deny(F.setDoc(at(rae, 'users/rae'), user('instructor')))
  await allow(F.setDoc(at(rae, 'users/rae'), user('instructor', { status: 'pending' })))
  await F.deleteDoc(at(root, 'settings/platform'))
})

test('finishing a course pays out once and issues a certificate that matches it', async () => {
  const finish = (name) => {
    const batch = F.writeBatch(eve)
    batch.update(at(eve, 'enrollments/eve__free'), {
      progress: 100, pointsAwarded: true, certificateId: 'c-1',
    })
    batch.update(at(eve, 'users/eve'), { points: F.increment(1), lastAward: 'eve__free' })
    batch.set(at(eve, 'certificates/eve__free'), {
      certificateId: 'c-1', studentName: name, courseId: 'free', courseTitle: 'Course',
      instructorName: 'Ivy', completedAt: 1,
    })
    return batch.commit()
  }
  await deny(finish('Someone Famous'))
  await allow(finish('Sam'))
  await deny(F.updateDoc(at(eve, 'users/eve'), { points: F.increment(1), lastAward: 'eve__free' }))
  await deny(F.updateDoc(at(eve, 'enrollments/eve__free'), { pointsAwarded: false }))
  await deny(F.updateDoc(at(eve, 'certificates/eve__free'), { studentName: 'Other' }))
  await allow(F.getDoc(at(anon, 'certificates/eve__free')))
})

test('only admins turn an order into money', async () => {
  const order = (extra) => ({ studentId: 'sam', instructorId: 'ivy', courseId: 'paid', amount: 50, ...extra })
  await deny(F.setDoc(at(sam, 'transactions/t0'), order({ status: 'paid' })))
  await allow(F.setDoc(at(sam, 'transactions/t1'), order({ status: 'pending' })))
  await deny(F.updateDoc(at(sam, 'transactions/t1'), { status: 'paid' }))
  await deny(F.updateDoc(at(ivy, 'transactions/t1'), { status: 'paid' }))
  await allow(F.updateDoc(at(ada, 'transactions/t1'), { status: 'paid' }))
})

test('instant mode opens enrolment up, for demos', async () => {
  await put('settings/platform', { paymentMode: 'instant' })
  await put('courses/demo', course())
  await allow(F.setDoc(at(sam, 'enrollments/sam__demo'), enrollment('sam', 'demo')))
  await F.deleteDoc(at(root, 'settings/platform'))
})

test('instructors own their course but not its moderation or ratings', async () => {
  const edit = (db, data) => F.updateDoc(at(db, 'courses/hidden'), data)
  await allow(edit(ivy, { title: 'Course' }))
  await deny(edit(ivy, { moderation: 'approved' }))
  await deny(edit(ivy, { featured: true }))
  await deny(edit(ivy, { ratingSum: 500, ratingCount: 100 }))
  await deny(edit(ian, { title: 'Stolen' }))
  await deny(F.setDoc(at(ian, 'courses/ian1'), course({ instructorId: 'ian' })))
  await allow(F.setDoc(at(ian, 'courses/ian1'), course({ instructorId: 'ian', status: 'draft' })))
})

test('a large new course saves in one batch', async () => {
  const batch = F.writeBatch(ivy)
  batch.set(at(ivy, 'courses/big'), course())
  for (let i = 0; i < 60; i++) batch.set(at(ivy, `courses/big/content/l${i}`), { body: 'x' })
  await allow(batch.commit())
})

test('a first message can be sent, and only participants can read it', async () => {
  await allow(F.getDoc(at(sam, 'conversations/ivy__sam')))
  await allow(F.setDoc(at(sam, 'conversations/ivy__sam'), { participantIds: ['sam', 'ivy'], lastMessageAt: 1 }))
  await allow(F.setDoc(at(sam, 'messages/m1'), { conversationId: 'ivy__sam', senderId: 'sam', text: 'hi', createdAt: 1, readBy: ['sam'] }))
  const thread = (db) => F.getDocs(F.query(F.collection(db, 'messages'), F.where('conversationId', '==', 'ivy__sam')))
  await allow(thread(ivy))
  await deny(thread(eve))
})

test('reviews need an enrollment, and there is one per student', async () => {
  const review = (uid) => ({ target: 'course', targetId: 'owned', studentId: uid, instructorId: 'ivy', rating: 5, hidden: false })
  await deny(F.setDoc(at(eve, 'reviews/eve__owned'), review('eve')))
  await allow(F.setDoc(at(sam, 'reviews/sam__owned'), review('sam')))
  await deny(F.setDoc(at(sam, 'reviews/another-id'), review('sam')))
})

test('only the instructor grades, and a grade is final for the student', async () => {
  const sub = { studentId: 'sam', courseId: 'owned', instructorId: 'ivy', lectureId: 'l1', status: 'submitted', text: 'a', fileUrl: '', updatedAt: 1 }
  await allow(F.getDoc(at(sam, 'submissions/sam__l1')))
  await deny(F.setDoc(at(sam, 'submissions/sam__l1'), { ...sub, grade: 100 }))
  await deny(F.setDoc(at(eve, 'submissions/eve__l1'), { ...sub, studentId: 'eve' }))
  await allow(F.setDoc(at(sam, 'submissions/sam__l1'), sub))
  await allow(F.updateDoc(at(sam, 'submissions/sam__l1'), { text: 'b', status: 'submitted', updatedAt: 2 }))
  await deny(F.updateDoc(at(sam, 'submissions/sam__l1'), { grade: 100 }))
  await allow(F.updateDoc(at(ivy, 'submissions/sam__l1'), { grade: 80, status: 'graded', updatedAt: 3 }))
  await deny(F.updateDoc(at(sam, 'submissions/sam__l1'), { text: 'c', status: 'submitted', updatedAt: 4 }))
})

test('Q&A: classmates append signed answers and cannot rewrite others', async () => {
  const ask = { courseId: 'owned', instructorId: 'ivy', studentId: 'sam', text: '?', answers: [], resolved: false }
  await deny(F.setDoc(at(eve, 'questions/q0'), { ...ask, studentId: 'eve' }))
  await allow(F.setDoc(at(sam, 'questions/q1'), ask))
  const list = (db) => F.getDocs(F.query(F.collection(db, 'questions'), F.where('courseId', '==', 'owned')))
  await allow(list(sam))
  await deny(list(eve))

  const reply = (authorId, isInstructor) => ({ id: authorId, authorId, isInstructor, text: 'a' })
  const answer = (db, a) => F.updateDoc(at(db, 'questions/q1'), { answers: F.arrayUnion(a) })
  await deny(answer(sam, reply('sam', true)))
  await deny(answer(sam, reply('ivy', true)))
  await deny(answer(eve, reply('eve', false)))
  await allow(answer(ivy, reply('ivy', true)))
  await allow(answer(sam, reply('sam', false)))
  await deny(F.updateDoc(at(sam, 'questions/q1'), { answers: [] }))
})

test('notifications cannot be forged or link off-site', async () => {
  const note = { userId: 'sam', fromId: 'eve', title: 't', body: 'b', link: '/learn', read: false, createdAt: 1 }
  await allow(F.setDoc(at(eve, 'notifications/n1'), note))
  await deny(F.setDoc(at(eve, 'notifications/n2'), { ...note, fromId: 'ada' }))
  await deny(F.setDoc(at(eve, 'notifications/n3'), { ...note, link: 'https://evil.test' }))
  await deny(F.setDoc(at(eve, 'notifications/n4'), { ...note, link: '//evil.test' }))
  await allow(F.updateDoc(at(sam, 'notifications/n1'), { read: true }))
  await deny(F.getDoc(at(eve, 'notifications/n1')))
})

test('coupons and payouts', async () => {
  const coupon = { percentOff: 10, courseId: 'owned', instructorId: 'ivy', active: true, uses: 0 }
  await deny(F.setDoc(at(sam, 'coupons/FREE'), coupon))
  await deny(F.setDoc(at(ivy, 'coupons/ALL'), { ...coupon, courseId: '' }))
  await allow(F.setDoc(at(ivy, 'coupons/TEN'), coupon))
  await deny(F.updateDoc(at(sam, 'coupons/TEN'), { percentOff: 100 }))
  await allow(F.updateDoc(at(sam, 'coupons/TEN'), { uses: F.increment(1) }))

  const payout = { instructorId: 'ivy', amount: 10, status: 'requested' }
  await deny(F.setDoc(at(ivy, 'payouts/p0'), { ...payout, status: 'paid' }))
  await allow(F.setDoc(at(ivy, 'payouts/p1'), payout))
  await deny(F.updateDoc(at(ivy, 'payouts/p1'), { status: 'paid' }))
  await allow(F.updateDoc(at(ada, 'payouts/p1'), { status: 'paid' }))
})

test('announcing to a large class stays inside the rules lookup limit', async () => {
  const notice = F.writeBatch(ivy)
  for (let i = 0; i < 200; i++) {
    notice.set(F.doc(F.collection(ivy, 'notifications')), {
      userId: `student-${i}`, fromId: 'ivy', title: 'Hi', body: '', link: '/learn', read: false, createdAt: 1,
    })
  }
  await allow(notice.commit())
})
