import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import type { Course, Lecture, LectureKind, Level, Quiz, Section } from '../../lib/types'
import { getCourseForEditing, saveCourse } from '../../services/courses'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { LANGUAGES, LECTURE_ICONS, LEVELS } from '../../lib/constants'
import { cn, formatDuration, formatMoney, uid } from '../../lib/utils'
import { MediaUpload } from '../../components/course/MediaUpload'
import { QuizBuilder } from '../../components/course/QuizBuilder'
import { PageHeader } from '../../components/layout/Shell'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageLoader,
  Select,
  Switch,
  Tabs,
  Textarea,
} from '../../components/ui'
import { Icon } from '../../components/ui/Icon'

const LECTURE_KINDS: { value: LectureKind; label: string; hint: string }[] = [
  { value: 'video', label: 'Uploaded video', hint: 'Upload a video file' },
  { value: 'embed', label: 'Embedded video', hint: 'YouTube, Vimeo, etc.' },
  { value: 'article', label: 'Article', hint: 'Rich text lesson' },
  { value: 'resource', label: 'Resource', hint: 'Downloadable or external link' },
  { value: 'quiz', label: 'Quiz', hint: 'Graded automatically' },
  { value: 'assignment', label: 'Assignment', hint: 'Handed in, graded by you' },
]

const BLANK_QUIZ: Quiz = { passPercent: 70, maxAttempts: 0, timeLimitMinutes: 0, questions: [] }

/** Why a quiz could never be passed, or null when it is fine. */
function quizProblem(lecture: Lecture): string | null {
  if (lecture.kind !== 'quiz') return null
  const questions = lecture.quiz?.questions ?? []
  if (questions.length === 0) return `“${lecture.title}” has no questions.`
  const broken = questions.findIndex(
    (q) =>
      !q.text.trim() ||
      (q.type === 'text' ? !q.options.some((o) => o.trim()) : q.correct.length === 0),
  )
  return broken < 0
    ? null
    : `Question ${broken + 1} in “${lecture.title}” needs its text and a correct answer.`
}

function blankLecture(): Lecture {
  return {
    id: uid('lec'),
    title: 'New lecture',
    description: '',
    kind: 'video',
    contentUrl: '',
    body: '',
    durationMinutes: 5,
    resources: [],
    isFree: false,
    price: 0,
    pointsPrice: null,
  }
}

function blankSection(index: number): Section {
  return { id: uid('sec'), title: `Section ${index}`, lectures: [blankLecture()] }
}

function blankCourse(
  instructorId: string,
  name: string,
  category: string,
  avatar?: string,
): Course {
  const now = Date.now()
  return {
    id: '',
    instructorId,
    instructorName: name,
    instructorAvatar: avatar ?? '',
    title: '',
    subtitle: '',
    description: '',
    category,
    tags: [],
    thumbnailUrl: '',
    promoVideoUrl: '',
    level: 'beginner',
    language: 'English',
    outcomes: [''],
    sections: [blankSection(1)],
    price: 49,
    pointsPrice: null,
    status: 'draft',
    moderation: 'approved',
    featured: false,
    ratingSum: 0,
    ratingCount: 0,
    enrollmentCount: 0,
    views: 0,
    createdAt: now,
    updatedAt: now,
  }
}

