import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { Course, Lecture, Section } from '../../lib/types'
import { cn, formatDuration, formatMoney } from '../../lib/utils'
import { Badge } from '../ui'
import { Icon } from '../ui/Icon'

interface Props {
  course: Pick<Course, 'sections'>
  /** Lectures the viewer may open. Anything outside this set renders locked. */
  accessible?: Set<string>
  completed?: Set<string>
  activeLectureId?: string
  onSelect?: (lecture: Lecture, locked: boolean) => void
  /** Adds per-lecture checkboxes for buying individual lectures. */
  selectable?: Set<string>
  onToggleSelect?: (lecture: Lecture) => void
  defaultOpenAll?: boolean
  showPrices?: boolean
}

export function Curriculum({
  course,
  accessible,
  completed,
  activeLectureId,
  onSelect,
  selectable,
  onToggleSelect,
  defaultOpenAll = true,
  showPrices = true,
}: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(course.sections.map((s) => [s.id, defaultOpenAll])),
  )

  return (
    <div className="divide-y divide-zinc-200 overflow-hidden rounded-card border border-zinc-200 bg-white">
      {course.sections.map((section, i) => (
        <SectionBlock
          key={section.id}
          section={section}
          index={i}
          open={open[section.id] ?? true}
          onToggle={() => setOpen((p) => ({ ...p, [section.id]: !(p[section.id] ?? true) }))}
          accessible={accessible}
          completed={completed}
          activeLectureId={activeLectureId}
          onSelect={onSelect}
          selectable={selectable}
          onToggleSelect={onToggleSelect}
          showPrices={showPrices}
        />
      ))}
    </div>
  )
}

function SectionBlock({
  section,
  index,
  open,
  onToggle,
  accessible,
  completed,
  activeLectureId,
  onSelect,
  selectable,
  onToggleSelect,
  showPrices,
}: {
  section: Section
  index: number
  open: boolean
  onToggle: () => void
} & Omit<Props, 'course' | 'defaultOpenAll'>) {
  const minutes = section.lectures.reduce((s, l) => s + l.durationMinutes, 0)
  const doneCount = completed
    ? section.lectures.filter((l) => completed.has(l.id)).length
    : 0

  return (
    <div>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 bg-paper-soft px-4 py-3.5 text-left transition-colors hover:bg-paper-sunk"
      >
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.2 }}>
          <Icon name="chevronRight" size={16} className="text-zinc-500" />
        </motion.span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-ink">
            <span className="text-zinc-400">Section {index + 1}:</span> {section.title}
          </span>
          <span className="mt-0.5 block text-xs text-zinc-500">
            {section.lectures.length} lecture{section.lectures.length === 1 ? '' : 's'} ·{' '}
            {formatDuration(minutes)}
            {completed && ` · ${doneCount}/${section.lectures.length} done`}
          </span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            {section.lectures.map((lecture) => (
              <LectureRow
                key={lecture.id}
                lecture={lecture}
                locked={accessible ? !accessible.has(lecture.id) : false}
                done={completed?.has(lecture.id) ?? false}
                active={activeLectureId === lecture.id}
                onSelect={onSelect}
                selected={selectable?.has(lecture.id)}
                onToggleSelect={onToggleSelect}
                selectMode={Boolean(onToggleSelect)}
                showPrices={showPrices}
              />
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function LectureRow({
  lecture,
  locked,
  done,
  active,
  onSelect,
  selected,
  onToggleSelect,
  selectMode,
  showPrices,
}: {
  lecture: Lecture
  locked: boolean
  done: boolean
  active: boolean
  onSelect?: (l: Lecture, locked: boolean) => void
  selected?: boolean
  onToggleSelect?: (l: Lecture) => void
  selectMode: boolean
  showPrices?: boolean
}) {
  const kindIcon = {
    video: 'play',
    embed: 'play',
    article: 'file',
    resource: 'link',
  } as const

  const body = (
    <>
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
          done ? 'border-brand bg-brand text-white' : 'border-zinc-300 text-transparent',
        )}
        aria-hidden
      >
        <Icon name="check" size={11} strokeWidth={3} />
      </span>

      <Icon
        name={locked ? 'lock' : kindIcon[lecture.kind]}
        size={13}
        className={cn('shrink-0', locked ? 'text-zinc-400' : 'text-zinc-500')}
        filled={!locked && (lecture.kind === 'video' || lecture.kind === 'embed')}
      />

      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm', active ? 'font-bold text-brand' : 'text-ink')}>
          {lecture.title}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-2">
        {lecture.isFree && <Badge tone="muted">Preview</Badge>}
        {showPrices && !lecture.isFree && lecture.price > 0 && (
          <span className="text-xs font-semibold text-ink">{formatMoney(lecture.price)}</span>
        )}
        {showPrices && !lecture.isFree && lecture.pointsPrice !== null && (
          <span className="flex items-center gap-0.5 text-xs font-semibold text-brand">
            <Icon name="gift" size={11} />
            {lecture.pointsPrice}
          </span>
        )}
        <span className="w-11 text-right text-xs tabular-nums text-zinc-500">
          {formatDuration(lecture.durationMinutes)}
        </span>
      </span>
    </>
  )

  if (selectMode) {
    const buyable = !lecture.isFree && (lecture.price > 0 || lecture.pointsPrice !== null)
    return (
      <li>
        <label
          className={cn(
            'flex w-full items-center gap-3 px-4 py-3 transition-colors',
            buyable ? 'cursor-pointer hover:bg-paper-soft' : 'cursor-not-allowed opacity-55',
            selected && 'bg-brand-tint',
          )}
        >
          <input
            type="checkbox"
            checked={selected ?? false}
            disabled={!buyable}
            onChange={() => onToggleSelect?.(lecture)}
            className="size-4 shrink-0 accent-brand"
            aria-label={`Select ${lecture.title}`}
          />
          {body}
        </label>
      </li>
    )
  }

  return (
    <li>
      <button
        onClick={() => onSelect?.(lecture, locked)}
        disabled={!onSelect}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors',
          onSelect && 'hover:bg-paper-soft',
          active && 'bg-brand-tint',
          !onSelect && 'cursor-default',
        )}
      >
        {body}
      </button>
    </li>
  )
}
