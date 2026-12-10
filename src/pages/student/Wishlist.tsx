import { useEffect, useState } from 'react'
import type { Course } from '../../lib/types'
import { listCoursesByIds } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { PageHeader } from '../../components/layout/Shell'
import { CourseCard } from '../../components/course/CourseCard'
import { ButtonLink, EmptyState, PageLoader } from '../../components/ui'

export default function Wishlist() {
  const { user } = useAuth()
  const [courses, setCourses] = useState<Course[] | null>(null)
  // A string, so an unrelated profile update does not reload the page.
  const ids = user?.wishlist?.join() ?? ''

  useEffect(() => {
    let alive = true
    listCoursesByIds(ids ? ids.split(',') : []).then((list) => alive && setCourses(list))
    return () => {
      alive = false
    }
  }, [ids])

  if (!courses) return <PageLoader />

  return (
    <>
      <PageHeader title="Wishlist" description="Courses you saved for later." />
      {courses.length === 0 ? (
        <EmptyState
          icon="heart"
          title="Nothing saved yet"
          description="Tap the heart on any course to keep it here."
          action={<ButtonLink to="/courses">Browse courses</ButtonLink>}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      )}
    </>
  )
}