export default function CourseBuilder() {
  const { courseId } = useParams<{ courseId: string }>()
  const navigate = useNavigate()
  const { user, settings } = useAuth()
  const userId = user?.id
  const { toast } = useToast()

  const [course, setCourse] = useState<Course | null>(null)
  const [loading, setLoading] = useState(Boolean(courseId))
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState('basics')
  const [tagInput, setTagInput] = useState('')

  useEffect(() => {
    if (!user) return

    if (!courseId) {
      setCourse(blankCourse(user.id, user.name, settings.categories[0] ?? '', user.avatarUrl))
      return
    }

    let alive = true
    getCourseForEditing(courseId)
      .catch(() => null)
      .then((c) => {
        if (!alive) return
        if (!c) {
          toast('Course not found.', 'error')
          navigate('/teach/courses')
          return
        }
        if (c.instructorId !== user.id && user.role !== 'admin') {
          toast('You can only edit your own courses.', 'error')
          navigate('/teach/courses')
          return
        }
        setCourse(c)
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // Keyed on the id: a live profile update must not throw away unsaved edits.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, userId, navigate, toast])

  function patch(changes: Partial<Course>) {
    setCourse((prev) => (prev ? { ...prev, ...changes } : prev))
  }

  function patchSection(sectionId: string, changes: Partial<Section>) {
    setCourse((prev) =>
      prev
        ? {
            ...prev,
            sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, ...changes } : s)),
          }
        : prev,
    )
  }

  function patchLecture(sectionId: string, lectureId: string, changes: Partial<Lecture>) {
    setCourse((prev) =>
      prev
        ? {
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    lectures: s.lectures.map((l) =>
                      l.id === lectureId ? { ...l, ...changes } : l,
                    ),
                  }
                : s,
            ),
          }
        : prev,
    )
  }

  async function save(publish?: boolean) {
    if (!course || !user) return

    if (!course.title.trim()) {
      setTab('basics')
      return toast('Give your course a title first.', 'error')
    }
    if (publish) {
      if (user.status === 'pending') {
        return toast('Your instructor account is still awaiting approval.', 'error')
      }
      if (course.sections.every((s) => s.lectures.length === 0)) {
        setTab('curriculum')
        return toast('Add at least one lecture before publishing.', 'error')
      }
      const problem = course.sections.flatMap((s) => s.lectures).map(quizProblem).find(Boolean)
      if (problem) {
        setTab('curriculum')
        return toast(problem, 'error')
      }
    }

    const cleaned: Course = {
      ...course,
      id: courseId ?? '',
      title: course.title.trim(),
      subtitle: course.subtitle.trim(),
      outcomes: course.outcomes.map((o) => o.trim()).filter(Boolean),
      status: publish ? 'published' : course.status,
      updatedAt: Date.now(),
    }

    setSaving(true)
    try {
      const savedId = await saveCourse(cleaned)
      if (courseId) {
        setCourse(cleaned)
        toast(publish ? 'Course published.' : 'Changes saved.', 'success')
      } else {
        toast(publish ? 'Course published.' : 'Draft created.', 'success')
        navigate(`/teach/courses/${savedId}/edit`, { replace: true })
      }
    } catch {
      toast('Could not save the course.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading || !course) return <PageLoader label="Loading course" />

  const lectureTotal = course.sections.reduce((s, sec) => s + sec.lectures.length, 0)
  const minutes = course.sections.reduce(
    (s, sec) => s + sec.lectures.reduce((m, l) => m + (l.durationMinutes || 0), 0),
    0,
  )

  return (
    <>
      <PageHeader
        title={courseId ? 'Edit course' : 'Create a course'}
        description={
          courseId
            ? `${lectureTotal} lectures · ${formatDuration(minutes)} · ${course.status}`
            : 'Fill in the basics, build your curriculum, then set your prices.'
        }
        action={
          <div className="flex gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => save(false)} loading={saving}>
              Save draft
            </Button>
            <Button size="sm" onClick={() => save(true)} loading={saving}>
              {course.status === 'published' ? 'Save & keep live' : 'Publish'}
            </Button>
          </div>
        }
      />

      <Tabs
        tabs={[
          { id: 'basics', label: 'Basics' },
          { id: 'curriculum', label: 'Curriculum', count: lectureTotal },
          { id: 'pricing', label: 'Pricing' },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="pt-6">
        {/* ------------------------------------------------------ Basics */}
        {tab === 'basics' && (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              <Card className="space-y-5">
                <Field label="Course title" required htmlFor="title">
                  <Input
                    id="title"
                    value={course.title}
                    onChange={(e) => patch({ title: e.target.value })}
                    placeholder="Modern React from the ground up"
                    maxLength={90}
                  />
                </Field>

                <Field
                  label="Subtitle"
                  htmlFor="subtitle"
                  hint="One sentence shown under the title and on course cards."
                >
                  <Input
                    id="subtitle"
                    value={course.subtitle}
                    onChange={(e) => patch({ subtitle: e.target.value })}
                    placeholder="Build production apps with hooks, routing and state"
                    maxLength={140}
                  />
                </Field>

                <Field label="Description" htmlFor="description" hint="Blank lines separate paragraphs.">
                  <Textarea
                    id="description"
                    rows={8}
                    value={course.description}
                    onChange={(e) => patch({ description: e.target.value })}
                    placeholder="Who this course is for, what it covers, and what students will be able to do afterwards."
                  />
                </Field>
              </Card>

              <Card>
                <h2 className="text-base font-bold text-ink">What students will learn</h2>
                <p className="mt-0.5 text-sm text-zinc-600">
                  Shown as a checklist near the top of the course page.
                </p>

                <div className="mt-4 space-y-2.5">
                  {course.outcomes.map((outcome, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        value={outcome}
                        onChange={(e) => {
                          const next = [...course.outcomes]
                          next[i] = e.target.value
                          patch({ outcomes: next })
                        }}
                        placeholder="Build and deploy a full-stack app"
                        aria-label={`Learning outcome ${i + 1}`}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Remove outcome"
                        onClick={() =>
                          patch({ outcomes: course.outcomes.filter((_, j) => j !== i) })
                        }
                      >
                        <Icon name="trash" size={15} />
                      </Button>
                    </div>
                  ))}
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => patch({ outcomes: [...course.outcomes, ''] })}
                >
                  <Icon name="plus" size={14} />
                  Add outcome
                </Button>
              </Card>
            </div>

            <div className="space-y-5">
              <Card>
                <MediaUpload
                  label="Course thumbnail"
                  value={course.thumbnailUrl}
                  onChange={(url) => patch({ thumbnailUrl: url })}
                  kind="image"
                  hint="16:9 works best — around 1280×720."
                />
              </Card>

              <Card>
                <MediaUpload
                  label="Promo video"
                  value={course.promoVideoUrl ?? ''}
                  onChange={(url) => patch({ promoVideoUrl: url })}
                  kind="video"
                  hint="A short preview students can watch before buying."
                />
              </Card>

              <Card className="space-y-4">
                <Field label="Category" htmlFor="category">
                  <Select
                    id="category"
                    value={course.category}
                    onChange={(e) => patch({ category: e.target.value })}
                  >
                    {[...new Set([course.category, ...settings.categories])].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Level" htmlFor="level">
                  <Select
                    id="level"
                    value={course.level}
                    onChange={(e) => patch({ level: e.target.value as Level })}
                  >
                    {LEVELS.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Language" htmlFor="language">
                  <Select
                    id="language"
                    value={course.language}
                    onChange={(e) => patch({ language: e.target.value })}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Tags" hint="Press Enter to add. Helps students find your course.">
                  <Input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        const t = tagInput.trim().toLowerCase()
                        if (t && !course.tags.includes(t)) {
                          patch({ tags: [...course.tags, t] })
                        }
                        setTagInput('')
                      }
                    }}
                    placeholder="react, typescript…"
                  />
                </Field>

                {course.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {course.tags.map((t) => (
                      <button
                        key={t}
                        onClick={() => patch({ tags: course.tags.filter((x) => x !== t) })}
                        className="group"
                        aria-label={`Remove tag ${t}`}
                      >
                        <Badge tone="outline" className="group-hover:bg-brand-tint group-hover:text-brand">
                          {t}
                          <Icon name="close" size={10} />
                        </Badge>
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* -------------------------------------------------- Curriculum */}
        {tab === 'curriculum' && (
          <CurriculumBuilder
            course={course}
            onReorderSections={(sections) => patch({ sections })}
            onPatchSection={patchSection}
            onPatchLecture={patchLecture}
            onAddSection={() =>
              patch({ sections: [...course.sections, blankSection(course.sections.length + 1)] })
            }
            onRemoveSection={(id) =>
              patch({ sections: course.sections.filter((s) => s.id !== id) })
            }
            onAddLecture={(sectionId) =>
              patchSection(sectionId, {
                lectures: [
                  ...(course.sections.find((s) => s.id === sectionId)?.lectures ?? []),
                  blankLecture(),
                ],
              })
            }
            onRemoveLecture={(sectionId, lectureId) =>
              patchSection(sectionId, {
                lectures: (course.sections.find((s) => s.id === sectionId)?.lectures ?? []).filter(
                  (l) => l.id !== lectureId,
                ),
              })
            }
          />
        )}

        {/* ----------------------------------------------------- Pricing */}
        {tab === 'pricing' && (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              <Card className="space-y-5">
                <div>
                  <h2 className="text-base font-bold text-ink">Whole-course price</h2>
                  <p className="mt-0.5 text-sm text-zinc-600">
                    What a student pays to unlock every lecture at once. Set 0 to make the course
                    free.
                  </p>
                </div>

                <Field label={`Price (${settings.currency})`} htmlFor="price">
                  <Input
                    id="price"
                    type="number"
                    min={0}
                    step={1}
                    value={course.price}
                    onChange={(e) => patch({ price: Math.max(0, Number(e.target.value)) })}
                  />
                </Field>

                <Switch
                  checked={course.pointsPrice !== null}
                  onChange={(on) => patch({ pointsPrice: on ? 3 : null })}
                  label="Let students redeem this course with loyalty points"
                  description="They get the whole course free in exchange for points."
                />

                {course.pointsPrice !== null && (
                  <Field label="Points cost" htmlFor="pointsPrice">
                    <Input
                      id="pointsPrice"
                      type="number"
                      min={1}
                      value={course.pointsPrice}
                      onChange={(e) =>
                        patch({ pointsPrice: Math.max(1, Number(e.target.value)) })
                      }
                    />
                  </Field>
                )}
              </Card>

              <Card>
                <h2 className="text-base font-bold text-ink">Per-lecture pricing</h2>
                <p className="mt-0.5 text-sm text-zinc-600">
                  Each lecture carries its own price, free toggle and points cost. Edit them
                  individually in the Curriculum tab.
                </p>

                <div className="mt-4 divide-y divide-zinc-200 rounded-xl border border-zinc-200">
                  {course.sections.flatMap((s) =>
                    s.lectures.map((l) => (
                      <div
                        key={l.id}
                        className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
                      >
                        <span className="min-w-0 flex-1 truncate text-ink">{l.title}</span>
                        {l.isFree ? (
                          <Badge tone="muted">Free preview</Badge>
                        ) : (
                          <>
                            <span className="font-semibold text-ink tabular-nums">
                              {formatMoney(l.price)}
                            </span>
                            {l.pointsPrice !== null && (
                              <span className="flex items-center gap-1 text-xs font-bold text-brand">
                                <Icon name="gift" size={11} />
                                {l.pointsPrice}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )),
                  )}

                  {lectureTotal === 0 && (
                    <p className="px-4 py-6 text-center text-sm text-zinc-500">
                      No lectures yet. Add some in the Curriculum tab.
                    </p>
                  )}
                </div>
              </Card>
            </div>

            <Card className="h-fit">
              <h2 className="text-base font-bold text-ink">Pricing summary</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <SummaryRow
                  label="Full course"
                  value={course.price === 0 ? 'Free' : formatMoney(course.price)}
                />
                <SummaryRow
                  label="Points price"
                  value={course.pointsPrice === null ? 'Not redeemable' : `${course.pointsPrice} pts`}
                />
                <SummaryRow
                  label="Free previews"
                  value={String(
                    course.sections.flatMap((s) => s.lectures).filter((l) => l.isFree).length,
                  )}
                />
                <SummaryRow
                  label="Sold individually"
                  value={String(
                    course.sections
                      .flatMap((s) => s.lectures)
                      .filter((l) => !l.isFree && l.price > 0).length,
                  )}
                />
              </dl>

              <div className="mt-5 rounded-xl bg-paper-sunk p-4 text-xs leading-relaxed text-zinc-600">
                Mixing works well: make the first lecture a free preview, price a few standout
                lectures individually, and offer the bundle at a discount.
              </div>
            </Card>
          </div>
        )}
      </div>
    </>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-zinc-600">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/*                            Curriculum builder                            */
/* ------------------------------------------------------------------------ */

function CurriculumBuilder({
  course,
  onReorderSections,
  onPatchSection,
  onPatchLecture,
  onAddSection,
  onRemoveSection,
  onAddLecture,
  onRemoveLecture,
}: {
  course: Course
  onReorderSections: (sections: Section[]) => void
  onPatchSection: (id: string, changes: Partial<Section>) => void
  onPatchLecture: (sectionId: string, lectureId: string, changes: Partial<Lecture>) => void
  onAddSection: () => void
  onRemoveSection: (id: string) => void
  onAddLecture: (sectionId: string) => void
  onRemoveLecture: (sectionId: string, lectureId: string) => void
}) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const dragSection = useRef<number | null>(null)
  const dragLecture = useRef<{ sectionId: string; index: number } | null>(null)

  function reorderSections(from: number, to: number) {
    const next = [...course.sections]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onReorderSections(next)
  }

  function reorderLectures(sectionId: string, from: number, to: number) {
    const section = course.sections.find((s) => s.id === sectionId)
    if (!section) return
    const next = [...section.lectures]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onPatchSection(sectionId, { lectures: next })
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-paper-sunk px-4 py-3 text-sm text-zinc-600">
        Drag the <Icon name="drag" size={13} className="inline text-zinc-400" /> handle to reorder
        sections and lectures. Click a lecture to edit its content and price.
      </div>

      {course.sections.map((section, sectionIndex) => (
        <div
          key={section.id}
          draggable
          onDragStart={() => (dragSection.current = sectionIndex)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragSection.current !== null && dragSection.current !== sectionIndex) {
              reorderSections(dragSection.current, sectionIndex)
            }
            dragSection.current = null
          }}
          className="overflow-hidden rounded-card border border-zinc-200 bg-white shadow-soft"
        >
          <div className="flex items-center gap-3 border-b border-zinc-200 bg-paper-soft px-4 py-3">
            <span className="cursor-grab text-zinc-400 active:cursor-grabbing" aria-hidden>
              <Icon name="drag" size={16} />
            </span>

            <span className="shrink-0 text-xs font-bold text-zinc-400">
              {String(sectionIndex + 1).padStart(2, '0')}
            </span>

            <Input
              value={section.title}
              onChange={(e) => onPatchSection(section.id, { title: e.target.value })}
              aria-label={`Section ${sectionIndex + 1} title`}
              className="h-9 flex-1 border-transparent bg-transparent font-bold hover:border-zinc-300"
            />

            <span className="hidden shrink-0 text-xs text-zinc-500 sm:block">
              {section.lectures.length} lecture{section.lectures.length === 1 ? '' : 's'}
            </span>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => onRemoveSection(section.id)}
              aria-label="Delete section"
            >
              <Icon name="trash" size={15} />
            </Button>
          </div>

          <ul className="divide-y divide-zinc-100">
            {section.lectures.map((lecture, lectureIndex) => (
              <li
                key={lecture.id}
                draggable
                onDragStart={(e) => {
                  e.stopPropagation()
                  dragLecture.current = { sectionId: section.id, index: lectureIndex }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.stopPropagation()
                  const from = dragLecture.current
                  if (from?.sectionId === section.id && from.index !== lectureIndex) {
                    reorderLectures(section.id, from.index, lectureIndex)
                  }
                  dragLecture.current = null
                }}
              >
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="cursor-grab text-zinc-300 active:cursor-grabbing" aria-hidden>
                    <Icon name="drag" size={15} />
                  </span>

                  <button
                    onClick={() => setExpanded(expanded === lecture.id ? null : lecture.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    aria-expanded={expanded === lecture.id}
                  >
                    <Icon
                      name={LECTURE_ICONS[lecture.kind]}
                      size={13}
                      className="shrink-0 text-zinc-400"
                    />
                    <span className="truncate text-sm font-medium text-ink">{lecture.title}</span>
                  </button>

                  <span className="hidden shrink-0 items-center gap-2 sm:flex">
                    {lecture.isFree ? (
                      <Badge tone="muted">Free</Badge>
                    ) : (
                      <span className="text-xs font-semibold text-zinc-600 tabular-nums">
                        {formatMoney(lecture.price)}
                      </span>
                    )}
                    <span className="w-11 text-right text-xs text-zinc-400 tabular-nums">
                      {formatDuration(lecture.durationMinutes)}
                    </span>
                  </span>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveLecture(section.id, lecture.id)}
                    aria-label="Delete lecture"
                  >
                    <Icon name="trash" size={14} />
                  </Button>
                </div>

                <AnimatePresence initial={false}>
                  {expanded === lecture.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <LectureEditor
                        lecture={lecture}
                        onChange={(changes) => onPatchLecture(section.id, lecture.id, changes)}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            ))}
          </ul>

          <div className="border-t border-zinc-100 px-4 py-3">
            <Button variant="ghost" size="sm" onClick={() => onAddLecture(section.id)}>
              <Icon name="plus" size={14} />
              Add lecture
            </Button>
          </div>
        </div>
      ))}

      <Button variant="secondary" onClick={onAddSection}>
        <Icon name="plus" size={15} />
        Add section
      </Button>
    </div>
  )
}

function LectureEditor({
  lecture,
  onChange,
}: {
  lecture: Lecture
  onChange: (changes: Partial<Lecture>) => void
}) {
  return (
    <div className="space-y-5 border-t border-zinc-100 bg-paper-soft px-4 py-5 sm:px-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lecture title" htmlFor={`t-${lecture.id}`}>
          <Input
            id={`t-${lecture.id}`}
            value={lecture.title}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </Field>

        <Field label="Duration (minutes)" htmlFor={`d-${lecture.id}`}>
          <Input
            id={`d-${lecture.id}`}
            type="number"
            min={0}
            value={lecture.durationMinutes}
            onChange={(e) => onChange({ durationMinutes: Math.max(0, Number(e.target.value)) })}
          />
        </Field>
      </div>

      <Field label="Short description" htmlFor={`desc-${lecture.id}`}>
        <Input
          id={`desc-${lecture.id}`}
          value={lecture.description ?? ''}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="One line shown under the player."
        />
      </Field>

      <Field label="Lecture type">
        <div className="grid gap-2 sm:grid-cols-3">
          {LECTURE_KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              onClick={() =>
                onChange({
                  kind: k.value,
                  ...(k.value === 'quiz' && !lecture.quiz ? { quiz: BLANK_QUIZ } : {}),
                })
              }
              aria-pressed={lecture.kind === k.value}
              className={cn(
                'rounded-xl border-2 p-3 text-left transition-colors',
                lecture.kind === k.value
                  ? 'border-brand bg-brand-tint'
                  : 'border-zinc-200 bg-white hover:border-zinc-300',
              )}
            >
              <span className="block text-xs font-bold text-ink">{k.label}</span>
              <span className="mt-0.5 block text-[11px] text-zinc-500">{k.hint}</span>
            </button>
          ))}
        </div>
      </Field>

      {(lecture.kind === 'video' || lecture.kind === 'embed') && (
        <MediaUpload
          label={lecture.kind === 'video' ? 'Video file' : 'Video link'}
          value={lecture.contentUrl ?? ''}
          onChange={(url) => onChange({ contentUrl: url })}
          kind="video"
        />
      )}

      {lecture.kind === 'article' && (
        <>
          <Field label="Article body" htmlFor={`body-${lecture.id}`}>
            <Textarea
              id={`body-${lecture.id}`}
              rows={8}
              value={lecture.body ?? ''}
              onChange={(e) => onChange({ body: e.target.value })}
              placeholder="Write the lesson. Blank lines separate paragraphs."
            />
          </Field>
          <MediaUpload
            label="Header image (optional)"
            value={lecture.imageUrl ?? ''}
            onChange={(url) => onChange({ imageUrl: url })}
            kind="image"
          />
        </>
      )}

      {lecture.kind === 'quiz' && (
        <QuizBuilder
          quiz={lecture.quiz ?? BLANK_QUIZ}
          onChange={(quiz) => onChange({ quiz })}
        />
      )}

      {lecture.kind === 'assignment' && (
        <Field label="Instructions" htmlFor={`body-${lecture.id}`}>
          <Textarea
            id={`body-${lecture.id}`}
            rows={8}
            value={lecture.body ?? ''}
            onChange={(e) => onChange({ body: e.target.value })}
            placeholder="What should students do, and how will you grade it?"
          />
        </Field>
      )}

      {lecture.kind === 'resource' && (
        <Field label="Resource URL" htmlFor={`res-${lecture.id}`}>
          <Input
            id={`res-${lecture.id}`}
            value={lecture.contentUrl ?? ''}
            onChange={(e) => onChange({ contentUrl: e.target.value })}
            placeholder="https://…"
          />
        </Field>
      )}

      {/* Attachments */}
      <div>
        <p className="mb-2 text-sm font-semibold text-ink">Attachments &amp; links</p>
        <div className="space-y-2">
          {lecture.resources.map((r, i) => (
            <div key={r.id} className="flex gap-2">
              <Input
                value={r.label}
                onChange={(e) => {
                  const next = [...lecture.resources]
                  next[i] = { ...r, label: e.target.value }
                  onChange({ resources: next })
                }}
                placeholder="Label"
                className="sm:max-w-48"
              />
              <Input
                value={r.url}
                onChange={(e) => {
                  const next = [...lecture.resources]
                  next[i] = { ...r, url: e.target.value }
                  onChange({ resources: next })
                }}
                placeholder="https://…"
              />
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove attachment"
                onClick={() => onChange({ resources: lecture.resources.filter((x) => x.id !== r.id) })}
              >
                <Icon name="trash" size={14} />
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() =>
            onChange({
              resources: [...lecture.resources, { id: uid('res'), label: '', url: '' }],
            })
          }
        >
          <Icon name="plus" size={14} />
          Add attachment
        </Button>
      </div>

      {/* Per-lecture pricing */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <p className="text-sm font-bold text-ink">Pricing for this lecture</p>

        <div className="mt-3.5 space-y-4">
          <Switch
            checked={lecture.isFree}
            onChange={(on) =>
              onChange({ isFree: on, ...(on ? { price: 0, pointsPrice: null } : {}) })
            }
            label="Free preview"
            description="Anyone can watch this without buying."
          />

          {!lecture.isFree && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Individual price (USD)"
                htmlFor={`p-${lecture.id}`}
                hint="0 means this lecture is only sold as part of the course."
              >
                <Input
                  id={`p-${lecture.id}`}
                  type="number"
                  min={0}
                  value={lecture.price}
                  onChange={(e) => onChange({ price: Math.max(0, Number(e.target.value)) })}
                />
              </Field>

              <div className="space-y-3">
                <Switch
                  checked={lecture.pointsPrice !== null}
                  onChange={(on) => onChange({ pointsPrice: on ? 1 : null })}
                  label="Redeemable with points"
                />
                {lecture.pointsPrice !== null && (
                  <Input
                    type="number"
                    min={1}
                    value={lecture.pointsPrice}
                    onChange={(e) => onChange({ pointsPrice: Math.max(1, Number(e.target.value)) })}
                    aria-label="Points cost for this lecture"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
