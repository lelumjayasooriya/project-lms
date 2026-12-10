import { addDoc, arrayUnion, deleteDoc, doc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type {
  Announcement,
  Answer,
  Course,
  Lecture,
  LiveSession,
  Question,
  UserProfile,
} from '../lib/types'
import { uid } from '../lib/utils'
import { col, listWhere } from './db'
import { listEnrollmentsForInstructor } from './enrollments'
import { notify } from './notifications'

type By = { courseId: string } | { instructorId: string; courseId?: string }

/* --------------------------------------------------------------------- Q&A */

export function listQuestions(by: By) {
  return listWhere<Question>(COLLECTIONS.questions, by)
}

export async function askQuestion(
  student: UserProfile,
  course: Course,
  lecture: Lecture,
  text: string,
): Promise<Question> {
  const body: Omit<Question, 'id'> = {
    courseId: course.id,
    courseTitle: course.title,
    instructorId: course.instructorId,
    lectureId: lecture.id,
    lectureTitle: lecture.title,
    studentId: student.id,
    studentName: student.name,
    text,
    answers: [],
    resolved: false,
    createdAt: Date.now(),
  }
  const ref = await addDoc(col(COLLECTIONS.questions), body)
  notify(course.instructorId, {
    fromId: student.id,
    title: `New question in ${course.title}`,
    body: text,
    link: '/teach/questions',
  })
  return { ...body, id: ref.id }
}

export async function answerQuestion(
  question: Question,
  author: UserProfile,
  text: string,
): Promise<Question> {
  const answer: Answer = {
    id: uid('ans'),
    authorId: author.id,
    authorName: author.name,
    isInstructor: author.id === question.instructorId,
    text,
    createdAt: Date.now(),
  }
  await updateDoc(doc(db, COLLECTIONS.questions, question.id), { answers: arrayUnion(answer) })
  notify(question.studentId, {
    fromId: author.id,
    title: `${author.name} answered your question`,
    body: text,
    link: `/learn/${question.courseId}/player?lecture=${question.lectureId}&tab=qa`,
  })
  return { ...question, answers: [...question.answers, answer] }
}

export async function setResolved(id: string, resolved: boolean): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.questions, id), { resolved })
}

export async function deleteQuestion(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.questions, id))
}

/* ----------------------------------------------- announcements, live classes */

/** Tells everyone in one of an instructor's courses about something new. */
async function notifyClass(
  item: { instructorId: string; courseId: string; courseTitle: string },
  title: string,
  link: string,
): Promise<void> {
  const all = await listEnrollmentsForInstructor(item.instructorId)
  notify(
    all.filter((e) => e.courseId === item.courseId).map((e) => e.studentId),
    { fromId: item.instructorId, title, body: item.courseTitle, link },
  )
}

export function listAnnouncements(by: By) {
  return listWhere<Announcement>(COLLECTIONS.announcements, by)
}

export async function postAnnouncement(
  draft: Omit<Announcement, 'id' | 'createdAt'>,
): Promise<Announcement> {
  const body = { ...draft, createdAt: Date.now() }
  const ref = await addDoc(col(COLLECTIONS.announcements), body)
  notifyClass(body, body.title, `/learn/${body.courseId}/player?tab=news`).catch(() => {})
  return { ...body, id: ref.id }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.announcements, id))
}

export function listLiveSessions(by: By) {
  return listWhere<LiveSession>(COLLECTIONS.liveSessions, by)
}

export async function scheduleSession(
  draft: Omit<LiveSession, 'id' | 'createdAt'>,
): Promise<LiveSession> {
  const body = { ...draft, createdAt: Date.now() }
  const ref = await addDoc(col(COLLECTIONS.liveSessions), body)
  notifyClass(body, `Live class: ${body.title}`, '/learn/schedule').catch(() => {})
  return { ...body, id: ref.id }
}

export async function cancelSession(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.liveSessions, id))
}
