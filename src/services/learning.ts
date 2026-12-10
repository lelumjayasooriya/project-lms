import { addDoc, deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { COLLECTIONS } from '../lib/constants'
import type { Course, Lecture, Note, QuizAttempt, Submission, UserProfile } from '../lib/types'
import { col, fetchOne, listWhere } from './db'
import { notify } from './notifications'

/** Which student, course and lecture a piece of work belongs to. */
function workOf(student: UserProfile, course: Course, lecture: Lecture) {
  return {
    studentId: student.id,
    studentName: student.name,
    courseId: course.id,
    courseTitle: course.title,
    instructorId: course.instructorId,
    lectureId: lecture.id,
    lectureTitle: lecture.title,
  }
}

/* ----------------------------------------------------------------- quizzes */

export function listAttempts(by: { studentId?: string; instructorId?: string; lectureId?: string }) {
  return listWhere<QuizAttempt>(COLLECTIONS.quizAttempts, by as Record<string, string>)
}

export async function saveAttempt(
  student: UserProfile,
  course: Course,
  lecture: Lecture,
  result: { score: number; passed: boolean },
): Promise<QuizAttempt> {
  const attempt = {
    ...workOf(student, course, lecture),
    score: result.score,
    passed: result.passed,
    createdAt: Date.now(),
  }
  const ref = await addDoc(col(COLLECTIONS.quizAttempts), attempt)
  return { ...attempt, id: ref.id }
}

/* ------------------------------------------------------------- assignments */

export function listSubmissions(by: { studentId?: string; instructorId?: string }) {
  return listWhere<Submission>(COLLECTIONS.submissions, by as Record<string, string>)
}

export function getSubmission(studentId: string, lectureId: string) {
  return fetchOne<Submission>(COLLECTIONS.submissions, `${studentId}__${lectureId}`)
}

/** Hands in an assignment, or replaces one the instructor has not graded yet. */
export async function submitAssignment(
  student: UserProfile,
  course: Course,
  lecture: Lecture,
  work: Pick<Submission, 'text' | 'fileUrl'>,
  previous: Submission | null,
): Promise<Submission> {
  const now = Date.now()
  const id = `${student.id}__${lecture.id}`
  const ref = doc(db, COLLECTIONS.submissions, id)
  let saved: Submission

  if (previous) {
    const changes = { ...work, status: 'submitted' as const, updatedAt: now }
    await updateDoc(ref, changes)
    saved = { ...previous, ...changes }
  } else {
    const body = {
      ...workOf(student, course, lecture),
      ...work,
      status: 'submitted' as const,
      createdAt: now,
      updatedAt: now,
    }
    await setDoc(ref, body)
    saved = { ...body, id }
  }

  notify(course.instructorId, {
    fromId: student.id,
    title: 'Assignment handed in',
    body: `${student.name} submitted ${lecture.title}.`,
    link: '/teach/assessments',
  })
  return saved
}

/** Grades a submission, or returns it for another try. */
export async function gradeSubmission(
  submission: Submission,
  result: Required<Pick<Submission, 'status' | 'grade' | 'feedback'>>,
): Promise<Submission> {
  const changes = { ...result, updatedAt: Date.now() }
  await updateDoc(doc(db, COLLECTIONS.submissions, submission.id), changes)
  notify(submission.studentId, {
    fromId: submission.instructorId,
    title: result.status === 'graded' ? 'Assignment graded' : 'Assignment returned',
    body:
      result.status === 'graded'
        ? `You scored ${result.grade}% on ${submission.lectureTitle}.`
        : `Your instructor wants changes to ${submission.lectureTitle}.`,
    link: '/learn/grades',
  })
  return { ...submission, ...changes }
}

/* ------------------------------------------------------------------- notes */

export function listNotes(studentId: string, courseId: string) {
  return listWhere<Note>(COLLECTIONS.notes, { studentId, courseId })
}

export async function addNote(note: Omit<Note, 'id' | 'createdAt'>): Promise<Note> {
  const body = { ...note, createdAt: Date.now() }
  const ref = await addDoc(col(COLLECTIONS.notes), body)
  return { ...body, id: ref.id }
}

export async function deleteNote(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.notes, id))
}
