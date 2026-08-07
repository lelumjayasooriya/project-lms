import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import type { Enrollment } from '../../lib/types'
import { listEnrollmentsForStudent } from '../../services/enrollments'
import { useAuth } from '../../context/AuthContext'
import { formatDate } from '../../lib/utils'
import { PageHeader } from '../../components/layout/Shell'
import { ButtonLink, EmptyState, PageLoader } from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

export default function Certificates() {
  const { user } = useAuth()
  const [completed, setCompleted] = useState<Enrollment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let alive = true
    listEnrollmentsForStudent(user.id)
      .catch(() => [] as Enrollment[])
      .then((list) => {
        if (alive) {
          setCompleted(
            list
              .filter((e) => e.progress === 100)
              .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
          )
        }
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="Certificates"
        description="Every course you've taken to 100%. Each certificate has a shareable link."
      />

      {completed.length === 0 ? (
        <EmptyState
          icon="award"
          title="No certificates yet"
          description="Finish a course to earn your first certificate and its loyalty points."
          action={<ButtonLink to="/learn">Continue learning</ButtonLink>}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {completed.map((e, i) => (
            <motion.div
              key={e.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: i * 0.05 }}
            >
              <Link
                to={`/certificates/${e.id}`}
                className="group relative flex h-full flex-col overflow-hidden rounded-card border border-zinc-200/80 bg-white p-6 shadow-soft transition-shadow hover:shadow-lift"
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-brand" aria-hidden />

                <Icon name="award" size={30} className="text-brand" />

                <h3 className="mt-4 line-clamp-2 text-base font-bold text-ink transition-colors group-hover:text-brand">
                  {e.courseTitle}
                </h3>
                <p className="mt-1 text-sm text-zinc-500">{e.instructorName}</p>

                <div className="mt-auto pt-5">
                  <p className="text-xs text-zinc-500">
                    Completed {formatDate(e.completedAt ?? e.updatedAt)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-400">
                    {e.certificateId ?? e.id.slice(0, 14)}
                  </p>
                </div>

                <span className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-brand">
                  View certificate
                  <Icon
                    name="arrowRight"
                    size={14}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </>
  )
}
