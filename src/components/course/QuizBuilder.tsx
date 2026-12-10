import type { Quiz, QuizQuestion } from '../../lib/types'
import { clamp, uid } from '../../lib/utils'
import { Button, Field, Input, Select } from '../ui'
import { Icon } from '../ui/Icon'

const blankQuestion = (): QuizQuestion => ({
  id: uid('q'),
  text: '',
  type: 'single',
  options: ['', ''],
  correct: [],
  explanation: '',
})

/** Edits the questions and passing rules of a quiz lecture. */
export function QuizBuilder({
  quiz,
  onChange,
}: {
  quiz: Quiz
  onChange: (next: Quiz) => void
}) {
  const setNumber = (key: 'passPercent' | 'maxAttempts' | 'timeLimitMinutes', max: number) =>
    function (e: React.ChangeEvent<HTMLInputElement>) {
      onChange({ ...quiz, [key]: clamp(Math.floor(Number(e.target.value)) || 0, 0, max) })
    }

  function patchQuestion(id: string, changes: Partial<QuizQuestion>) {
    onChange({
      ...quiz,
      questions: quiz.questions.map((q) => (q.id === id ? { ...q, ...changes } : q)),
    })
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Pass mark (%)">
          <Input
            type="number"
            min={0}
            max={100}
            value={quiz.passPercent}
            onChange={setNumber('passPercent', 100)}
            aria-label="Pass mark in percent"
          />
        </Field>
        <Field label="Attempts allowed" hint="0 is unlimited.">
          <Input
            type="number"
            min={0}
            value={quiz.maxAttempts}
            onChange={setNumber('maxAttempts', 100)}
            aria-label="Attempts allowed"
          />
        </Field>
        <Field label="Time limit (minutes)" hint="0 is untimed.">
          <Input
            type="number"
            min={0}
            value={quiz.timeLimitMinutes}
            onChange={setNumber('timeLimitMinutes', 600)}
            aria-label="Time limit in minutes"
          />
        </Field>
      </div>

      {quiz.questions.map((q, i) => (
        <QuestionEditor
          key={q.id}
          question={q}
          number={i + 1}
          onChange={(changes) => patchQuestion(q.id, changes)}
          onRemove={() =>
            onChange({ ...quiz, questions: quiz.questions.filter((x) => x.id !== q.id) })
          }
        />
      ))}

      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onChange({ ...quiz, questions: [...quiz.questions, blankQuestion()] })}
      >
        <Icon name="plus" size={14} />
        Add question
      </Button>
    </div>
  )
}

function QuestionEditor({
  question: q,
  number,
  onChange,
  onRemove,
}: {
  question: QuizQuestion
  number: number
  onChange: (changes: Partial<QuizQuestion>) => void
  onRemove: () => void
}) {
  const isText = q.type === 'text'

  function toggleCorrect(index: number) {
    if (q.type === 'single') return onChange({ correct: [index] })
    onChange({
      correct: q.correct.includes(index)
        ? q.correct.filter((i) => i !== index)
        : [...q.correct, index],
    })
  }

  function removeOption(index: number) {
    onChange({
      options: q.options.filter((_, i) => i !== index),
      // Later options slide down one, and the answer key has to follow them.
      correct: q.correct.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)),
    })
  }

  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex gap-2">
        <span className="pt-2.5 text-sm font-bold text-zinc-400">{number}.</span>
        <Input
          value={q.text}
          onChange={(e) => onChange({ text: e.target.value })}
          placeholder="What do you want to ask?"
          aria-label={`Question ${number}`}
        />
        <Select
          value={q.type}
          onChange={(e) =>
            onChange({ type: e.target.value as QuizQuestion['type'], correct: [] })
          }
          aria-label={`Question ${number} type`}
          className="w-44 shrink-0"
        >
          <option value="single">One answer</option>
          <option value="multiple">Several answers</option>
          <option value="text">Typed answer</option>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onRemove}
          aria-label={`Delete question ${number}`}
        >
          <Icon name="trash" size={14} />
        </Button>
      </div>

      <p className="text-xs text-zinc-500">
        {isText
          ? 'List every answer you would accept. Capital letters and extra spaces are ignored.'
          : 'Tick the correct choice' + (q.type === 'multiple' ? 's.' : '.')}
      </p>

      {q.options.map((option, i) => (
        <div key={i} className="flex items-center gap-2.5">
          {!isText && (
            <input
              type={q.type === 'single' ? 'radio' : 'checkbox'}
              name={q.id}
              checked={q.correct.includes(i)}
              onChange={() => toggleCorrect(i)}
              className="size-4 shrink-0 accent-brand"
              aria-label={`Choice ${i + 1} is correct`}
            />
          )}
          <Input
            value={option}
            onChange={(e) =>
              onChange({ options: q.options.map((o, j) => (j === i ? e.target.value : o)) })
            }
            placeholder={isText ? 'Accepted answer' : `Choice ${i + 1}`}
            aria-label={isText ? `Accepted answer ${i + 1}` : `Choice ${i + 1}`}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={q.options.length <= (isText ? 1 : 2)}
            onClick={() => removeOption(i)}
            aria-label={`Remove choice ${i + 1}`}
          >
            <Icon name="close" size={13} />
          </Button>
        </div>
      ))}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onChange({ options: [...q.options, ''] })}
      >
        <Icon name="plus" size={14} />
        {isText ? 'Add accepted answer' : 'Add choice'}
      </Button>

      <Input
        value={q.explanation ?? ''}
        onChange={(e) => onChange({ explanation: e.target.value })}
        placeholder="Explanation shown after answering (optional)"
        aria-label={`Question ${number} explanation`}
      />
    </div>
  )
}
