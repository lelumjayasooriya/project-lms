import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { usePageTitle } from '../lib/usePageTitle'

/*
 * The terms and privacy text describe what the app does, but are a starting
 * point: have them checked against local law before opening to the public.
 */

function Page({ title, children }: { title: string; children: ReactNode }) {
  usePageTitle(title)
  return (
    <article className="mx-auto max-w-2xl space-y-8 px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
      {children}
    </article>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-zinc-700">{children}</div>
    </section>
  )
}

const link = 'font-semibold text-brand hover:underline'

export function Help() {
  const { settings } = useAuth()
  return (
    <Page title="Help">
      <Section title="How do I get a course?">
        <p>
          Open it from <Link to="/courses" className={link}>Courses</Link> and choose Enrol. Free
          courses open straight away.{' '}
          {settings.paymentMode === 'manual' &&
            'For paid courses, follow the payment steps at checkout. Yours opens once an administrator confirms the payment, and your purchase history shows where it stands.'}
        </p>
      </Section>
      <Section title="What are loyalty points?">
        <p>
          You earn {settings.pointsPerCompletion} for each course you finish, and can spend them on
          any course that shows a points price.
          {settings.pointsExpiryDays > 0 &&
            ` Points you have not spent expire after ${settings.pointsExpiryDays} days.`}
        </p>
      </Section>
      <Section title="How do I get a certificate?">
        <p>
          Complete every lecture. Quizzes count once you pass, and assignments once you hand them
          in. Anyone with the certificate's link can check that it is real.
        </p>
      </Section>
      <Section title="I'm stuck on a lecture">
        <p>
          Ask under Q&amp;A beneath the lecture, or message your instructor from{' '}
          <Link to="/messages" className={link}>Messages</Link>.
        </p>
      </Section>
      <Section title="I forgot my password">
        <p>
          <Link to="/forgot-password" className={link}>Reset it here</Link>.
        </p>
      </Section>
    </Page>
  )
}

export function Terms() {
  return (
    <Page title="Terms of use">
      <Section title="Your account">
        <p>
          Keep your password private and your details accurate. You are responsible for what happens
          under your account. We may suspend accounts that break these terms.
        </p>
      </Section>
      <Section title="Courses you buy">
        <p>
          Buying a course or lecture lets you personally watch and use it here. You may not copy,
          share or resell it.
        </p>
      </Section>
      <Section title="Courses you teach">
        <p>
          You keep ownership of what you upload and must have the right to share it. You allow us
          to show it to students who enrol. We may hide courses that break these terms.
        </p>
      </Section>
      <Section title="Loyalty points">
        <p>Points have no cash value and cannot be transferred.</p>
      </Section>
      <Section title="Being a good neighbour">
        <p>Do not harass others, post anything unlawful, or try to break or misuse the service.</p>
      </Section>
    </Page>
  )
}

export function Privacy() {
  return (
    <Page title="Privacy policy">
      <Section title="What we keep">
        <p>
          Your name, email and profile, the courses you take, your progress, grades, purchases,
          reviews, questions and messages.
        </p>
      </Section>
      <Section title="Who can see it">
        <p>
          Instructors see the progress and work of students in their courses. Your reviews and
          certificates are public. Instructors' profiles, including their email, are public too.
          Other signed-in members can see your profile, including your email. Administrators can see
          account and order records.
        </p>
      </Section>
      <Section title="Services we use">
        <p>
          Accounts and data are stored with Google Firebase, which may also measure how the site is
          used. Uploaded images, videos and files are stored with Cloudinary.
        </p>
      </Section>
      <Section title="Your choices">
        <p>
          Edit your profile in Settings. To have your account and data removed, contact an
          administrator.
        </p>
      </Section>
    </Page>
  )
}
