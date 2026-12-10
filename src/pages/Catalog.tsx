import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import type { Course, Level } from '../lib/types'
import { applyFilters, listPublicCourses, suggest, type SortKey } from '../services/courses'
import { LEVELS } from '../lib/constants'
import { cn } from '../lib/utils'
import { useAuth } from '../context/AuthContext'
import { CourseCard } from '../components/course/CourseCard'
import { Badge, Button, CardSkeleton, EmptyState, Input, Select } from '../components/ui'
import { Icon } from '../components/ui/Icon'

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'popular', label: 'Most popular' },
  { value: 'newest', label: 'Newest' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
]

export default function Catalog() {
  const [params, setParams] = useSearchParams()
  const { settings } = useAuth()
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [showFilters, setShowFilters] = useState(false)

  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const level = (params.get('level') ?? '') as Level | ''
  const pricing = (params.get('pricing') ?? '') as '' | 'free' | 'paid' | 'points'
  const minRating = Number(params.get('rating') ?? 0)
  const sort = (params.get('sort') ?? 'popular') as SortKey

  const [term, setTerm] = useState(q)
  const [suggestOpen, setSuggestOpen] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)

  useEffect(() => setTerm(q), [q])

  useEffect(() => {
    let alive = true
    listPublicCourses()
      .then((list) => alive && setCourses(list))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!searchRef.current?.contains(e.target as Node)) setSuggestOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const results = useMemo(
    () => applyFilters(courses, { search: q, category, level, pricing, minRating, sort }),
    [courses, q, category, level, pricing, minRating, sort],
  )

  const suggestions = useMemo(() => suggest(courses, term), [courses, term])

  const activeFilterCount = [category, level, pricing, minRating ? '1' : ''].filter(Boolean).length

  function clearAll() {
    setParams(q ? new URLSearchParams({ q }) : new URLSearchParams(), { replace: true })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <header className="mb-7">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {q ? (
            <>
              Results for <span className="text-brand">“{q}”</span>
            </>
          ) : (
            'All courses'
          )}
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          {loading ? 'Loading…' : `${results.length} course${results.length === 1 ? '' : 's'}`}
        </p>
      </header>

      {/* Search with autocomplete */}
      <div className="relative mb-5" ref={searchRef}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setParam('q', term.trim())
            setSuggestOpen(false)
          }}
        >
          <Icon
            name="search"
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400"
          />
          <Input
            value={term}
            onChange={(e) => {
              setTerm(e.target.value)
              setSuggestOpen(true)
            }}
            onFocus={() => setSuggestOpen(true)}
            placeholder="Search courses, topics, instructors…"
            aria-label="Search courses"
            className="h-13 rounded-full pl-11 pr-28"
          />
          <Button type="submit" size="sm" className="absolute right-2 top-1/2 -translate-y-1/2">
            Search
          </Button>
        </form>

        <AnimatePresence>
          {suggestOpen && term.trim() && suggestions.length > 0 && (
            <motion.ul
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1.5 shadow-lift"
            >
              {suggestions.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/courses/${s.id}`}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-paper-sunk"
                  >
                    <Icon name="search" size={14} className="shrink-0 text-zinc-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {s.title}
                      </span>
                      <span className="block truncate text-xs text-zinc-500">
                        {s.category} · {s.instructorName}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>

      <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-8">
        {/* Filter rail */}
        <div className="mb-5 lg:mb-0">
          <div className="flex items-center gap-2 lg:hidden">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
            >
              <Icon name="filter" size={15} />
              Filters
              {activeFilterCount > 0 && <Badge tone="brand">{activeFilterCount}</Badge>}
            </Button>
            <Select
              value={sort}
              onChange={(e) => setParam('sort', e.target.value)}
              aria-label="Sort courses"
              className="h-9 flex-1 py-0 text-sm"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>

          <aside
            className={cn(
              'mt-4 space-y-6 lg:sticky lg:top-24 lg:mt-0 lg:block',
              showFilters ? 'block' : 'hidden',
            )}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Filters</h2>
              {activeFilterCount > 0 && (
                <button
                  onClick={clearAll}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            <FilterGroup label="Category">
              <FilterOption
                label="All categories"
                active={!category}
                onClick={() => setParam('category', '')}
              />
              {settings.categories.map((c) => (
                <FilterOption
                  key={c}
                  label={c}
                  active={category === c}
                  onClick={() => setParam('category', category === c ? '' : c)}
                />
              ))}
            </FilterGroup>

            <FilterGroup label="Price">
              {[
                { v: '', l: 'Any price' },
                { v: 'free', l: 'Free' },
                { v: 'paid', l: 'Paid' },
                { v: 'points', l: 'Redeemable with points' },
              ].map((o) => (
                <FilterOption
                  key={o.v || 'any'}
                  label={o.l}
                  active={pricing === o.v}
                  onClick={() => setParam('pricing', o.v)}
                />
              ))}
            </FilterGroup>

            <FilterGroup label="Level">
              <FilterOption
                label="All levels"
                active={!level}
                onClick={() => setParam('level', '')}
              />
              {LEVELS.map((l) => (
                <FilterOption
                  key={l.value}
                  label={l.label}
                  active={level === l.value}
                  onClick={() => setParam('level', level === l.value ? '' : l.value)}
                />
              ))}
            </FilterGroup>

            <FilterGroup label="Rating">
              <FilterOption
                label="Any rating"
                active={!minRating}
                onClick={() => setParam('rating', '')}
              />
              {[4.5, 4, 3.5, 3].map((r) => (
                <FilterOption
                  key={r}
                  label={`${r} & up`}
                  active={minRating === r}
                  onClick={() => setParam('rating', minRating === r ? '' : String(r))}
                />
              ))}
            </FilterGroup>
          </aside>
        </div>

        {/* Results */}
        <div>
          <div className="mb-5 hidden items-center justify-between lg:flex">
            <p className="text-sm text-zinc-600">
              Showing <strong className="text-ink">{results.length}</strong> of {courses.length}{' '}
              courses
            </p>
            <Select
              value={sort}
              onChange={(e) => setParam('sort', e.target.value)}
              aria-label="Sort courses"
              className="w-52"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              icon="search"
              title="No courses match your filters"
              description="Try removing a filter or searching for something broader."
              action={
                <Button variant="secondary" onClick={clearAll}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <motion.div layout className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">{label}</h3>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

function FilterOption({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'block w-full rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors',
        active ? 'bg-brand-tint font-bold text-brand' : 'text-zinc-600 hover:bg-paper-sunk',
      )}
    >
      {label}
    </button>
  )
}
