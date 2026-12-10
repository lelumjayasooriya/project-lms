import { useState } from 'react'
import { listQuestions } from '../../services/community'
import { useRows } from '../../lib/useRows'
import { PageHeader } from '../../components/layout/Shell'
import { QuestionThread } from '../../components/course/QuestionThread'
import { EmptyState, PageLoader, Tabs } from '../../components/ui'

const load = (instructorId: string) => listQuestions({ instructorId })

export default function InstructorQuestions() {
  const [questions, setQuestions] = useRows(load)
  const [tab, setTab] = useState('open')
  if (!questions) return <PageLoader />

  const open = questions.filter((q) => !q.resolved)
  const shown = tab === 'open' ? open : questions

  return (
    <>
      <PageHeader title="Q&A" description="Questions students asked in your courses." />
      <Tabs
        tabs={[
          { id: 'open', label: 'Open', count: open.length },
          { id: 'all', label: 'All', count: questions.length },
        ]}
        active={tab}
        onChange={setTab}
      />
      <div className="space-y-4 pt-6">
        {shown.length === 0 ? (
          <EmptyState icon="question" title="No questions waiting" />
        ) : (
          shown.map((q) => (
            <QuestionThread
              key={q.id}
              question={q}
              showCourse
              onChange={(next) =>
                setQuestions(
                  next
                    ? questions.map((x) => (x.id === q.id ? next : x))
                    : questions.filter((x) => x.id !== q.id),
                )
              }
            />
          ))
        )}
      </div>
    </>
  )
}
