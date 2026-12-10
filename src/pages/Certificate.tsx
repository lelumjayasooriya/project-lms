import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { motion } from 'motion/react'
import type { Certificate as CertificateRecord, Course, Enrollment } from '../lib/types'
import { fetchOne } from '../services/db'
import { getCourse } from '../services/courses'
import { getCertificate, publishCertificate } from '../services/enrollments'
import { usePageTitle } from '../lib/usePageTitle'
import { COLLECTIONS } from '../lib/constants'
import { formatDate, formatDuration, lectureCount, totalDuration } from '../lib/utils'
import { Button, ButtonLink, PageLoader } from '../components/ui'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/layout/Logo'

export default function Certificate() {
  const { enrollmentId } = useParams<{ enrollmentId: string }>()
  const [certificate, setCertificate] = useState<CertificateRecord | null>(null)
  const [course, setCourse] = useState<Course | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!enrollmentId) return
    let alive = true
    ;(async () => {
      let found = await getCertificate(enrollmentId).catch(() => null)
      if (!found) {
        // Only the student can read their enrollment, so this is their own visit.
        const e = await fetchOne<Enrollment>(COLLECTIONS.enrollments, enrollmentId).catch(
          () => null,
        )
        if (e?.progress === 100) found = await publishCertificate(e).catch(() => null)
      }
      if (!alive) return
      setCertificate(found)
      if (found) setCourse(await getCourse(found.courseId).catch(() => null))
      if (alive) setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [enrollmentId])

  usePageTitle(certificate ? `Certificate — ${certificate.courseTitle}` : undefined)

  if (loading) return <PageLoader label="Loading certificate" />

  if (!certificate) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <Icon name="award" size={40} className="mx-auto text-zinc-300" />
        <h1 className="mt-5 text-2xl font-bold text-ink">Certificate not available</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Certificates are issued once a course reaches 100% completion.
        </p>
        <ButtonLink to="/learn" className="mt-6">
          My learning
        </ButtonLink>
      </div>
    )
  }

  return (
    <div className="bg-paper-soft py-10 print:bg-white print:py-0">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <ButtonLink to="/learn/certificates" variant="ghost" size="sm">
            <Icon name="chevronLeft" size={15} />
            All certificates
          </ButtonLink>
          <Button variant="dark" size="sm" onClick={() => window.print()}>
            <Icon name="file" size={15} />
            Print / Save as PDF
          </Button>
        </div>

        <motion.article
          initial={{ opacity: 0, y: 18, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-card bg-white p-8 shadow-lift ring-1 ring-zinc-200 sm:p-14 print:shadow-none print:ring-0"
        >
          {/* Corner flourishes */}
          <div className="absolute left-0 top-0 h-1.5 w-full bg-brand" aria-hidden />
          <div
            className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full opacity-[0.06]"
            style={{ background: 'radial-gradient(circle, #d01128, transparent 70%)' }}
            aria-hidden
          />

          <div className="flex items-center justify-between gap-4">
            <Logo />
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Certificate of completion
            </p>
          </div>

          <div className="mt-12 text-center">
            <p className="text-sm text-zinc-500">This certifies that</p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-5xl">
              {certificate.studentName}
            </h1>

            <div className="mx-auto mt-6 h-px w-24 bg-brand" aria-hidden />

            <p className="mt-6 text-sm text-zinc-500">has successfully completed</p>
            <h2 className="mx-auto mt-3 max-w-2xl text-xl font-bold text-ink sm:text-2xl">
              {certificate.courseTitle}
            </h2>

            {course && (
              <p className="mt-3 text-sm text-zinc-600">
                {lectureCount(course)} lectures · {formatDuration(totalDuration(course))} of
                instruction
              </p>
            )}
          </div>

          <div className="mt-14 grid gap-8 border-t border-zinc-200 pt-8 sm:grid-cols-3">
            <Detail
              label="Completed on"
              value={formatDate(certificate.completedAt)}
            />
            <Detail label="Instructor" value={certificate.instructorName} />
            <Detail
              label="Certificate ID"
              value={certificate.certificateId}
              mono
            />
          </div>

          <div className="mt-10 flex items-center justify-center gap-2.5 text-brand">
            <Icon name="award" size={26} />
            <span className="text-sm font-bold uppercase tracking-widest">Verified completion</span>
          </div>
        </motion.article>

        <p className="mt-5 text-center text-xs text-zinc-500 print:hidden">
          Share this page's URL to let anyone verify this certificate.
        </p>
      </div>
    </div>
  )
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="text-center">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{label}</p>
      <p className={`mt-1.5 text-sm font-bold text-ink ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </p>
    </div>
  )
}
