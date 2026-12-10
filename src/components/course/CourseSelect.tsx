import type { Course } from '../../lib/types'
import { Field, Select } from '../ui'

export function CourseSelect({
  courses,
  value,
  onChange,
  emptyLabel = 'Choose a course',
  required = true,
}: {
  courses: Course[]
  value: string
  onChange: (courseId: string) => void
  emptyLabel?: string
  required?: boolean
}) {
  return (
    <Field label="Course" htmlFor="course-select" required={required}>
      <Select
        id="course-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      >
        <option value="">{emptyLabel}</option>
        {courses.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </Select>
    </Field>
  )
}
